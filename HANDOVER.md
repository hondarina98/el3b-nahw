# HANDOVER — تسليم المشروع

## 1. كيف تشغّل المشروع محلياً
```bash
npm install --legacy-peer-deps
npm run dev      # http://localhost:3000
```
- بدون `.env`: يعمل التطوير بمخزن ذاكرة (تُفقد البيانات عند إعادة التشغيل) وبوضع دفع تجريبي، وOTP يحتاج `EXPOSE_DEV_OTP=true` في `.env` ليعمل محلياً.
- انسخ `.env.example` إلى `.env` وعدّل القيم.
- لإعادة توليد صور معاينة PDF (غير المضمنة في Git): `node scripts/render-pdfs.mjs` ثم `node scripts/render-instructions.mjs`.
- لجرد الأصول: `node scripts/asset-inventory.mjs` (يحدّث `docs/asset-inventory.json`).

## 2. الاختبارات
```bash
npm run lint
npm test              # 43 اختباراً: 9 قواعد + 18 محرك + 16 API
npm run build
npm run test:e2e      # 9 اختبارات Playwright (يشغّل خادم اختبار على 3100 بمخزن ذاكرة)
```
- E2E يحتاج Chromium الخاص بـ Playwright (`npx playwright install chromium` مرة واحدة).
- التقرير: `docs/e2e-report.json`؛ اللقطات: `docs/e2e-screenshots/`.
- قياس الأداء: `node scripts/measure-profile.mjs` (يتطلب خادم التطوير شغّالاً)؛ النتائج المحفوظة في `scripts/profile-*.json`.

## 3. ما أُنجز فعلياً
- محرك لعبة مشترك على الخادم (قواعد، بوتات، حالة مباراة) + اختبارات: جوكر ذهبي واحد (`+2`) وجوكران فضيان (`+1`) كل منهم استخدام واحد ثم يُحفظ مع الكلمات، تدفق كلمات/جمل لانهائي بلا تكرار، نهاية عند نفاد بنك الأشكال وتعذّر الحركة مع كسر التعادل بأقل أشكال ثم تعادل صريح.
- خادم Express موحد: مصادقة، OTP، Google، مكافآت، تحديات، مباريات، أونلاين، متجر/دفع، موسم، معلم/فصول، صدارة، health.
- واجهة React جديدة: نظام تصميم، شريط تنقل سفلي وشاشات (رئيسية/مباريات/قواعد/بطاقات/متجر)، شاشة لعب على الخادم، PWA.
- البطاقات: وجوه رسمية مقصوصة من `مونتاج كروت ألعب نحو.pdf` (125 لقطة) + ربط 7 أشكال/جوكر و84 نصاً + ظهر رسمي نظيف + ثيمات «عصري/مجري» تغيّر الظهر فقط + شعار بنسخ محسّنة.
- المظهر والوصول: وضع داكن، وضع عمى الألوان بعلامات غير لونية، تقليل الحركة، ثيمات محفوظة في الحساب (`selectedCardBack`)، معاينات حية.
- الأداء: فصل المؤقتات في `GameTimers.tsx`؛ React Profiler يثبت 0 commits لـ `BoardBody` ومتوسط 0.285ms لـ `GameBoard`.
- لوحة المعلم: كتابة عربية طويلة مستقرة، بحث حي، فصل مستقر.
- شخصيات SVG مؤقتة أصلية للبومة والأسد عبر `CharacterAvatar`.
- توثيق كامل: `PROJECT_AUDIT`, `DESIGN_RESEARCH`, `PAYMENT_SETUP`, `MISSING_ASSETS`, `ASSET_REGISTER`, `PROJECT_PROGRESS`, `TEST_REPORT`, `BUG_TRACKER`, `DESIGN_SYSTEM`, `PROJECT_STATUS`, `MASTER_TASKS`, `RELEASE_CHECKLIST`.

