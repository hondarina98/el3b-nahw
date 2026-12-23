# العب نحو (El3ab Nahw) — البرومبت الشامل وملف التطبيق الكامل والـ API

> ملف مرجعي كامل يجمع كل ما ورد في المحادثة من بدايتها، مع توثيق فعلي ومطابق تماماً لبنية التطبيق الحالية، الملفات، قواعد اللعبة، نماذج البيانات، جميع الـ APIs (Request/Response)، إعدادات Firebase/Firestore، متغيرات البيئة، والثغرات المتبقية المطلوب سدّها.

---

## 1. البرومبت الشامل الجاهز للنسخ (Master Prompt)

```text
تصرف كمهندس Full-Stack وSecurity Senior. لدي لعبة تعليمية تفاعلية لتعليم قواعد النحو العربي باسم "العب نحو" (El3ab Nahw) مبنية بـ React 19 + Vite + TypeScript + Tailwind CSS + Framer Motion (motion) + Node.js/Express + MongoDB + Firebase Firestore/Auth.

### الهدف الأساسي
تطوير وتأمين التطبيق ليكون جاهزاً للإنتاج بالكامل (Production-Ready) مع سد جميع الثغرات الأمنية وإصلاح كل أخطاء الواجهة والخلفية دون تغيير الشكل الجمالي للشاشة الرئيسية.

### كل المتطلبات من بداية المحادثة:
1. واجهة المستخدم والتجاوب (Strictly No-Scroll UI):
   - شاشة رئيسية ثابتة بدون أي تمرير رأسي أو أفقي (Fit to Screen) على الهواتف والكمبيوتر باستخدام Flexbox و flexWrap.
   - تكبير شعار "العب نحو" بشكل متناسق دون التسبب في ظهور Scroll.
   - إصلاح قص النصوص داخل كروت الكلمات والجمل على الهواتف بتصغير خط ديناميكي متعدد المستويات (محاكاة adjustsFontSizeToFit) ومنع الـ truncation.
   - تفعيل اهتزاز Haptics للأزرار والكروت والفوز اعتماداً على إعداد hapticsEnabled.
   - إضافة شاشة احتفالية عند رفع المستوى (LevelUpModal) تظهر فوق الشاشة الرئيسية.
   - إضافة عداد سلسلة الدخول اليومية (Daily Streak) في الهيدر مع أيقونة نار متحركة.

2. قواعد اللعبة:
   - المطابقة:
     * مثلث صغير أحمر = اسم (noun)
     * مثلث كبير أحمر = جملة اسمية (nominal_sentence)
     * دائرة صغيرة صفراء = فعل (verb)
     * دائرة كبيرة صفراء = جملة فعلية (verbal_sentence)
     * مربع أزرق = حرف (particle)
   - الكروت الخاصة:
     * كارت الملك (king): كارت واحد فقط في بنك الأشكال لكل مباراة، قابل للاستخدام مرتين (usesLeft: 2)، ويمكن للاعب الاحتفاظ به والسحب من البنك إذا لم يملك أي كارت عادي قابل للعب.
     * كارت الوزير (wazir): كرتان في بنك الأشكال، ويعطي +2 نقطة إضافية.
     * قانون السحب: لا يمكن للاعب السحب من البنك إذا كان لديه كارت عادي قابل للعب على الأرض (باستثناء حالة الاحتفاظ بكارت الملك).
   - أوضاع اللعب: tutorial | bot (4 مستويات: easy, medium, hard, legendary) | multiplayer | blitz | expert.
   - ميزات خاصة اختيارية: القنبلة الموقوتة (tickingBomb)، ضباب الذاكرة (fogOfWar)، المبارزة الخاطفة (suddenDeathDuel).
   - منع اللعب ضد لاعب حقيقي أونلاين إلا لمن وصل المستوى 7 أو أعلى (بدون أي زر تخطي)، باستثناء حساب صاحب اللعبة فقط.
   - إزالة شات البوت الذكي (Support Bot) بالكامل من الواجهة والسيرفر واستبداله بزر "التحديات النحوية" اليومية.

3. المصادقة والأمان (Auth & Security Hardening):
   - تسجيل دخول إجباري (Mandatory Login) عند فتح التطبيق إذا لم توجد جلسة نشطة، مع حفظ الجلسة عبر AsyncStorage/localStorage.
   - منع الدخول بالإيميل فقط أو بكلمة مرور خاطئة لأي حساب بما فيه حساب صاحب اللعبة (Zero Bypass).
   - تشفير كلمات المرور بـ bcryptjs (10 salt rounds) والتحقق عبر bcrypt.compare.
   - حماية الجلسات والمسارات عبر JWT (jsonwebtoken) و verifyToken middleware.
   - تفعيل helmet لحماية الهيدرز و express-rate-limit لمنع هجمات التخمين (Brute-force).
   - استعادة كلمة المرور بكود OTP من 6 أرقام عبر Nodemailer دون إظهار الكود في الـ Response في الإنتاج.
   - إصلاح تسجيل الدخول بـ Google وإزالة window.prompt المحظور داخل الـ iframe.
   - حساب صاحب اللعبة فقط هو المميز (بعد التحقق الصحيح من كلمة المرور):
     Email: mmaeas11@gmail.com | Username: hondarina | Name: mohanad mohamed
     باقي المستخدمين يبدؤون من الصفر (مستوى 1، 500 عملة).

4. المستويات والمكافآت اللانهائية ومكافحة الغش:
   - مستويات XP لا نهائية (بدون سقف) تُحفظ في قاعدة البيانات.
   - سلسلة الدخول اليومية لا نهائية (لا تتوقف عند اليوم 7) بمعادلة متجددة:
     Coins = (streak * 50) + (streak % 7 === 0 ? 400 : 0)
     XP = (streak * 30) + 50
   - منع استلام المكافأة اليومية أكثر من مرة في نفس اليوم (على السيرفر وفي الواجهة).
   - تفعيل مكافآت الإعلانات (AdMob Rewarded Ads) عبر السيرفر (طاقة كاملة أو عملات).

5. الدفع (Kashier في الخلفية فقط):
   - دمج كاشير (Kashier) في الخلفية لإنشاء الطلبات والتحقق الصارم من HMAC SHA-256 في الـ Webhook وترقية المستخدم تلقائياً في MongoDB (عملات، طاقة، Season Pass، VIP).
   - ممنوع نهائياً ظهور كلمة "Kashier" أو "كاشير" أو شعارها في أي واجهة أو زر يراه اللاعب؛ تُستخدم عبارات عامة مثل "شراء الآن" أو "إتمام الدفع".
   - رفض أي Webhook بدون توقيع أو بتوقيع غير مطابق.

6. التشغيل والخادم:
   - السيرفر النشط هو `server.js` (Express + Vite middleware في التطوير، وخدمة `dist/` في الإنتاج).
   - يعمل على البورت `3000` (Nginx يعمل على `8080` ويوجه إليه) مع `hmr: false`.
   - مسارات فحص الصحة: `GET /healthz` و `GET /api/health`.
   - تغليف جميع عمليات قاعدة البيانات بـ `try/catch` وإرجاع استجابات JSON منظمة.
```

