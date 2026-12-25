# MASTER_TASKS — قائمة المهام الشاملة

الحالات: `Pending` / `In Progress` / `Implemented` / `Tested` / `Verified` / `Blocked`

| # | المهمة | الحالة | الدليل/الملاحظة |
|---|---|---|---|
| 1 | Audit شامل + نقطة استعادة Git | Verified | `PROJECT_AUDIT.md` + commit `63ec8b0` |
| 2 | بحث التصميم العالمي | Verified | `DESIGN_RESEARCH.md` |
| 3 | محرك لعبة مشترك (قواعد، بوت، حالة) | Verified | `shared/engine.mjs` + 18 اختبار محرك |
| 4 | خادم API موحّد + MongoDB/ذاكرة تطوير | Verified | `server.js`, `server/store.js` |
| 5 | مصادقة bcrypt/JWT + إبطال جلسة + Google OAuth حقيقي | Verified (Google يحتاج إعداد Firebase للإنتاج) | اختبارات API؛ لا بديل وهمي |
| 6 | OTP آمن (hash، انتهاء، محاولات، لمرة واحدة) | Verified | اختبار OTP في `server/api.test.ts` |
| 7 | مكافآت يومية/سلسلة بمعادلة خادم + منع تكرار وتزامن | Verified | اختبارات streak + concurrency |
| 8 | تحدٍ يومي خادمي + استلام مرة واحدة | Verified | اختبار daily challenge |
| 9 | إزالة التلاعب بـ XP/عملات/مستوى/طاقة | Verified | اختبار tamper + حذف المسارات القديمة |
| 10 | بوابة الأونلاين المستوى 7 خادمياً | Verified | اختبار level 6/7 + tamper |
| 11 | غرف أونلاين + طابور + انسحاب + مهلة اتصال | Verified | اختبار room flow + forfeit |
| 12 | الجوكر الذهبي/الفضي وقواعد السحب/الدور/التكرار/التعادل | Verified | استخدام واحد لكل جوكر (+2 ذهبي / +1 فضي)، حفظ مع الكلمات، منع السحب بالجوكر، كسر التعادل بأقل أشكال ثم `draw`؛ اختبارات المحرك + API |
| 13 | أوضاع tutorial/bot/blitz/expert/multiplayer | Verified | اختبار أوضاع + تدفق متصفح |
| 14 | بوتات 4 مستويات (منطق مختلف، بلا غش) | Verified | اختبارات إحصائية + bot turn |
| 15 | متجر بأسعار خادم + Webhook موقّع + idempotent + reversed | Verified (تجريبي) / Blocked للإنتاج (مفاتيح) | اختبارات الدفع؛ `PAYMENT_SETUP.md` |
| 16 | دفع حقيقي (Paymob/Fawry...) | Blocked | يتطلب حساب تاجر وتوثيق من المالك |
| 17 | مكافآت الإعلانات | Blocked | معطلة بوضوح حتى مزود موثوق؛ لا مكافآت وهمية |
| 18 | لوحة معلم + فصول + رموز منتهية + تقارير + كلمات مخصصة | Verified | اختبار teacher classes + تقرير حقيقي + E2E لكتابة العربية والبحث الحي (`e2e/teacher.spec.ts`) |
| 19 | لوحة صدارة بلا بريد | Verified | اختبار leaderboard |
| 20 | مسار موسم بمكافآت مرة واحدة | Verified | اختبار season claim |
| 21 | نظام تصميم + مكونات موحدة | Verified | `index.css`, `ui/Primitives.tsx` |
| 22 | إعادة تصميم الشاشات الأساسية + شريط تنقل + شاشات مستقلة | Implemented/Verified | Home, Matches, Learn, Cards, Shop, Game, Modals |
| 23 | بطاقات بالشعار المصغّر والظهر الرسمي | Verified | وجوه رسمية من PDF (125 بطاقة) + ظهر `card-back-clean.jpg` + `ASSET_REGISTER.md` |
| 24 | شاشة لعب جديدة + حركات + إيقاف مؤقت | Verified (E2E + API) | `GameBoard.tsx`, `e2e/game.spec.ts` |
| 25 | ملف شخصي + إنجازات + إحصائيات + سجل مباريات + انضمام فصل | Verified | `ProfileModal.tsx` + API |
| 26 | PWA (manifest + SW للإنتاج) | Implemented | `manifest.webmanifest`, `sw.js`, `main.tsx` |
| 27 | الوضع الداكن الكامل + عمى الألوان + ثيمات البطاقات | Verified (E2E + لقطات) | `e2e/settings.spec.ts` + `index.css`؛ الوجه الرسمي ثابت والألوان غير معتمدة على اللون وحده |
| 28 | شخصيات متحركة احترافية (أول/أسد) | Implemented (مؤقت) / Blocked (أصول نهائية) | SVG أصلية مؤقتة `owl-temp.svg`/`lion-temp.svg` + `CharacterAvatar`؛ يلزم أصول فنية نهائية |
| 29 | تأكيد البريد الإلكتروني | Pending | يحتاج تصميم تدفق ورسالة تأكيد |
| 30 | اختبارات تعليمية مستقلة/اختبار سريع | Pending | التدريب الموجّه والمطابقة يغطيان جزءاً كبيراً |
| 31 | إشعارات Push | Blocked | يحتاج إعداد VAPID/APNs وقراراً |
| 32 | صفحات الخصوصية والشروط المعتمدة قانونياً | Pending (مراجعة قانونية) | لا نولّد نصوصاً قانونية نهائية |
| 33 | تسجيل دخول Apple | Pending/Blocked | يتطلب حساب Apple Developer وService ID |
| 34 | مراجعة فيديو الشرح الرسمي | Blocked | تعذر قراءة محتوى يوتيوب آلياً |
| 35 | الاختبارات (43 وحدة/API + 9 E2E) + lint + build | Verified | `TEST_REPORT.md`, `docs/e2e-report.json`, `docs/e2e-screenshots/` |
| 36 | توثيق التسليم والملفات الناقصة | Verified | `HANDOVER.md`, `MISSING_ASSETS.md`, `ASSET_REGISTER.md` |
| 37 | تدفق كلمات/جمل لانهائي بلا تكرار | Verified | `shared/engine.mjs` + اختبارات التدفق اللانهائي وعدم التكرار |
| 38 | رفع المستودع إلى GitHub | Blocked | لا remote مضبوط ولا `gh`/صلاحيات؛ يلزم رابط المستودع وحساب المالك |
| 39 | نشر Vercel / التحقق من النطاق | Blocked | لا `vercel` CLI/حساب/مشروع مضبوط؛ لم يُتحقق من `el3bnahw.vercel.app` |
| 40 | تحسين أداء المؤقتات (React Profiler) | Verified | `GameTimers.tsx` + `scripts/profile-*.json` (متوسط 14.731→0.285ms) |
| 41 | فحص PDFs الرسمية واستخراج أوجه البطاقات | Verified | 7 ملفات/46 صفحة + 125 لقطة؛ `ASSET_REGISTER.md` |
| 42 | تركيب الجملة من عدة كلمات على الأرض (المثلث/الدائرة الكبيرة) | Pending (قرار المالك) | فجوة موثقة في الكتيّب مقابل التطبيق الرقمي الحالي |
