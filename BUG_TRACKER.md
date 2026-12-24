# BUG_TRACKER — سجل المشكلات والإصلاحات

| # | المشكلة | السبب الجذري | الملفات | الخطورة | الإصلاح | الاختبار المثبت | الحالة |
|---|---|---|---|---|---|---|---|
| 1 | منح مشرف لأي مستخدم باسم `hondarina` | `checkIsAdmin` يفحص الاسم/البريد القادم من التسجيل | `server.js`, `src/utils/auth.ts` | حرجة | إزالة الفحص المحلي؛ المشرف من `ADMIN_EMAILS` فقط | `registration ... never grants admin by username` | Fixed |
| 2 | تعديل XP/عملات/مستوى/طاقة من العميل | مسارات `/api/user/progress` و`/api/game/save-progress` تثق بالجسم | `server.js` | حرجة | حذف المسارات؛ كل التعديلات خادمية | `client cannot grant itself XP...` | Fixed |
| 3 | تجاوز توقيع Webhook | التحقق فقط إذا وُجد التوقيع + استخدام `userId/itemType/coinsToAdd` من الإشعار | `server.js` | حرجة | توقيع إلزامي HMAC + timingSafeEqual + بيانات الطلب المخزنة + تحقق المبلغ | `shop & payment ...` | Fixed |
| 4 | OTP ضعيف/مكشوف | Math.random، تخزين صريح، بلا حد محاولات، devCode بلا شرط | `server.js`, `AuthModal.tsx`, `auth.ts` | حرجة | crypto.randomInt + HMAC + TTL + 5 محاولات + لمرة واحدة + dev فقط | `OTP reset flow ...` | Fixed |
| 5 | كلمات مرور في localStorage | حسابات محلية `btoa(password)` | `src/utils/auth.ts`, `AuthModal.tsx` | حرجة | إزالة الحسابات المحلية وتنظيف المفاتيح القديمة | فحص كود + تسجيل/دخول API | Fixed |
| 6 | Firestore مفتوح للكتابة | قواعد `allow read, write: if true` | `firestore.rules`, `multiplayer.ts` | حرجة | رفض كل الوصول؛ الأونلاين عبر API | مراجعة قواعد + اختبار غرف | Fixed |
| 7 | أونلاين بلا تحقق مستوى 7 | الشرط في الواجهة فقط | `server.js`, `MatchmakingModal.tsx` | عالية | `requireOnlineEligible` على الخادم | `online gate ... level 7` | Fixed |
| 8 | تكرار النقاط بإعادة إرسال الحركة | لا moveId | `shared/engine.mjs`, `server.js` | عالية | moveId إلزامي + processedMoves + إعادة الحالة دون تطبيق | `Wazir ... repeated moveId` + `online room flow` | Fixed |
| 9 | فقدان نقاط القنبلة/المبارزة | تعديل `score` ثم إعادة حسابه من البطاقات | `shared/engine.mjs` | عالية | `modifier` محفوظ في حالة اللاعب | `bomb explosion ...` + `duel ...` | Fixed |
| 10 | نهاية المباراة مبكرة | إنهاء فور نفاد البنك حتى مع بقاء الأرض | `shared/engine.mjs` | متوسطة | نهاية عند إفراغ الأرض مع نفاد الكلمات؛ فوز من يفرغ يده مع نفاد الأشكال؛ منع التعطل | `emptying ...` (3 اختبارات) | Fixed |
| 11 | جدول السلسلة يخالف المعادلة | قيم ثابتة في الواجهة وإرسالها للخادم | `DailyStreakModal.tsx`, `server.js` | عالية | المعادلة الرسمية على الخادم وعرض `streakInfo` | `daily streak claim ...` | Fixed |
| 12 | مكافأة إعلان وهمية | مؤقت 5 ثوانٍ محلي | `RewardedAdModal.tsx`, `server.js` | عالية | تعطيل واضح حتى مزود موثوق (503) | `ads ... ADS_UNAVAILABLE` | Fixed (disabled) |
| 13 | بيانات معلم/متجر/موسم وهمية | ثوابت في الواجهة ومنح محلي | `TeacherDashboardModal`, `ShopModal`, `SeasonPassModal` | عالية | API حقيقي + خادم + idempotency + فصول/كلمات | اختبارات teacher/shop/season | Fixed |
| 14 | `checkAndPerformDailyReset` يصفّر الإنجازات | منطق قديم + اختبار يثبّته | `src/game/rules.ts`, `rules.test.ts` | متوسطة | الإنجازات دائمة؛ يتجدد التحدي فقط | `checkAndPerformDailyReset renews...` | Fixed |
| 15 | بطاقات اليد غير مرئية | `.playing-card { width:100% }` يتجاوز `w-[76px]` | `src/index.css` | متوسطة | إزالة `width:100%` والاعتماد على فئات العرض | فحص متصفح + قياس 76×106 | Fixed |
| 16 | حزمة JS كبيرة + ZIP قديم منشور | Firebase في الحزمة الرئيسية + 9MB ZIP | `AuthModal.tsx`, `App.tsx`, `public/` | متوسطة | Firebase Auth lazy + حذف ZIP | build: 611KB + 108KB chunk | Fixed |
| 17 | `/api/payment/check-status` غير موجود | عدم توافق العميل والخادم | `server.js`, `PaymentModal.tsx` | عالية | مسار حالة الطلب مع تحقق الملكية | اختبار check-status | Fixed |
| 18 | قص النصوص/منع التكبير | `user-scalable=no` + أحجام 7px + truncate | `index.html`, CSS, بطاقات | متوسطة | إزالة منع التكبير + clamp/cqw + السماح بالتمرير | فحص متصفح 266–561px | Fixed |
| 19 | `npm install` يفشل | تعارض peer deps | `package.json` | منخفضة | توثيق `--legacy-peer-deps` + `package-lock.json` | تثبيت ناجح | Fixed (docs) |
| 20 | الوضع الداكن | غير منفّذ | `index.css`, الإعدادات | متوسطة | — | — | Pending |
| 21 | شخصيات متحركة رسمية | أصول غير متوفرة | — | متوسطة | — | — | Blocked (أصول) |
| 22 | دفع إنتاجي حقيقي | يتطلب حساب تاجر ومفاتيح | `server.js` | عالية | Adapter جاهز للوصل + توثيق | اختبارات تجريبية فقط | Blocked (خارجي) |
