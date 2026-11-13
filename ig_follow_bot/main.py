"""
Instagram "Follow for Follow" Telegram bot
==========================================

Single-file bot:
  * Telegram interface (python-telegram-bot v20+, asyncio) on the main thread.
  * Playwright (sync API) automation in a separate worker thread.
  * Persistent browser profile (user_data_dir): log in to Instagram once by hand,
    and later runs reuse the saved session.

Telegram commands:
  /start                      - claim the bot (the first user to send it becomes the owner) + help
  /target <username> [limit]  - scrape <limit> followers of <username> and follow them
  /status                     - show progress of the current job
  /stop                       - stop the current job safely
  /help                       - show help

WARNING: Automated following breaks Instagram's Terms of Use. Even with human-like
timing your account can be rate-limited, action-blocked or banned. Use at your own risk.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import random
import re
import sys
import threading
import time
from dataclasses import dataclass, field
from datetime import date, datetime
from pathlib import Path
from typing import Callable, Optional

from playwright.sync_api import BrowserContext, Page, sync_playwright
from playwright.sync_api import Error as PWError
from playwright.sync_api import TimeoutError as PWTimeout
from telegram import Update
from telegram.ext import Application, CommandHandler, ContextTypes

# =============================================================================
# CONFIGURATION  (edit these values, or set them as environment variables)
# =============================================================================

# Bot token from @BotFather. Pasting it here works, but an env variable is safer.
TELEGRAM_BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "PASTE_YOUR_BOT_TOKEN_HERE")

BASE_DIR = Path(__file__).resolve().parent
USER_DATA_DIR = BASE_DIR / "ig_browser_profile"   # persistent Chromium profile (cookies, session)
DATA_DIR = BASE_DIR / "bot_data"                  # owner id + follow history
OWNER_FILE = DATA_DIR / "owner.json"
HISTORY_FILE = DATA_DIR / "follow_history.json"
LOG_FILE = DATA_DIR / "bot.log"

HEADLESS = False                     # keep False: you must see the window for the first login
DEFAULT_SCRAPE_LIMIT = 100           # followers to collect when /target is given no limit
MAX_SCRAPE_LIMIT = 1000
DAILY_FOLLOW_CAP = 150               # hard safety cap of follows per calendar day
SKIP_PRIVATE_ACCOUNTS = False        # True = skip private accounts, False = send a follow request

FOLLOW_DELAY_RANGE = (45.0, 115.0)        # seconds between follows
FEED_BROWSE_RANGE = (5.0, 15.0)           # seconds spent scrolling a profile before following
FATIGUE_EVERY_RANGE = (15, 25)            # take a long break after this many follows
FATIGUE_PAUSE_MINUTES = (15.0, 35.0)      # length of the long break, in minutes
SCRAPE_SCROLL_PAUSE = (1.2, 3.8)          # seconds between scrolls of the followers list
SCRAPE_MAX_IDLE_SCROLLS = 8               # stop scraping after this many scrolls with no new names

LOGIN_WAIT_SECONDS = 600             # time allowed for the manual first login
NAV_TIMEOUT_MS = 45_000
IG = "https://www.instagram.com"

# Paths that look like usernames in links but are not profiles.
RESERVED_PATHS = {
    "explore", "accounts", "p", "reel", "reels", "stories", "direct", "about", "legal",
    "developer", "privacy", "terms", "help", "web", "challenge", "emails", "session",
    "tv", "igtv", "lite", "press", "api", "blog", "jobs", "nametag", "directory",
    "locations", "topics", "your_activity", "notifications", "meta",
}
USERNAME_RE = re.compile(r"^[A-Za-z0-9._]{1,30}$")
HREF_RE = re.compile(r"^/([A-Za-z0-9._]{1,30})/?$")

# Texts Instagram shows when it restricts activity. If one appears, the job stops at once.
BLOCK_PATTERNS = re.compile(
    r"(Try Again Later|Action Blocked|We restrict certain activity|"
    r"We limit how often|suspicious activity|Your account has been temporarily)",
    re.IGNORECASE,
)

# =============================================================================
# LOGGING
# =============================================================================

DATA_DIR.mkdir(parents=True, exist_ok=True)
try:  # make the Windows console accept non-ASCII usernames
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")  # type: ignore[attr-defined]
except Exception:
    pass

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(threadName)s: %(message)s",
    handlers=[logging.StreamHandler(sys.stdout), logging.FileHandler(LOG_FILE, encoding="utf-8")],
)
logging.getLogger("httpx").setLevel(logging.WARNING)
log = logging.getLogger("igbot")


# =============================================================================
# PERSISTENCE HELPERS
# =============================================================================

def _read_json(path: Path, default):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return default


def _write_json(path: Path, data) -> None:
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
    tmp.replace(path)


class FollowHistory:
    """Remembers who was already followed (across runs) and the per-day counter."""

    def __init__(self, path: Path):
        self.path = path
        self._lock = threading.Lock()
        data = _read_json(path, {})
        self.followed: dict[str, str] = data.get("followed", {})
        self.daily: dict[str, int] = data.get("daily", {})

    def has(self, username: str) -> bool:
        return username.lower() in self.followed

    def add(self, username: str) -> None:
        with self._lock:
            self.followed[username.lower()] = datetime.now().isoformat(timespec="seconds")
            today = date.today().isoformat()
            self.daily[today] = self.daily.get(today, 0) + 1
            self._save()

    def mark_seen(self, username: str) -> None:
        """Record accounts that were already followed, so they are not checked again."""
        with self._lock:
            self.followed.setdefault(username.lower(), "already-following")
            self._save()

    def today_count(self) -> int:
        return self.daily.get(date.today().isoformat(), 0)

    def _save(self) -> None:
        _write_json(self.path, {"followed": self.followed, "daily": self.daily})


# =============================================================================
# JOB STATE / CONTROL
# =============================================================================

class StopRequested(Exception):
    """Raised inside the worker when /stop was sent (or the bot is shutting down)."""


class ActionBlocked(Exception):
    """Raised when Instagram shows an action-block or rate-limit dialog."""


@dataclass
class Job:
    target: str
    limit: int
    chat_id: int
    stop_event: threading.Event = field(default_factory=threading.Event)
    phase: str = "starting"
    scraped: int = 0
    followed: int = 0
    skipped: int = 0
    errors: int = 0
    started_at: float = field(default_factory=time.time)
    thread: Optional[threading.Thread] = None

    def status_text(self) -> str:
        mins = int((time.time() - self.started_at) // 60)
        return (
            f"🎯 Target: @{self.target}\n"
            f"📍 Phase: {self.phase}\n"
            f"📥 Scraped: {self.scraped}/{self.limit}\n"
            f"✅ Followed: {self.followed}\n"
            f"⏭ Skipped: {self.skipped}\n"
            f"⚠️ Errors: {self.errors}\n"
            f"⏱ Running for: {mins} min"
        )


CURRENT_JOB: Optional[Job] = None
JOB_LOCK = threading.Lock()
HISTORY = FollowHistory(HISTORY_FILE)


# =============================================================================
# HUMAN-LIKE TIMING HELPERS
# =============================================================================

def human_sleep(job: Job, low: float, high: float) -> float:
    """Sleep a random time in [low, high] seconds. Wakes up at once if /stop is sent."""
    seconds = random.uniform(low, high)
    if job.stop_event.wait(seconds):
        raise StopRequested()
    return seconds


def check_stop(job: Job) -> None:
    if job.stop_event.is_set():
        raise StopRequested()


# =============================================================================
# INSTAGRAM AUTOMATION (Playwright, sync API, runs in the worker thread)
# =============================================================================

class InstagramBot:
    def __init__(self, job: Job, notify: Callable[[str], None]):
        self.job = job
        self.notify = notify
        self.ctx: Optional[BrowserContext] = None
        self.page: Optional[Page] = None

    # ---------- browser lifecycle ----------

    def open_browser(self, pw) -> None:
        USER_DATA_DIR.mkdir(parents=True, exist_ok=True)
        self.ctx = pw.chromium.launch_persistent_context(
            user_data_dir=str(USER_DATA_DIR),
            headless=HEADLESS,
            viewport={"width": random.randint(1280, 1440), "height": random.randint(780, 900)},
            locale="en-US",
            args=["--disable-blink-features=AutomationControlled", "--start-maximized"],
            ignore_default_args=["--enable-automation"],
        )
        # Hide the most common automation marker.
        self.ctx.add_init_script(
            "Object.defineProperty(navigator, 'webdriver', {get: () => undefined});"
        )
        self.ctx.set_default_navigation_timeout(NAV_TIMEOUT_MS)
        self.ctx.set_default_timeout(15_000)
        self.page = self.ctx.pages[0] if self.ctx.pages else self.ctx.new_page()

    def close_browser(self) -> None:
        try:
            if self.ctx:
                self.ctx.close()
        except Exception:
            pass

    def ensure_page(self) -> Page:
        """Open a fresh tab if the current one crashed or was closed by hand."""
        if self.page is None or self.page.is_closed():
            assert self.ctx is not None
            self.page = self.ctx.new_page()
        return self.page

    def goto(self, url: str) -> None:
        page = self.ensure_page()
        page.goto(url, wait_until="domcontentloaded")
        try:
            page.wait_for_load_state("networkidle", timeout=8_000)
        except PWTimeout:
            pass  # Instagram rarely goes fully idle; DOM content is enough
        human_sleep(self.job, 1.5, 3.5)
        self.dismiss_popups()
        self.check_blocked()

    # ---------- login ----------

    def is_logged_in(self) -> bool:
        assert self.ctx is not None
        return any(c["name"] == "sessionid" and c["value"] for c in self.ctx.cookies(IG))

    def ensure_logged_in(self) -> None:
        self.job.phase = "checking login"
        self.goto(IG + "/")
        if self.is_logged_in():
            log.info("Existing Instagram session found.")
            return

        self.notify(
            "🔐 You are not logged in to Instagram.\n"
            "Log in by hand in the Chrome window that just opened (2FA is fine). "
            f"You have {LOGIN_WAIT_SECONDS // 60} minutes. After that the session is saved."
        )
        self.job.phase = "waiting for manual login"
        deadline = time.time() + LOGIN_WAIT_SECONDS
        while time.time() < deadline:
            check_stop(self.job)
            if self.is_logged_in():
                human_sleep(self.job, 3, 5)
                self.dismiss_popups()
                self.notify("✅ Login detected. The session is saved for next time.")
                return
            if self.job.stop_event.wait(3):
                raise StopRequested()
        raise RuntimeError("Login timed out. Send /target again and log in faster.")

    # ---------- popups & blocks ----------

    def dismiss_popups(self) -> None:
        """Close 'Save login info?', 'Turn on notifications', cookie banners and similar."""
        page = self.ensure_page()
        for label in ("Not Now", "Not now", "Allow all cookies", "Only allow essential cookies"):
            try:
                btn = page.get_by_role("button", name=label, exact=True)
                if btn.count() and btn.first.is_visible():
                    btn.first.click(timeout=3_000)
                    time.sleep(random.uniform(0.8, 1.8))
            except (PWTimeout, PWError):
                pass

    def check_blocked(self) -> None:
        page = self.ensure_page()
        try:
            dialogs = page.locator("div[role='dialog']")
            for i in range(min(dialogs.count(), 3)):
                txt = dialogs.nth(i).inner_text(timeout=2_000)
                if BLOCK_PATTERNS.search(txt):
                    raise ActionBlocked(txt.strip()[:300])
            if "/challenge/" in page.url or "/accounts/suspended" in page.url:
                raise ActionBlocked(f"Instagram redirected to {page.url}")
        except (PWTimeout, PWError):
            pass

    def page_unavailable(self) -> bool:
        page = self.ensure_page()
        try:
            return page.get_by_text(re.compile(r"Sorry, this page isn't available", re.I)).count() > 0
        except PWError:
            return False

    def is_private(self) -> bool:
        page = self.ensure_page()
        try:
            return page.get_by_text(re.compile(r"This account is private", re.I)).count() > 0
        except PWError:
            return False

    # ---------- extraction phase ----------

    def scrape_followers(self, target: str, limit: int) -> list[str]:
        self.job.phase = "opening target profile"
        self.goto(f"{IG}/{target}/")
        page = self.ensure_page()

        if self.page_unavailable():
            raise RuntimeError(f"Profile @{target} does not exist or is unavailable.")
        if self.is_private():
            raise RuntimeError(f"@{target} is private. Its followers list cannot be read.")

        # Click "followers" like a person would. If the link is missing, go to the URL.
        self.job.phase = "opening followers list"
        link = page.locator(f"a[href='/{target}/followers/'], a[href='/{target.lower()}/followers/']")
        try:
            link.first.click(timeout=10_000)
        except (PWTimeout, PWError):
            log.info("Followers link not clickable; opening the followers URL instead.")
            page.goto(f"{IG}/{target}/followers/", wait_until="domcontentloaded")

        dialog = page.locator("div[role='dialog']").last
        dialog.wait_for(state="visible", timeout=20_000)
        human_sleep(self.job, 2, 4)

        self.job.phase = "scraping followers"
        found: list[str] = []
        seen: set[str] = set()
        idle = 0
        own = target.lower()

        while len(found) < limit and idle < SCRAPE_MAX_IDLE_SCROLLS:
            check_stop(self.job)
            self.check_blocked()

            hrefs: list[str] = dialog.evaluate(
                "(d) => Array.from(d.querySelectorAll('a[href^=\"/\"]')).map(a => a.getAttribute('href'))"
            )
            before = len(found)
            for href in hrefs:
                m = HREF_RE.match(href or "")
                if not m:
                    continue
                name = m.group(1)
                low = name.lower()
                if low in seen or low == own or low in RESERVED_PATHS:
                    continue
                seen.add(low)
                found.append(name)
                if len(found) >= limit:
                    break

            self.job.scraped = len(found)
            idle = idle + 1 if len(found) == before else 0

            # Scroll the modal with the mouse wheel; if that fails, scroll it with JS.
            try:
                box = dialog.bounding_box()
                if box:
                    page.mouse.move(
                        box["x"] + box["width"] * random.uniform(0.3, 0.7),
                        box["y"] + box["height"] * random.uniform(0.45, 0.8),
                        steps=random.randint(3, 8),
                    )
                page.mouse.wheel(0, random.randint(350, 900))
                if idle:
                    dialog.evaluate(
                        """(d) => {
                            const els = [d, ...d.querySelectorAll('div')];
                            for (const el of els) {
                                const s = getComputedStyle(el);
                                if ((s.overflowY === 'auto' || s.overflowY === 'scroll')
                                    && el.scrollHeight > el.clientHeight + 5) {
                                    el.scrollTop = el.scrollTop + el.clientHeight * 0.9;
                                    return true;
                                }
                            }
                            return false;
                        }"""
                    )
                # Now and then scroll back up a little, the way people do.
                if random.random() < 0.12:
                    human_sleep(self.job, 0.4, 1.2)
                    page.mouse.wheel(0, -random.randint(100, 300))
            except (PWTimeout, PWError) as e:
                log.debug("Scroll hiccup: %s", e)

            human_sleep(self.job, *SCRAPE_SCROLL_PAUSE)
            if random.random() < 0.07:  # occasional longer "reading" pause
                human_sleep(self.job, 4, 9)

        # Close the modal before moving on.
        try:
            page.keyboard.press("Escape")
        except PWError:
            pass
        log.info("Scraped %d usernames from @%s", len(found), target)
        return found

    # ---------- action phase ----------

    def browse_feed(self) -> None:
        """Scroll up and down the profile for 5-15 s to look like a real visit."""
        page = self.ensure_page()
        duration = random.uniform(*FEED_BROWSE_RANGE)
        end = time.time() + duration
        vw = (page.viewport_size or {"width": 1280, "height": 800})
        while time.time() < end:
            check_stop(self.job)
            try:
                page.mouse.move(
                    random.uniform(vw["width"] * 0.25, vw["width"] * 0.75),
                    random.uniform(vw["height"] * 0.3, vw["height"] * 0.8),
                    steps=random.randint(4, 12),
                )
                direction = 1 if random.random() < 0.7 else -1   # mostly down, sometimes up
                page.mouse.wheel(0, direction * random.randint(180, 750))
            except PWError:
                pass
            time.sleep(min(random.uniform(0.5, 2.0), max(0.0, end - time.time())))
        # Go back to the top so the header with the Follow button is in view.
        try:
            page.mouse.wheel(0, -5000)
            time.sleep(random.uniform(0.8, 1.6))
            page.evaluate("window.scrollTo({top: 0, behavior: 'smooth'})")
            time.sleep(random.uniform(0.6, 1.2))
        except PWError:
            pass

    def _header_button(self, pattern: str):
        page = self.ensure_page()
        rx = re.compile(pattern, re.IGNORECASE)
        header = page.locator("header").first
        scope = header if header.count() else page.locator("main").first
        return scope.get_by_role("button", name=rx)

    def follow_state(self) -> str:
        """Returns 'following', 'requested', 'can_follow' or 'unknown'."""
        if self._header_button(r"^\s*Following").count():
            return "following"
        if self._header_button(r"^\s*Requested").count():
            return "requested"
        if self._header_button(r"^\s*Follow( Back)?\s*$").count():
            return "can_follow"
        return "unknown"

    def follow_user(self, username: str) -> str:
        """Visit a profile, browse it, then click Follow. Returns the result as a short label."""
        self.goto(f"{IG}/{username}/")
        page = self.ensure_page()

        if self.page_unavailable():
            return "unavailable"

        try:
            self._header_button(r"^\s*(Follow|Follow Back|Following|Requested)").first.wait_for(
                state="visible", timeout=12_000
            )
        except PWTimeout:
            return "no_button"

        state = self.follow_state()
        if state in ("following", "requested"):
            return "already"
        if state != "can_follow":
            return "no_button"

        private = self.is_private()
        if private and SKIP_PRIVATE_ACCOUNTS:
            return "private_skipped"

        if not private:
            self.browse_feed()
        else:
            human_sleep(self.job, 3, 7)  # nothing to scroll; just "look" at the page

        check_stop(self.job)
        btn = self._header_button(r"^\s*Follow( Back)?\s*$").first
        btn.scroll_into_view_if_needed(timeout=5_000)
        box = btn.bounding_box()
        if box:  # move the mouse onto the button with small jitter before clicking
            page.mouse.move(
                box["x"] + box["width"] * random.uniform(0.3, 0.7),
                box["y"] + box["height"] * random.uniform(0.3, 0.7),
                steps=random.randint(8, 20),
            )
            time.sleep(random.uniform(0.25, 0.9))
        btn.click(timeout=8_000)
        time.sleep(random.uniform(1.5, 3.0))
        self.check_blocked()

        try:
            self._header_button(r"^\s*(Following|Requested)").first.wait_for(
                state="visible", timeout=8_000
            )
        except PWTimeout:
            self.check_blocked()
            return "click_not_confirmed"
        return "requested" if private else "followed"

    # ---------- main job ----------

    def run(self) -> None:
        job = self.job
        with sync_playwright() as pw:
            self.open_browser(pw)
            try:
                self.ensure_logged_in()
                users = self.scrape_followers(job.target, job.limit)
                users = [u for u in users if not HISTORY.has(u)]
                if not users:
                    self.notify("ℹ️ No new users to follow (all of them were already followed).")
                    return
                self.notify(
                    f"📥 Collected {job.scraped} followers of @{job.target}; "
                    f"{len(users)} are new. Starting to follow…"
                )

                job.phase = "following"
                next_break = random.randint(*FATIGUE_EVERY_RANGE)
                since_break = 0

                for idx, username in enumerate(users, 1):
                    check_stop(job)

                    if HISTORY.today_count() >= DAILY_FOLLOW_CAP:
                        self.notify(f"🛑 Daily cap of {DAILY_FOLLOW_CAP} follows reached. Stopping for today.")
                        break

                    try:
                        result = self.follow_user(username)
                    except (StopRequested, ActionBlocked):
                        raise
                    except PWTimeout:
                        job.errors += 1
                        log.warning("Timeout on @%s, skipping.", username)
                        continue
                    except PWError as e:
                        job.errors += 1
                        log.warning("Browser error on @%s: %s", username, e)
                        if "Target page, context or browser has been closed" in str(e):
                            raise RuntimeError("The browser window was closed.") from e
                        continue

                    log.info("[%d/%d] @%s -> %s", idx, len(users), username, result)

                    if result in ("followed", "requested"):
                        job.followed += 1
                        since_break += 1
                        HISTORY.add(username)
                        if job.followed % 5 == 0:
                            self.notify(f"✅ {job.followed} follows done (latest: @{username}).")
                    else:
                        job.skipped += 1
                        if result == "already":
                            HISTORY.mark_seen(username)
                        # Skips cost no follow, so wait less, but not zero.
                        human_sleep(job, 6, 18)
                        continue

                    if idx == len(users):
                        break

                    # Fatigue system: a long break after every 15-25 follows.
                    if since_break >= next_break:
                        pause_min = random.uniform(*FATIGUE_PAUSE_MINUTES)
                        job.phase = f"fatigue break ({pause_min:.0f} min)"
                        self.notify(f"😴 Fatigue break: resting {pause_min:.1f} minutes after {since_break} follows.")
                        human_sleep(job, pause_min * 60, pause_min * 60)
                        since_break = 0
                        next_break = random.randint(*FATIGUE_EVERY_RANGE)
                        job.phase = "following"
                        self.notify("▶️ Break over, resuming.")
                    else:
                        # Random delay between follows (45-115 s), never fixed.
                        job.phase = "waiting before next follow"
                        waited = human_sleep(job, *FOLLOW_DELAY_RANGE)
                        log.info("Waited %.1fs", waited)
                        job.phase = "following"

                job.phase = "finished"
                self.notify("🏁 Job finished.\n\n" + job.status_text())
            finally:
                self.close_browser()


# =============================================================================
# WORKER THREAD
# =============================================================================

def worker(job: Job, notify: Callable[[str], None]) -> None:
    global CURRENT_JOB
    try:
        InstagramBot(job, notify).run()
    except StopRequested:
        job.phase = "stopped"
        notify("⏹ Job stopped.\n\n" + job.status_text())
    except ActionBlocked as e:
        job.phase = "blocked"
        notify(
            "🚨 Instagram is restricting this account. The job was stopped to protect it.\n"
            f"Message: {e}\n\nWait at least 24-48 hours before running again."
        )
    except PWTimeout:
        job.phase = "error"
        notify("⚠️ A page took too long to load. Check your connection and try again.")
    except Exception as e:  # never let the worker crash the process
        job.phase = "error"
        log.exception("Worker crashed")
        notify(f"❌ Error: {e}")
    finally:
        with JOB_LOCK:
            if CURRENT_JOB is job:
                CURRENT_JOB = None


def make_notifier(app: Application, loop: asyncio.AbstractEventLoop, chat_id: int) -> Callable[[str], None]:
    """Let the worker thread send Telegram messages through the bot's asyncio loop."""

    def notify(text: str) -> None:
        log.info("NOTIFY: %s", text.replace("\n", " | "))
        try:
            fut = asyncio.run_coroutine_threadsafe(app.bot.send_message(chat_id, text), loop)
            fut.result(timeout=30)
        except Exception as e:
            log.warning("Could not send Telegram message: %s", e)

    return notify