---

## 2. بيانات التطبيق الأساسية

- **الاسم (`metadata.json`):** `العب نحو - لعبة كروت النحو العربي`
- **الوصف:** `لعبة كروت تفاعلية شيقة لتعليم قواعد النحو العربي والمنافسة الذكية`
- **النوع:** `"type": "module"` (ESM)
- **معرّف قاعدة Firestore:** `ai-studio-6c90e042-7bef-48d8-917d-a58452c31c19`
- **السكربتات (`package.json`):**
  - `"dev": "node server.js"`
  - `"build": "vite build"`
  - `"start": "node server.js"`
  - `"preview": "vite preview"`
  - `"clean": "rm -rf dist"`
  - `"lint": "tsc --noEmit"`
- **أهم الحزم (`dependencies`):**
  - الواجهة: `react ^19.0.1`, `react-dom ^19.0.1`, `vite ^8.3.0`, `@tailwindcss/vite ^4.3.3`, `tailwindcss ^4.3.3`, `motion ^12.23.24`, `lucide-react ^0.546.0`, `canvas-confetti ^1.9.4`, `firebase ^13.1.0`
  - الخلفية والأمان: `express ^4.21.2`, `dotenv ^17.2.3`, `mongodb ^7.8.0`, `bcryptjs ^3.0.3`, `jsonwebtoken ^9.0.3`, `helmet ^8.3.0`, `express-rate-limit ^8.7.3`, `nodemailer ^10.3.1`, `@google/genai ^2.4.0`

---

## 3. هيكل المشروع الفعلي

