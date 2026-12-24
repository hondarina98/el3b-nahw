# MASTER_TASKS — قائمة المهام الشاملة

الحالات: `Pending` / `In Progress` / `Implemented` / `Tested` / `Verified` / `Blocked`

| # | المهمة | الحالة | الدليل/الملاحظة |
|---|---|---|---|
| 1 | Audit شامل + نقطة استعادة Git | Verified | `PROJECT_AUDIT.md` + commit `63ec8b0` |
| 2 | بحث التصميم العالمي | Verified | `DESIGN_RESEARCH.md` |
| 3 | محرك لعبة مشترك (قواعد، بوت، حالة) | Verified | `shared/engine.mjs` + 16 اختبار محرك |
| 4 | خادم API موحّد + MongoDB/ذاكرة تطوير | Verified | `server.js`, `server/store.js` |
| 5 | مصادقة bcrypt/JWT + إبطال جلسة + Google OAuth حقيقي | Verified (Google يحتاج إعداد Firebase للإنتاج) | اختبارات API؛ لا بديل وهمي |
| 6 | OTP آمن (hash، انتهاء، محاولات، لمرة واحدة) | Verified | اختبار OTP في `server/api.test.ts` |
| 7 | مكافآت يومية/سلسلة بمعادلة خادم + منع تكرار وتزامن | Verified | اختبارات streak + concurrency |
| 8 | تحدٍ يومي خادمي + استلام مرة واحدة | Verified | اختبار daily challenge |
| 9 | إزالة التلاعب بـ XP/عملات/مستوى/طاقة | Verified | اختبار tamper + حذف المسارات القديمة |
| 10 | بوابة الأونلاين المستوى 7 خادمياً | Verified | اختبار level 6/7 + tamper |
| 11 | غرف أونلاين + طابور + انسحاب + مهلة اتصال | Verified | اختبار room flow + forfeit |
| 12 | بطاقات الملك/الوزير وقواعد السحب/الدور/التكرار | Verified | اختبارات المحرك + API |
| 13 | أوضاع tutorial/bot/blitz/expert/multiplayer | Verified | اختبار أوضاع + تدفق متصفح |
| 14 | بوتات 4 مستويات (منطق مختلف، بلا غش) | Verified | اختبارات إحصائية + bot turn |
| 15 | متجر بأسعار خادم + Webhook موقّع + idempotent + reversed | Verified (تجريبي) / Blocked للإنتاج (مفاتيح) | اختبارات الدفع؛ `PAYMENT_SETUP.md` |
| 16 | دفع حقيقي (Paymob/Fawry...) | Blocked | يتطلب حساب تاجر وتوثيق من المالك |
| 17 | مكافآت الإعلانات | Blocked | معطلة بوضوح حتى مزود موثوق؛ لا مكافآت وهمية |
| 18 | لوحة معلم + فصول + رموز منتهية + تقارير + كلمات مخصصة | Verified | اختبار teacher classes + تقرير حقيقي |
| 19 | لوحة صدارة بلا بريد | Verified | اختبار leaderboard |
| 20 | مسار موسم بمكافآت مرة واحدة | Verified | اختبار season claim |
| 21 | نظام تصميم + مكونات موحدة | Verified | `index.css`, `ui/Primitives.tsx` |
| 22 | إعادة تصميم الشاشات الأساسية + شريط تنقل + شاشات مستقلة | Implemented/Verified | Home, Matches, Learn, Cards, Shop, Game, Modals |
| 23 | بطاقات بالشعار المصغّر والظهر الرسمي | Verified | `CardViews.tsx`, `card-back-official.jpeg` |
| 24 | شاشة لعب جديدة + حركات + إيقاف مؤقت | Verified (متصفح + API) | `GameBoard.tsx` |
| 25 | ملف شخصي + إنجازات + إحصائيات + سجل مباريات + انضمام فصل | Verified | `ProfileModal.tsx` + API |
| 26 | PWA (manifest + SW للإنتاج) | Implemented | `manifest.webmanifest`, `sw.js`, `main.tsx` |
| 27 | الوضع الداكن الكامل | Pending | يحتاج مراجعة تباين شاملة دون تغيير ألوان البطاقات |
| 28 | شخصيات متحركة احترافية (أول/أسد) | Blocked (أصول) | لا توجد أصول شخصيات منفصلة؛ لا نستخدم إيموجي كبديل نهائي |
| 29 | تأكيد البريد الإلكتروني | Pending | يحتاج تصميم تدفق ورسالة تأكيد |
| 30 | اختبارات تعليمية مستقلة/اختبار سريع | Pending | التدريب الموجّه والمطابقة يغطيان جزءاً كبيراً |
| 31 | إشعارات Push | Blocked | يحتاج إعداد VAPID/APNs وقراراً |
| 32 | صفحات الخصوصية والشروط المعتمدة قانونياً | Pending (مراجعة قانونية) | لا نولّد نصوصاً قانونية نهائية |
| 33 | تسجيل دخول Apple | Pending/Blocked | يتطلب حساب Apple Developer وService ID |
| 34 | مراجعة فيديو الشرح الرسمي | Blocked | تعذر قراءة محتوى يوتيوب آلياً |
| 35 | الاختبارات (41) + lint + build | Verified | `TEST_REPORT.md` |
| 36 | توثيق التسليم والملفات الناقصة | Verified | `HANDOVER.md`, `MISSING_ASSETS.md` |
