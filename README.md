# skyshot — Instagram Scheduled Posting

מערכת שמעלה **פוסטים מתוזמנים** לחשבון אינסטגרם באופן אוטומטי, דרך ה-API
הרשמי של אינסטגרם (Instagram Graph API). אתה מגדיר רשימת פוסטים עם תמונה/סרטון,
כיתוב וזמן — והמערכת מפרסמת כל אחד בזמן שנקבע.

🔗 https://shoval2233.github.io/skyshot/

---

## ⚠️ מה צריך לפני שמתחילים (תנאים של אינסטגרם, לא שלנו)

1. **חשבון Business או Creator** — לא חשבון אישי רגיל. ההמרה חינמית:
   באפליקציית אינסטגרם → הגדרות → סוג חשבון וכלים → החלף לחשבון מקצועי.
2. **דף פייסבוק מקושר** לחשבון האינסטגרם (דרישה של Meta ל-API).
3. **Access Token** מ-Meta עם ההרשאה `instagram_content_publish`.
   הסיסמה שלך אף פעם לא נמסרת — רק token שאתה מייצר בעצמך.
4. **התמונות/סרטונים חייבים להיות בכתובת URL ציבורית** (למשל GitHub Pages,
   Imgur, Cloudinary וכו') — ה-API של אינסטגרם מושך את הקובץ מהאינטרנט.

> חשבון אישי רגיל **לא** יכול לפרסם דרך API — זו מגבלה של אינסטגרם.

---

## 🔑 איך משיגים את הפרטים (IG_USER_ID ו-IG_ACCESS_TOKEN)

1. היכנס ל-[Meta for Developers](https://developers.facebook.com/) וצור אפליקציה
   מסוג **Business**.
2. הוסף את המוצר **Instagram Graph API**.
3. ב-[Graph API Explorer](https://developers.facebook.com/tools/explorer/) בחר
   את האפליקציה, ואשר את ההרשאות:
   `instagram_basic`, `instagram_content_publish`, `pages_show_list`,
   `business_management`.
4. שלוף את מזהה חשבון האינסטגרם (`IG_USER_ID`) ואת ה-Access Token.
   מומלץ להמיר ל-**long-lived token** (תקף ~60 יום) כדי שלא יפוג כל שעה.

מדריך רשמי מלא:
https://developers.facebook.com/docs/instagram-api/getting-started

---

## 🚀 התקנה והפעלה

```bash
# 1. העתק את קובץ ההגדרות ומלא את הפרטים שלך
cp .env.example .env
#    ערוך את .env והכנס IG_USER_ID ו-IG_ACCESS_TOKEN

# 2. בדוק שהחיבור עובד
npm run check-token

# 3. הוסף פוסט מתוזמן
npm run add -- --image "https://.../photo.jpg" --caption "שלום עולם 🌅" --at "2026-07-20T18:00:00"

# 4. ראה את כל הפוסטים המתוזמנים
npm run list

# 5. הפעל את המתזמן (רץ ברקע ומפרסם בזמן)
npm start
```

כל עוד `npm start` רץ, המערכת בודקת כל דקה אם הגיע הזמן של פוסט כלשהו ומפרסמת אותו.

---

## 📝 מבנה פוסט

הפוסטים נשמרים בקובץ `posts.json` (ראה `posts.example.json` לדוגמה):

```json
[
  {
    "id": "welcome-post",
    "caption": "Sunset over the city 🌇 #skyshot",
    "imageUrl": "https://example.com/sunset.jpg",
    "scheduledFor": "2026-07-20T18:00:00.000Z",
    "status": "pending"
  }
]
```

| שדה | הסבר |
|------|------|
| `id` | מזהה ייחודי לפוסט |
| `caption` | הכיתוב (כולל האשטגים ואימוג'ים) |
| `imageUrl` | כתובת URL ציבורית של תמונה (לפוסט תמונה) |
| `videoUrl` | כתובת URL ציבורית של סרטון (לרילס/וידאו) |
| `mediaType` | `REELS` או `VIDEO` (לסרטונים) |
| `scheduledFor` | זמן הפרסום ב-ISO 8601 (UTC) |
| `status` | `pending` / `published` / `error` (מתעדכן אוטומטית) |

---

## ⏰ הפעלה רציפה (24/7)

`npm start` צריך לרוץ כל הזמן כדי לפרסם בזמן. אפשרויות:

- **שרת/VPS** עם `pm2`: `pm2 start src/index.js --name ig-scheduler`
- **Raspberry Pi** או מחשב שדולק תמיד
- **Cron job** שמריץ בדיקה מדי דקה (במקום תהליך רציף)

> GitHub Pages הוא אירוח סטטי בלבד ולא יכול להריץ את המתזמן — צריך מקום שמריץ Node.js.

---

## 🔒 אבטחה

- קובץ `.env` ו-`posts.json` נמצאים ב-`.gitignore` — הם **לא** נדחפים ל-git.
- ה-token שלך נשאר מקומי בלבד.
- אף פעם אל תשתף את ה-Access Token או תעלה אותו ל-repository ציבורי.

---

## מבנה הפרויקט

```
src/
  index.js        נקודת הכניסה — מפעיל את המתזמן
  scheduler.js    לולאת התזמון (בודקת כל דקה)
  instagram.js    לקוח ל-Instagram Graph API
  store.js        קריאה/כתיבה של posts.json
  add.js          הוספת פוסט מהטרמינל
  list.js         הצגת הפוסטים
  check-token.js  בדיקת תקינות ה-token
  env.js          טעינת קובץ .env
```
