/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { motion } from 'motion/react';

interface ArchitectureModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ArchitectureModal: React.FC<ArchitectureModalProps> = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<'stack' | 'schema' | 'matchmaking' | 'features'>('features');

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md">
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        className="w-full max-w-3xl bg-slate-900 border-2 border-cyan-500/40 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-cyan-900 via-blue-900 to-indigo-950 p-5 text-white flex items-center justify-between border-b border-cyan-500/30">
          <div className="flex items-center gap-3">
            <span className="text-3xl">🏗️</span>
            <div>
              <h3 className="text-xl font-black">الدليل المعماري والـ 40 ميزة للعبة "العب نحو"</h3>
              <p className="text-xs text-cyan-200">هندسة React Native + Expo + Firebase وتوثيق الميزات الكاملة</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center font-bold transition-all cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-800 bg-slate-900/80 p-2 gap-2 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveTab('features')}
            className={`py-2 px-4 rounded-xl font-bold text-xs whitespace-nowrap transition-all cursor-pointer ${
              activeTab === 'features' ? 'bg-cyan-600 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            قائمة الـ 40 تحسين وميزة (20 UI + 20 Game)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('stack')}
            className={`py-2 px-4 rounded-xl font-bold text-xs whitespace-nowrap transition-all cursor-pointer ${
              activeTab === 'stack' ? 'bg-cyan-600 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            الهندسة المعمارية (Tech Stack)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('schema')}
            className={`py-2 px-4 rounded-xl font-bold text-xs whitespace-nowrap transition-all cursor-pointer ${
              activeTab === 'schema' ? 'bg-cyan-600 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            مخطط قاعدة البيانات (Firestore Schema)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('matchmaking')}
            className={`py-2 px-4 rounded-xl font-bold text-xs whitespace-nowrap transition-all cursor-pointer ${
              activeTab === 'matchmaking' ? 'bg-cyan-600 text-white shadow' : 'text-slate-400 hover:text-white'
            }`}
          >
            التوفيق وذكاء الروبوت (Matchmaking & AI)
          </button>
        </div>

        {/* Content */}
        <div className="p-5 sm:p-6 overflow-y-auto no-scrollbar flex-1 space-y-6 text-sm text-slate-300">
          {activeTab === 'features' && (
            <div className="space-y-6">
              <div>
                <h4 className="text-base font-black text-amber-400 mb-3 flex items-center gap-2">
                  <span>✨</span>
                  <span>أولاً: 20 تحسين لواجهة المستخدم وتجربة المستخدم (UI/UX)</span>
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">1. انفجارات الجسيمات (Particle Explosions):</span> عند مطابقة الكارت بنجاح تنطلق جسيمات ونجوم بفيزياء Framer Motion.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">2. ردود الفعل اللمسية (Haptic Feedback):</span> اهتزاز تفاعلي خفيف عبر navigator.vibrate عند النجاح واهتزاز تحذيري عند الخطأ.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">3. تخطيط ثابت 100%:</span> الشاشة مقفلة بأبعاد المنفذ (No Scrollbars) بدون تمرير مع تناسب جوال أصيل.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">4. هوية Moon الأصلية:</span> شعار دار نشر MOON مع الألوان البصرية المستوحاة من العلبة المادية.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">5. إضاءة وهج الكروت:</span> توهج ناعم وديناميكي للكروت القابلة للعب عند حلول دور اللاعب.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">6. حركة سحب ودمج (Card Merging):</span> انتقال سلس وبصري للكارت من الأرض إلى كومة نتائج اللاعب.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">7. نمط ليلي وفضائي مريح:</span> تدرجات ليلية عميقة تخفف إجهاد العين أثناء اللعب المتواصل.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">8. تصميم صوتي تركيبي (Web Audio):</span> مؤثرات صوتية نقية لقلب الكروت ورنين نغمي متناغم عند النجاح.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">9. مؤشر هالة الدور:</span> إضاءة دائرية حول أفاتار اللاعب أو الروبوت النشط حالياً.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">10. عداد دور دائري:</span> شريط توقيت يتناقص لتوضيح الثواني المتبقية (خاصة في نمط Blitz).
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">11. عمق ثلاثي الأبعاد للبطاقات:</span> ظلال واقعية وسمك طبقات يحاكي كروت الورق المقوى الحقيقية.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">12. عرض كروت البنوك المتبقية:</span> عداد مرئي وتجسيم لكومة بنك الكلمات وبنك الأشكال.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">13. دعم عمى الألوان:</span> رموز هندسية واضحة ومتباينة (مثلث، دائرة، مربع) مع كتابة صريحة.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">14. تلميحات تعليمية ذكية:</span> شارات مساعدة اختيارية تظهر في المستويات الأولى ومفتاح تحكم بالإعدادات.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">15. شاشة نصر ملحمية (Confetti):</span> احتفال بقصاصات الورق المتطايرة مع تحليل نقاط الكلمات والجواكر.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">16. أفاتارات كرتونية تفاعلية:</span> تعبيرات بصرية فرحة بالانتصار وتشجيعية عند التعلم.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">17. مؤشرات جودة الاتصال:</span> نقطة خضراء تفاعلية للأونلاين والحالة المتصلة.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">18. هوية الزخارف والخط الأصلي:</span> خطوط عربية فصيحة (Tajawal / Cairo) وتطابق مع لوحة اللعبة الأصلية.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">19. إشعارات Toast سريعة ومرحة:</span> عبارات مثل "النحو ملعبك!" و"ضربة موفقة!" تعزز الحماس.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">20. وضع توفير البطارية:</span> خيار مخصص في الإعدادات يقلل استهلاك المعالج ومعدل الجسيمات.
                  </div>
                </div>
              </div>

              <div>
                <h4 className="text-base font-black text-purple-400 mb-3 flex items-center gap-2">
                  <span>🎮</span>
                  <span>ثانياً: 20 ميزة ونمط لعب لتعظيم الاحتفاظ (Retention & Gameplay)</span>
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">1. نظام التحدي اليومي:</span> مهام تتغير يومياً مع عداد تقدم ومكافآت XP وإطارات صور رمزية فريدة.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">2. بطاقة مسار النحو (Battle Pass):</span> مسار تقدم المستويات يفتح شخصيات وإطارات كرتونية جديدة.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">3. نمط السرعة (Blitz Mode):</span> دور مدته 5 إلى 8 ثوانٍ فقط لاختبار سرعة البديهة والتركيز.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">4. البطولات الأسبوعية:</span> تصفيات نحوية تعطي كؤوساً تظهر في الملف الشخصي.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">5. وضع الفرق (2 ضد 2):</span> مشاركة بنك النقاط بين لاعبين ضد فريق منافس.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">6. مكافآت الدخول المتتالي (Streak):</span> زيادة مضاعف نقاط الخبرة مع الاستمرار اليومي.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">7. ألقاب مخصصة قابلة للتجهيز:</span> ألقاب مثل "سيبويه الصغير"، "صقر الفصاحة"، "فارس الإعراب".
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">8. رسائل الدردشة السريعة:</span> عبارات مثل "لعبة رائعة!" و"النحو سهل!" وتفاعل آمن ومرح.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">9. غرف مخصصة برمز سري:</span> إنشاء غرف خاصة للعب العائلي أو فصول المدارس والمعلمين.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">10. بنك كلمات متجدد وموسع:</span> خوارزمية توليد عشوائي غنية بأفعال وأسماء وجمل مشكولة.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">11. تصنيف الدوريات (Ranked Mode):</span> تصنيفات برونزية وفضية وذهبية وماسية.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">12. سجل وإعادة المباريات:</span> تتبع آخر المباريات ومعدل الانتصارات والأخطاء.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">13. تخصيص ظهور البطاقات:</span> إمكانية اختيار ألوان وخلفيات بطاقات الأشكال.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">14. أندية وتحالفات النحو (Clans):</span> تجمعات طلابية للتعاون وإكمال الأهداف الجماعية.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">15. الأحداث والمواسم الخاصة:</span> مواسم رمضانية ومواسم دراسية مع جوائز مميزة.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">16. وضع الخبير (No Jokers):</span> تعطيل كروت الملك والوزير للاعتماد التام على القواعد الصرفة.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">17. سجل تاريخ المباريات:</span> رسوم بيانية توضح تطور دقة اللاعب عبر الأيام.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">18. إعادة الاتصال الذكي:</span> تولي الروبوت اللعب التلقائي لحين عودة اللاعب دون انقطاع المباراة.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">19. نظام حماية الانسحاب العادل:</span> حماية نقاط اللاعبين الملتزمين عند خروج الخصم.
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700">
                    <span className="font-bold text-white">20. وضع "تعلم من أخطائك":</span> نافذة تعليمية تعرض الكروت التي أخطأ بها اللاعب مع الشرح النحوي الكامل لكل حالة!
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'stack' && (
            <div className="space-y-4">
              <h4 className="text-base font-black text-white">بنية تطبيق الهاتف المحمول Native (Android APK & iOS)</h4>
              <p className="leading-relaxed">
                لبناء تطبيق موبايل أصيل (100% Native Feel) للعبة "العب نحو" يدعم تصدير APK سريع مع تعدد لاعبين في الوقت الحقيقي، نوصي بالحزمة المتكاملة التالية:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-2xl bg-slate-800/90 border border-slate-700">
                  <div className="font-black text-cyan-400 text-sm mb-1">الواجهة الأمامية (Frontend)</div>
                  <p><strong>React Native + Expo SDK 52+:</strong> يدعم تصدير APK عبر EAS Build مباشرة، ويوفر بيئة تشغيل سريعة بمحرك Hermes JavaScript وتفاعل أصيل 60 FPS دون أي تأخير، مع مكونات React Native Reanimated للحركات الفيزيائية السريعة.</p>
                </div>
                <div className="p-3 rounded-2xl bg-slate-800/90 border border-slate-700">
                  <div className="font-black text-amber-400 text-sm mb-1">محرك الوقت الحقيقي (Real-time Engine)</div>
                  <p><strong>Firebase Firestore Snapshot Listeners + Cloud Functions:</strong> الاستماع المباشر لغرف المباريات (onSnapshot) لزمن استجابة فائق السرعة (&lt;50ms) لمزامنة الكروت والدور، ومصادقة Firebase Auth الآمنة.</p>
                </div>
                <div className="p-3 rounded-2xl bg-slate-800/90 border border-slate-700">
                  <div className="font-black text-emerald-400 text-sm mb-1">منطق الحماية في السيرفر (Server-Authoritative)</div>
                  <p><strong>Firebase Cloud Functions v2:</strong> التحقق من صحة حركة مطابقة الكارت ومنع أي تلاعب محلي، واحتساب النقاط تلقائياً في السيرفر وتحديث سجلات الإنجازات والـ XP.</p>
                </div>
                <div className="p-3 rounded-2xl bg-slate-800/90 border border-slate-700">
                  <div className="font-black text-purple-400 text-sm mb-1">تخزين البيانات والعمل دون إنترنت (Offline Sync)</div>
                  <p><strong>Firestore Offline Persistence + MMKV / AsyncStorage:</strong> إمكانية لعب طور التدريب والذكاء الاصطناعي أوفلاين تماماً بدون إنترنت، مع مزامنة تقدم التحديات اليومية تلقائياً عند عودة الاتصال.</p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'schema' && (
            <div className="space-y-4">
              <h4 className="text-base font-black text-white">مخطط قاعدة بيانات Firestore NoSQL للعبة متعددة اللاعبين</h4>
              <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 font-mono text-xs text-cyan-300 overflow-x-auto space-y-4">
                <div>
                  <span className="text-purple-400 font-bold block">// 1. مجموعة المستخدمين users/[userId]</span>
                  {`{
  uid: "usr_99812",
  username: "فارس النحو",
  avatar: "🦅",
  avatarFrame: "emerald_frame",
  title: "سيبويه الصغير",
  level: 8,
  xp: 1420,
  stats: {
    gamesWon: 14,
    gamesPlayed: 18,
    totalMatches: 82,
    accuracyRate: 94
  },
  unlockedAchievements: ["first_win", "noun_master"],
  dailyChallengeProgress: { date: "2026-10-28", count: 4, completed: false },
  createdAt: Timestamp
}`}
                </div>

                <div>
                  <span className="text-purple-400 font-bold block">// 2. غرف ومباريات الوقت الحقيقي rooms/[roomId]</span>
                  {`{
  roomId: "ROOM_4482",
  mode: "ranked" | "blitz" | "expert",
  status: "waiting" | "active" | "finished",
  turnPlayerId: "usr_99812",
  turnDeadline: Timestamp,
  players: [
    { uid: "usr_99812", name: "فارس", avatar: "🦅", handCount: 4, score: 7 },
    { uid: "usr_bot_01", name: "روبوت الخوارزمي", isBot: true, handCount: 4, score: 5 }
  ],
  boardCards: [
    { id: "w_1", text: "الشَّجَرَةُ", category: "noun" },
    { id: "w_2", text: "يَرْكُضُ", category: "verb" },
    ... // بالضبط 8 كروت مكشوفة
  ],
  shapeBankRemaining: 24,
  wordBankRemaining: 18,
  createdAt: Timestamp,
  lastAction: { player: "usr_99812", shapeId: "s_3", wordId: "w_1", valid: true }
}`}
                </div>

                <div>
                  <span className="text-purple-400 font-bold block">// 3. لوحة المتصدرين العالمية leaderboards/global</span>
                  {`{
  topPlayers: [
    { rank: 1, uid: "usr_100", username: "أمير البيان", xp: 12500, level: 32, avatar: "👑" },
    { rank: 2, uid: "usr_200", username: "سيبويه العرب", xp: 11200, level: 29, avatar: "🦁" }
  ],
  updatedAt: Timestamp
}`}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'matchmaking' && (
            <div className="space-y-4">
              <h4 className="text-base font-black text-white">خوارزمية التوفيق العادل (Fair Level-Based Matchmaking) وذكاء الروبوت</h4>
              <p className="leading-relaxed text-xs">
                تقوم خوارزمية التوفيق بفحص مستوى اللاعب الحالي (مثال: مستوى 10) والبحث في قائمة الانتظار عن لاعبين في نطاق [المستوى - 2 ، المستوى + 2]. إذا لم يتم العثور على منافس في غضون 6 ثوانٍ، يتم إدخال روبوت ذكاء اصطناعي (Bot AI) يحاكي نفس مستوى خبرة اللاعب لضمان عدم الانتظار وتوفير تجربة فورية.
              </p>
              <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 font-mono text-xs text-amber-300">
                {`function matchmakePlayer(player) {
  const minLvl = Math.max(1, player.level - 2);
  const maxLvl = player.level + 2;
  
  // البحث في طابور التوفيق السحابي
  const candidate = matchQueue.find(p => p.level >= minLvl && p.level <= maxLvl);
  if (candidate) return createRoom(player, candidate);
  
  // الاحتياط الذكي الفوري (Bot AI بمستوى مطابق)
  return spawnIntelligentBot(player.level);
}`}
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};