## 4. ما لم يُنجز / يحتاج تدخل المالك
| البند | السبب | المطلوب |
|---|---|---|
| رفع GitHub | لا remote مضبوط ولا `gh`/حساب في البيئة | إنشاء/تزويد رابط مستودع GitHub وحساب مصرّح ثم `git remote add origin ... && git push -u origin master` |
| نشر Vercel والنطاق | لا `vercel` CLI/حساب/مشروع؛ لم يُتحقق من `el3bnahw.vercel.app` | ربط المستودع بـ Vercel من حساب المالك وتزويد متغيرات البيئة |
| دفع إنتاجي حقيقي | لا حساب تاجر/مفاتيح | فتح حساب Paymob (أو بديل) وإرسال المفاتيح؛ راجع `PAYMENT_SETUP.md` |
| MongoDB إنتاجي | لا رابط قاعدة بيانات | تزويد `MONGODB_URI` |
| SMTP | لا مزود بريد | تزويد بيانات SMTP |
| حساب المالك (Admin) | لا `ADMIN_EMAILS` | تحديد بريد المالك بعد إنشائه |
| مكافآت الإعلانات | لا مزود موثوق | مزود إعلانات + سر تحقق |
| Google OAuth | يحتاج إعداد Firebase Console | Client ID + نطاقات |
| شخصيات فنية نهائية (بومة/أسد) | توجد SVG مؤقتة فقط | ملفات PNG/SVG/طبقات فنية نهائية (متحركة) |
| تركيب الجملة من عدة كلمات على الأرض | قاعدة الكتيّب للمثلث/الدائرة الكبيرة غير منفذة رقمياً | قرار المالك: تنفيذها أم الاكتفاء بمطابقة بطاقة جملة واحدة |
| تأكيد البريد، Apple، Push، خطوط/أصوات أصلية | خارج النطاق/تحتاج إعدادات وأصولاً | حسب الأولوية |
| اختبار أجهزة حقيقية | الاختبار الآلي على Chromium headless | اختبار PWA/اللمس/الصوت على iPhone/Android قبل الإطلاق |
| صفحات الخصوصية والشروط | تحتاج مراجعة قانونية | نصوص معتمدة من المالك/المستشار القانوني |

## 5. ملاحظة Git
- `design files/` و`some pages source/` أصول مرجعية مملوكة **غير متتبعة في Git** (لا تُحذف ولا تُدرج).
- `docs/pdf-previews/*.png` مستبعدة من Git (14MB)؛ `manifest.json` فقط مُدرج.
- ملفات `docs/e2e-screenshots/` (~7MB) و`public/assets/cards/official/` (~1.3MB) مُدرجة كأدلة/أصول لازمة للتشغيل.

## 6. أين تبدأ؟
1. اقرأ `PROJECT_PROGRESS.md` (القسم 8 لآخر جولة) و`ASSET_REGISTER.md`.
2. اقرأ `MISSING_ASSETS.md` و`PAYMENT_SETUP.md`.
3. جهّز `.env` ثم `npm run dev` واختبر التسجيل والدخول.
4. بعد إرسال المفاتيح/الأصول: تُدمج مباشرة في نفس البنية دون إعادة بناء (الأصول في `public/assets/`، أسرار الخادم في `.env`، مزود الدفع Adapter حول `completePaidOrder`).

## 7. ملاحظات صيانة
- `shared/content.mjs` هو مصدر المحتوى (119 بطاقة كلمة/جملة، تحديات، متجر، مواسم) — عدّله بحذر وأعد تشغيل الاختبارات.
- `shared/engine.mjs` هو مصدر القواعد — أي تعديل يجب أن يمر عبر اختبارات المحرك والـ API.
- `src/game/officialCards.ts` يربط نصوص البنك بصور PDF؛ عدّله عند إضافة نصوص جديدة.
- `src/game/data.ts` و`rules.ts` واجهات رقيقة تستورد المحرك المشترك.
- الأسرار لا تُوضع أبداً في `src/` أو `public/`.
- `POST /api/test/fixtures/grant` موجود فقط عند `NODE_ENV !== 'production' && ENABLE_TEST_FIXTURES=true` (يستخدمه E2E فقط).
