# Instagram Follow-for-Follow Telegram Bot

> ⚠️ Automated following breaks Instagram's Terms of Use. Your account can be
> rate-limited or banned even with human-like timing. Use at your own risk.

## Setup (Windows CMD)

1. Install **Python 3.10+** from https://www.python.org/downloads/ and tick
   **"Add python.exe to PATH"** in the installer.
2. Create a bot: in Telegram, message **@BotFather**, send `/newbot`, and copy the token.
3. Put this folder somewhere simple, e.g. `C:\igbot`, then open **CMD** and run:

```cmd
cd C:\igbot
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
python -m playwright install chromium
```

4. Open `main.py` in Notepad and paste your token here:
   `TELEGRAM_BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "PASTE_YOUR_BOT_TOKEN_HERE")`
   (or run `set TELEGRAM_BOT_TOKEN=123456:ABC...` in CMD before starting).

## Run

Double-click `start.bat`, or in CMD:

```cmd
cd C:\igbot
venv\Scripts\activate
python main.py
```

Then, in Telegram:

1. Send `/start` to your bot. **The first account that sends it becomes the owner**; everyone else is ignored.
2. Send `/target competitor_username 100`.
3. **First run only:** a Chrome window opens on Instagram. Log in by hand (2FA works).
   The session is saved in `ig_browser_profile\`, so later runs skip the login.
4. Use `/status` to check progress and `/stop` to stop. Keep the CMD window and the Chrome window open.

## Files created at runtime

- `ig_browser_profile\`: saved Instagram session. Delete it to log out or switch accounts.
- `bot_data\owner.json`: the owner's Telegram ID. Delete it to reassign the owner.
- `bot_data\follow_history.json`: accounts already followed (never followed twice) and daily counts.
- `bot_data\bot.log`: full log.

## Tuning

All limits sit in the CONFIGURATION block at the top of `main.py`: delays, fatigue
breaks, `DAILY_FOLLOW_CAP` (150 by default), and `SKIP_PRIVATE_ACCOUNTS`.