# =============================================================================
# TELEGRAM HANDLERS
# =============================================================================

HELP_TEXT = (
    "🤖 Instagram Follow-for-Follow bot\n\n"
    "/target <username> [limit] - follow followers of <username> (default limit "
    f"{DEFAULT_SCRAPE_LIMIT})\n"
    "/status - show progress\n"
    "/stop - stop the current job\n"
    "/help - show this message\n\n"
    f"Daily cap: {DAILY_FOLLOW_CAP} follows. Today so far: {{today}}."
)


def get_owner() -> Optional[int]:
    return _read_json(OWNER_FILE, {}).get("owner_id")


async def is_authorized(update: Update) -> bool:
    owner = get_owner()
    user = update.effective_user
    if owner is not None and user and user.id == owner:
        return True
    if update.effective_message:
        await update.effective_message.reply_text("⛔ This bot is private.")
    return False


async def cmd_start(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    user = update.effective_user
    if get_owner() is None and user:
        _write_json(OWNER_FILE, {"owner_id": user.id, "claimed_at": datetime.now().isoformat()})
        await update.message.reply_text(f"🔒 You are now the owner of this bot (id {user.id}).")
    if not await is_authorized(update):
        return
    await update.message.reply_text(HELP_TEXT.format(today=HISTORY.today_count()))


async def cmd_help(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    if await is_authorized(update):
        await update.message.reply_text(HELP_TEXT.format(today=HISTORY.today_count()))


async def cmd_target(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    global CURRENT_JOB
    if not await is_authorized(update):
        return

    args = context.args or []
    if not args:
        await update.message.reply_text("Usage: /target <username> [limit]\nExample: /target natgeo 80")
        return

    target = args[0].strip().lstrip("@").strip("/")
    if "instagram.com/" in target:
        target = target.split("instagram.com/")[1].split("/")[0].split("?")[0]
    if not USERNAME_RE.match(target):
        await update.message.reply_text("❌ That doesn't look like a valid Instagram username.")
        return

    limit = DEFAULT_SCRAPE_LIMIT
    if len(args) > 1:
        try:
            limit = max(1, min(int(args[1]), MAX_SCRAPE_LIMIT))
        except ValueError:
            await update.message.reply_text("❌ The limit must be a number, e.g. /target natgeo 80")
            return

    with JOB_LOCK:
        if CURRENT_JOB is not None:
            await update.message.reply_text(
                "⏳ A job is already running. Use /status or /stop first.\n\n" + CURRENT_JOB.status_text()
            )
            return
        job = Job(target=target, limit=limit, chat_id=update.effective_chat.id)
        CURRENT_JOB = job

    notify = make_notifier(context.application, asyncio.get_running_loop(), job.chat_id)
    job.thread = threading.Thread(target=worker, args=(job, notify), name="ig-worker", daemon=True)
    job.thread.start()

    await update.message.reply_text(
        f"👍 Got it! Targeting @{target} (up to {limit} followers).\n"
        "A Chrome window will open on your PC. Don't close it while the job runs.\n"
        "Use /status to check progress and /stop to stop."
    )


async def cmd_status(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    if not await is_authorized(update):
        return
    job = CURRENT_JOB
    if job is None:
        await update.message.reply_text(f"💤 No job is running. Follows today: {HISTORY.today_count()}.")
    else:
        await update.message.reply_text(job.status_text() + f"\n📅 Follows today: {HISTORY.today_count()}")


async def cmd_stop(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    if not await is_authorized(update):
        return
    job = CURRENT_JOB
    if job is None:
        await update.message.reply_text("💤 No job is running.")
        return
    job.stop_event.set()
    await update.message.reply_text("🛑 Stopping… (finishing the current step safely)")


async def on_error(update: object, context: ContextTypes.DEFAULT_TYPE) -> None:
    log.error("Telegram handler error: %s", context.error)


async def on_shutdown(app: Application) -> None:
    job = CURRENT_JOB
    if job is not None:
        log.info("Shutting down: stopping the running job...")
        job.stop_event.set()
        if job.thread:
            await asyncio.to_thread(job.thread.join, 30)


# =============================================================================
# ENTRY POINT
# =============================================================================

def main() -> None:
    if not TELEGRAM_BOT_TOKEN or "PASTE_YOUR" in TELEGRAM_BOT_TOKEN:
        print(
            "\n[!] Telegram bot token missing.\n"
            "    Open main.py and paste your token into TELEGRAM_BOT_TOKEN,\n"
            "    or run:  set TELEGRAM_BOT_TOKEN=123456:ABC...   before starting.\n"
        )
        sys.exit(1)

    app = Application.builder().token(TELEGRAM_BOT_TOKEN).post_shutdown(on_shutdown).build()
    app.add_handler(CommandHandler("start", cmd_start))
    app.add_handler(CommandHandler("help", cmd_help))
    app.add_handler(CommandHandler("target", cmd_target))
    app.add_handler(CommandHandler("status", cmd_status))
    app.add_handler(CommandHandler("stop", cmd_stop))
    app.add_error_handler(on_error)

    owner = get_owner()
    log.info("Bot is running. Owner: %s. Press Ctrl+C to quit.", owner or "not claimed yet - send /start")
    app.run_polling(allowed_updates=Update.ALL_TYPES, drop_pending_updates=True)


if __name__ == "__main__":
    main()