```text
/
├── .env.example
├── .gitignore
├── index.html
├── metadata.json
├── package.json
├── tsconfig.json
├── vite.config.ts
├── server.js                      # الخادم الفعّال (dev & start)
├── server.ts                      # نسخة سابقة تحتوي على مسارات إضافية
├── firebase-applet-config.json
├── firebase-blueprint.json
├── firestore.rules
├── public/
└── src/
    ├── main.tsx
    ├── index.css
    ├── App.tsx
    ├── firebase/config.ts
    ├── services/multiplayer.ts
    ├── game/
    │   ├── types.ts
    │   ├── data.ts
    │   ├── rules.ts
    │   └── rules.test.ts
    ├── utils/
    │   ├── auth.ts
    │   ├── haptics.ts
    │   └── sound.ts
    └── components/
        ├── AnimatedAvatar.tsx
        ├── ArchitectureModal.tsx
        ├── AuthModal.tsx
        ├── CardViews.tsx
        ├── DailyChallengeModal.tsx
        ├── DailyStreakModal.tsx
        ├── ExplanationModal.tsx
        ├── GameBoard.tsx
        ├── LeaderboardModal.tsx
        ├── LearnFromMistakesModal.tsx
        ├── LevelUpModal.tsx
        ├── MatchmakingModal.tsx
        ├── ParticleExplosion.tsx
        ├── PaymobPaymentModal.tsx
        ├── ProfileModal.tsx
        ├── RewardedAdModal.tsx
        ├── SeasonPassModal.tsx
        ├── SettingsModal.tsx
        ├── ShopModal.tsx
        ├── SupportChatModal.tsx   # غير مستخدم حالياً في App.tsx
        ├── TeacherDashboardModal.tsx
        └── VictoryModal.tsx
```

---

## 4. توثيق كامل لكل API في `server.js` (السيرفر الفعّال)

> **Base URL:** `http://localhost:3000`
> **Rate Limits:**
> - `authLimiter`: 10 طلبات / 15 دقيقة لكل IP على `/api/auth/register` و `/api/auth/login`.
> - `claimLimiter`: 20 طلباً / 15 دقيقة لكل IP على `/api/game/claim-reward` و `/api/user/daily-streak`.

### Health Checks
1. **`GET /healthz`**
   - Response `200`: `"OK"`
2. **`GET /api/health`**
   - Response `200`: `{ "status": "ok", "uptime": 12.34, "timestamp": 1793726000000 }`

### Authentication & OTP
3. **`POST /api/auth/register`** (`authLimiter`)
   - Body: `{ "name": "string", "username": "string (>=3)", "email": "string", "password": "string (>=6)" }`
   - Success `201`:
     ```json
     {
       "success": true,
       "user": { "userId": "...", "name": "...", "username": "...", "email": "...", "coins": 500, "level": 1, "isAdmin": false },
       "token": "JWT (30d)",
       "message": "تم تسجيل الحساب بنجاح وحفظ البيانات بأمان."
     }
     ```
   - Errors: `400` (بيانات ناقصة أو بريد مسجل مسبقاً)، `500`.

4. **`POST /api/auth/login`** (`authLimiter`)
   - Body: `{ "email": "string", "password": "string" }`
   - يتحقق من وجود الحساب + `bcrypt.compare` (مع ترقية تشفير sha256/base64 القديم إلى bcrypt تلقائياً عند التطابق).
   - Success `200`:
     ```json
     {
       "success": true,
       "message": "تم تسجيل الدخول بنجاح.",
       "token": "JWT (30d)",
       "user": { "userId": "...", "name": "...", "username": "...", "email": "...", "coins": 500, "level": 1, "isAdmin": false, "isPremium": false, "seasonPassPremium": false }
     }
     ```
   - Errors: `400`, `401`, `500`.

5. **`GET /api/auth/me`** (`verifyToken` — Header: `Authorization: Bearer <token>`)
   - Success `200`: `{ "success": true, "user": { ... } }`
   - Errors: `401`, `404`, `500`.

6. **`POST /api/auth/send-otp`**
   - Body: `{ "email": "string" }`
   - ينشئ OTP من 6 أرقام صالح لمدة 10 دقائق ويرسله عبر Nodemailer عند ضبط SMTP.
   - Success `200`: `{ "success": true, "message": "تم إرسال رمز التحقق بنجاح إلى بريدك الإلكتروني." }`
   - *(ملاحظة تطوير: يعيد `devCode` حالياً فقط عند غياب إعدادات SMTP — يُحذف في الإنتاج.)*
   - Errors: `400`, `404`, `500`.

