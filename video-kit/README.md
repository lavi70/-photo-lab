# Video Kit: סאונדים, אפקטים וסקילים לעריכת וידאו

ספרייה לעריכת מודעות וידאו, Reels, טיקטוק ו-Shorts (קריאייטיבים לפייסבוק ואינסטגרם).

## מה יש כאן

### `sfx/`: 1,031 אפקטים קוליים, כולם CC0
מותר להשתמש בהם בכל שימוש, כולל מסחרי, בלי קרדיט.

| חבילה | כמות | מה יש בה |
|---|---|---|
| `sfx-kit/` | 320 | ווישים, סווישים, רייזרים, אימפקטים, בומים, פופים, קליקים, הקלדה, נוטיפיקציות, כסף, גליץ', סטינגים ללוגו. לכל סאונד יש נקודת סנכרון ותיאור של מתי להשתמש בו |
| `adbertiser/` | 408 | נבנתה במיוחד למודעות: מעברים, פופ, דינג, לייק/פולו/הודעה, קופה רושמת, קהל ומחיאות כפיים, קרטון, מצלמה, טיימר, התראות |
| `kenney/` | 303 | קליקים של ממשק, סאונדים דיגיטליים, קזינו, RPG וג'ינגלים קצרים |

הקבצים בפורמט FLAC (איכות מלאה, בלי איבוד) ו-OGG. אפשר לגרור אותם ישר ל-CapCut, Premiere או DaVinci.

### `tools/sfx.py`: חיפוש ומיקס
```bash
python3 video-kit/tools/sfx.py search whoosh fast
python3 video-kit/tools/sfx.py mix input.mp4 plan.json -o output.mp4
```

### `skills-library/`: סקילים לעריכה ולקריאייטיב, מקוד פתוח
- **herk-edit-kit**: עריכת Reels ו-Shorts מקצה לקצה, חיתוך שתיקות וטעויות, סטוריטלינג.
- **master-skills**: עריכת טוקינג-הד, כתוביות וחיתוך "אממ". יש בה גם כלים שעובדים.
- **vidmoat**: כ-30 מדריכים של מומחים: UGC, קצב, סנכרון לביט, ספיד-ראמפ, טריילר.
- **adbertiser-istayle**: יותר מ-150 סגנונות מודעה (נייר, טקסט קינטי, הצגת מחיר, טקסט מאחורי האובייקט).
- **instagram-agent**: Reels, ויראליות, כיתובים, קרוסלות.
- **meta-ads**: דירוג קריאייטיבים, קופי למודעות, בדיקת מפרטים, תיקון מודעות שנדחו, קהלים וסקיילינג.

הסקיל `.claude/skills/video-edit-kit` נטען אוטומטית בכל סשן שעובד על הריפו הזה, כך ש-Claude יודע להשתמש בכל זה.

## מקורות ורישיונות
| תיקייה | מקור | רישיון |
|---|---|---|
| sfx/sfx-kit | github.com/wyzowl/sfx-kit | CC0-1.0 |
| sfx/adbertiser | github.com/Reodelbasalan/adbertiser-sfx | CC0-1.0 |
| sfx/kenney | Kenney.nl (Casino, Digital, Jingles, RPG, UI Audio) | CC0-1.0 |
| skills-library/herk-edit-kit | github.com/nateherkai/herk-edit-kit | MIT |
| skills-library/master-skills | github.com/Jakeschincariol/master-skills | MIT |
| skills-library/vidmoat | github.com/vidmoat/skills | Apache-2.0 / CC-BY-4.0 |
| skills-library/adbertiser-istayle | github.com/Reodelbasalan/adbertiser-istayle | MIT |
| skills-library/instagram-agent | github.com/Jakeschincariol/instagram-agent-skill | MIT |
| skills-library/meta-ads | github.com/Insightful-Pipe/meta-ads-skills | MIT |

הקבצים המקוריים בפורמט WAV הומרו ל-FLAC בלי איבוד איכות. בכל תיקייה נשמרו קובץ ה-LICENSE וה-README המקוריים.

## אנימציות שמעבירות מסר (`anim/`)
מנוע שמייצר אנימציות שקופות ומלביש אותן על הסרטון:
- **הצבעה וסימון:** חץ שמצטייר, עיגול מרקר, וי/איקס.
- **טקסט:** טקסט קינטי בעברית שקופץ מילה-מילה, הדגשת מרקר, כותרת עליונה.
- **מספרים והצעה:** מונה מספרים, טיימר, מחיר נמחק ומחיר חדש, חותמת, צ'יפים של יתרונות.
- **רגש ותגובה:** אימוג'י עם פיצוץ, ניצוצות, בועת דיבור.
- **מבנה ופעולה:** לפני/אחרי, כפתור CTA פועם, חצים למטה.
- **אפקטי מצלמה:** פלאש, הכהיה, זום-פאנץ', רעידה, פוש-אין.

פירוט מלא וחוקי שימוש: `anim/README.md`.