7. **`POST /api/auth/reset-password`**
   - Body: `{ "email": "string", "otp": "123456", "newPassword": "string (>=6)" }`
   - Success `200`: `{ "success": true, "message": "تم تغيير كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول." }`
   - Errors: `400`, `404`, `500`.

### Game, Infinite Daily Streak & Progress
8. **`POST /api/game/claim-reward`** (`claimLimiter`)
   - Header (اختياري حالياً): `Authorization: Bearer <token>` أو Body: `{ "userId": "string" }`
   - يمنع الاستلام مرتين في نفس اليوم عبر مقارنة `lastRewardClaimed` بتاريخ اليوم.
   - المعادلة اللانهائية: `rewardCoins = streak * 50 + (streak % 7 === 0 ? 400 : 0)`، `rewardXP = streak * 30 + 50`.
   - Success `200`:
     ```json
     { "success": true, "message": "تم استلام المكافأة اليومية بنجاح!", "streak": 1, "coinsReward": 50, "xpReward": 80, "totalCoins": 550, "totalXP": 80 }
     ```
   - Errors: `400` (`"لقد استلمت مكافأتك اليوم بالفعل!"`), `404`, `500`.

9. **`POST /api/user/daily-streak`** (`claimLimiter`)
   - Body: `{ "userId": "string", "streakDays": 1, "lastLoginDate": "YYYY-MM-DD", "rewardClaimed": true, "rewardCoins": 50 }`
   - Success `200`: `{ "success": true, "user": { ... } }`

10. **`POST /api/game/save-progress`**
    - Body: `{ "userId": "string", "level": 5, "xp": 1200, "stats": { ... } }`
    - Success `200`: `{ "success": true, "message": "تم حفظ المستوى والتقدم بنجاح.", "currentLevel": 5, "totalXP": 1200 }`

11. **`POST /api/user/progress`**
    - Body: `{ "userId": "string", "level": 5, "xp": 1200, "coins": 600, "energy": { "current": 5, "max": 5, "lastRefillTimestamp": 0 } }`
    - Success `200`: `{ "success": true, "user": { ... } }`

### Payments (Kashier Backend Only)
12. **`POST /api/payments/checkout`** (Alias: **`POST /api/payment/create-order`** عبر تحويل `307`)
    - Body: `{ "userId": "string", "itemType": "coins|subscription|energy|skin|season_pass", "itemId": "string", "itemTitle": "string", "amountEgp": 50, "userEmail": "string" }`
    - Success `200`:
      ```json
      { "success": true, "orderId": "ORD_...", "amount": 50, "currency": "EGP", "hash": "HMAC_SHA256", "redirectUrl": "/api/payments/simulate?orderId=ORD_..." }
      ```

13. **`POST /api/payments/kashier-webhook`** (Alias: **`POST /api/payments/webhook`** عبر تحويل `307`)
    - Header: `x-kashier-signature` (أو query/body `signature`)
    - Body: `{ "orderId": "string", "status": "SUCCESS|paid", "userId": "string", "itemType": "coins|season_pass|subscription|energy", "coinsToAdd": 1500 }`
    - Success `200`: `{ "status": "success", "success": true }`
    - Error `400`: `{ "success": false, "error": "توقيع غير صالح، محاولة احتيال مرفوضة." }`

### Rewarded Ads (AdMob)
14. **`POST /api/admob/reward`** (Alias: **`POST /api/ads/reward`** عبر تحويل `307`)
    - Body: `{ "userId": "string", "rewardType": "energy|coins" }`
    - `energy` يعيد الطاقة `5/5`، غير ذلك يضيف `+150` عملة.
    - Success `200`: `{ "success": true, "user": { ... } }`

### مسارات قديمة متبقية في `server.ts` فقط (غير موجودة في `server.js`)
- `POST /api/auth/forgot-password`
- `POST /api/auth/verify-otp`
- `POST /api/paymob/create-payment`
- `GET /api/payment/checkout-simulator`
- `GET /api/payment/check-status/:orderId` و `GET /api/paymob/check-status/:orderId`
- `POST /api/user/sync`
- `POST /api/support/chat`, `POST /api/support/ticket`, `GET /api/support/tickets`

### استدعاءات `fetch` الحالية في الواجهة (`src/`)
- `src/utils/auth.ts`: `/api/auth/register`, `/api/auth/login`, `/api/auth/forgot-password`, `/api/auth/reset-password`
- `src/components/AuthModal.tsx`: `/api/auth/forgot-password`, `/api/auth/verify-otp`
- `src/components/ShopModal.tsx`: `/api/payment/create-order`
- `src/components/PaymobPaymentModal.tsx`: `/api/payment/check-status/:orderId`
- `src/App.tsx`: `/api/ads/reward`, `/api/game/claim-reward`
- `src/components/SupportChatModal.tsx` (غير مربوط): `/api/support/tickets`, `/api/support/chat`, `/api/support/ticket`

---

## 5. قواعد Firestore الحالية (`firestore.rules`)

- `/users/{userId}`: `allow read: if true; allow create, update: if isValidId(userId); allow delete: if false;`
- `/leaderboard/{userId}`: `allow read: if true; allow create, update: if isValidId(userId); allow delete: if false;`
- `/rooms/{roomCode}`: `allow read, write: if true;`
- `/matchmaking_queue/{userId}`: `allow read, write: if true;`

---

## 6. متغيرات البيئة (`.env.example`)

```env
GEMINI_API_KEY="MY_GEMINI_API_KEY"
APP_URL="MY_APP_URL"
MONGODB_URI="mongodb+srv://username:password@cluster0.mongodb.net/?retryWrites=true&w=majority"
MONGODB_DB_NAME="el3ab_nahw_db"
KASHIER_MERCHANT_ID="MID-XXXX-XXXX"
KASHIER_IFRAME_KEY="YOUR_KASHIER_IFRAME_KEY"
KASHIER_API_KEY="YOUR_KASHIER_API_SECRET_KEY"
KASHIER_MODE="test"
KASHIER_WEBHOOK_SECRET="YOUR_KASHIER_WEBHOOK_SECRET"
SMTP_HOST="smtp.example.com"
SMTP_PORT="587"
SMTP_USER="no-reply@example.com"
SMTP_PASS="YOUR_SMTP_PASSWORD"
SMTP_SECURE="false"
SMTP_FROM='"لعبة العب نحو" <no-reply@el3ab-nahw.com>'
VITE_ADMOB_REWARDED_AD_UNIT_ID="ca-app-pub-3940256099942544/5224354917"
```

---

## 7. قائمة الفجوات الأمنية والتقنية المتبقية للإصلاح لاحقاً

1. **مواءمة المسارات بين الواجهة و `server.js`:**
   - ربط `AuthModal.tsx` و `src/utils/auth.ts` بـ `/api/auth/send-otp` (أو إضافة alias `/api/auth/forgot-password` و `/api/auth/verify-otp` في `server.js`).
   - إضافة `GET /api/payment/check-status/:orderId` ومسار محاكاة/ربط فعلي لصفحة الدفع `redirectUrl` في `server.js`.
2. **تشديد `POST /api/payments/kashier-webhook`:** رفض الطلب إذا كان `signature` مفقوداً (`if (!signature || signature !== computedHash)` مع مقارنة `crypto.timingSafeEqual`).
3. **إلزام `verifyToken` وحساب المكافآت على السيرفر فقط:** في `/api/game/claim-reward`, `/api/user/daily-streak`, `/api/game/save-progress`, `/api/user/progress`, `/api/admob/reward`.
4. **إزالة القيم الافتراضية الثابتة والأسرار الاحتياطية:** لـ `JWT_SECRET` و `KASHIER_SECRET_KEY`، ومنع إرجاع `devCode` في الإنتاج.
5. **إزالة `btoa(password)` من `src/utils/auth.ts`** والاعتماد على المصادقة عبر الخادم فقط.
6. **تشديد `firestore.rules`** للتحقق من `request.auth != null` وملكية المستند `request.auth.uid == userId`.
7. **تنظيف الملفات القديمة:** إزالة `server.ts` أو دمجه، حذف `src/components/SupportChatModal.tsx` غير المستخدم، وإعادة تسمية `PaymobPaymentModal.tsx`.
8. **توحيد أسماء متغيرات البيئة** بين `.env.example` و `server.js` (`KASHIER_WEBHOOK_SECRET` مقابل `KASHIER_SECRET_KEY`، و `KASHIER_MERCHANT_ID` مقابل `KASHIER_ACCOUNT_KEY`، وإضافة `JWT_SECRET`).
