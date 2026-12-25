/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { motion } from 'motion/react';
import {
  Play,
  GraduationCap,
  Flame,
  Coins,
  Zap,
  Settings as SettingsIcon,
  ShoppingBag,
  Trophy,
  Users,
  Target,
  BookOpen,
  Lock,
  ChevronLeft,
  Sparkles,
  Timer,
  Crown,
  Shield,
  BarChart3,
  LogIn,
  User as UserIcon,
} from 'lucide-react';
import { GameMode, UserProfile } from '../game/types';
import { CATEGORY_META } from '../game/data';
import { calculateLevelAndXP } from '../game/rules';
import { formatArabicNumber, shapeLabel } from '../game/helpers';
import { BrandLogo, ProgressBar } from './ui/Primitives';
import { ShapeCardView, WordCardView, CardBackView, ShapeGlyph } from './CardViews';
import { CharacterAvatar } from './CharacterAvatar';

interface HomeScreenProps {
  profile: UserProfile;
  onPlay: (mode?: GameMode) => void;
  onQuickTutorial: () => void;
  onOpenProfile: () => void;
  onOpenDailyStreak: () => void;
  onOpenDailyChallenge: () => void;
  onOpenShop: () => void;
  onOpenSeasonPass: () => void;
  onOpenTeacher: () => void;
  onOpenLeaderboard: () => void;
  onOpenLearn: () => void;
  onOpenSettings: () => void;
  onOpenAuth: () => void;
  onOpenEnergyInfo: () => void;
}

const DEMO_WORD = {
  id: 'demo_word',
  category: 'nominal_sentence' as const,
  text: 'العِلْمُ نُورٌ',
  explanation: '',
};
const DEMO_NOUN = { id: 'demo_noun', category: 'noun' as const, text: 'الكِتَابُ', explanation: '' };
const DEMO_SHAPE = {
  id: 'demo_shape',
  shape: 'big_triangle' as const,
  label: 'جملة اسمية',
  color: '#C92A2A',
  bonusPoints: 2,
};

export const HomeScreen: React.FC<HomeScreenProps> = ({
  profile,
  onPlay,
  onQuickTutorial,
  onOpenProfile,
  onOpenDailyStreak,
  onOpenDailyChallenge,
  onOpenShop,
  onOpenSeasonPass,
  onOpenTeacher,
  onOpenLeaderboard,
  onOpenLearn,
  onOpenSettings,
  onOpenAuth,
  onOpenEnergyInfo,
}) => {
  const levelData = calculateLevelAndXP(profile.xp || 0);
  const todayKey = profile.dailyChallenge?.dateKey;
  const hasUnclaimedStreak = profile.lastRewardClaimedKey !== todayKey;
  const energy = profile.energy || { current: 5, max: 5, lastRechargeTime: Date.now() };
  const energyFull = energy.current >= energy.max;
  const nextRefillMin = Math.max(1, Math.ceil((energy.lastRechargeTime + 15 * 60 * 1000 - Date.now()) / 60000));
  const challenge = profile.dailyChallenge;
  const challengePercent = Math.min(100, Math.round(((challenge?.currentCount || 0) / (challenge?.targetCount || 1)) * 100));
  const challengeReady = (challenge?.currentCount || 0) >= (challenge?.targetCount || 1) && !challenge?.completed;
  const onlineUnlocked = !!profile.isAdmin || levelData.level >= 7;

  return (
    <div className="play-bg min-h-[100dvh] w-full flex flex-col pb-24">
      {/* Top bar */}
      <header className="w-full max-w-6xl mx-auto px-3 sm:px-6 pt-3 sm:pt-4">
        <div className="bg-white/90 backdrop-blur-md border border-[#e9dff5] rounded-[24px] shadow-sm px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <BrandLogo className="h-11 sm:h-12 w-auto shrink-0" />
            <div className="hidden xs:block sm:block leading-tight">
              <div className="font-display font-extrabold text-[#2b1b4f] text-base sm:text-lg">العب نحو</div>
              <div className="text-[10px] sm:text-[11px] font-bold text-[#857b98]">تعلّم النحو باللعب</div>
            </div>
          </div>

          {/* Stat chips */}
          <div className="flex items-center justify-center gap-1.5 sm:gap-2 flex-wrap order-3 sm:order-2 w-full sm:w-auto">
            <button type="button" onClick={onOpenDailyStreak} className="stat-chip relative hover:border-[#fdba74]" title="سلسلة الدخول اليومية">
              <Flame size={15} className="text-[#f97316]" />
              <span>{formatArabicNumber(profile.loginStreak || 1)}</span>
              <span className="text-[#857b98] text-[11px]">يوم</span>
              {hasUnclaimedStreak && <span className="absolute -top-1 -left-1 w-2.5 h-2.5 rounded-full bg-[#f97316] ring-2 ring-white" />}
            </button>
            <button type="button" onClick={onOpenShop} className="stat-chip hover:border-[#fcd34d]" title="العملات الذهبية — افتح المتجر">
              <Coins size={15} className="text-[#d9970f]" />
              <span>{formatArabicNumber(profile.coins || 0)}</span>
            </button>
            <button type="button" onClick={onOpenEnergyInfo} className="stat-chip hover:border-[#7dd3d3]" title="طاقة المباريات">
              <Zap size={15} className="text-[#0ea5a5]" />
              <span>{energy.current}/{energy.max}</span>
              {!energyFull && <span className="text-[10px] text-[#857b98] hidden sm:inline">({nextRefillMin} د)</span>}
            </button>
          </div>

          {/* Profile & actions */}
          <div className="flex items-center gap-1.5 order-2 sm:order-3">
            <button
              type="button"
              onClick={onOpenProfile}
              className="flex items-center gap-2 rounded-2xl border border-[#e2d7f0] bg-white hover:bg-[#f7f2ff] px-2 py-1.5 transition-colors"
              title="الملف الشخصي"
            >
              <CharacterAvatar
                avatar={profile.avatar}
                customAvatarUrl={profile.customAvatarUrl}
                name={profile.name || profile.username}
                className="w-8 h-8 rounded-xl bg-[#ede9fe] border border-[#c4b5fd] text-lg shrink-0"
                imgClassName="w-[90%] h-[90%] object-contain"
              />
              <span className="text-right hidden md:block">
                <span className="block text-xs font-black text-[#2b1b4f] leading-tight max-w-[110px] truncate">{profile.name || profile.username}</span>
                <span className="block text-[10px] font-bold text-[#6d28d9] leading-tight">المستوى {levelData.level}</span>
              </span>
            </button>
            <button type="button" className="icon-btn !w-9 !h-9" onClick={onOpenDailyChallenge} aria-label="التحدي اليومي" title="التحدي اليومي">
              <Target size={17} className={challengeReady ? 'text-[#d97706]' : ''} />
            </button>
            <button type="button" className="icon-btn !w-9 !h-9" onClick={onOpenLeaderboard} aria-label="لوحة الصدارة" title="لوحة الصدارة">
              <BarChart3 size={17} />
            </button>
            <button type="button" className="icon-btn !w-9 !h-9" onClick={onOpenSettings} aria-label="الإعدادات" title="الإعدادات">
              <SettingsIcon size={17} />
            </button>
            <button type="button" className="icon-btn !w-9 !h-9" onClick={onOpenAuth} aria-label="الحساب" title="الحساب">
              <LogIn size={17} />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-3 sm:px-6 py-5 sm:py-7 space-y-6 sm:space-y-8">
        {/* HERO */}
        <section className="grid grid-cols-1 lg:grid-cols-[1.08fr_0.92fr] gap-5 lg:gap-8 items-center">
          <div className="space-y-4 sm:space-y-5">
            <span className="chip bg-[#ede9fe] text-[#5b21b6] border border-[#ddd6fe] w-fit">
              <Sparkles size={14} /> لعبة تعليمية لتعلّم أساسيات النحو
            </span>
            <h1 className="font-display font-extrabold text-[#2b1b4f] leading-[1.25] text-[clamp(1.9rem,5.4vw,3.4rem)]">
              تعلّم النحو…
              <br />
              <span className="text-[#6d28d9]">والعب بذكاء!</span>
            </h1>
            <p className="text-sm sm:text-base font-semibold text-[#6e6483] leading-loose max-w-xl">
              طابق الأشكال الصحيحة بالكلمات والجمل، واستخدم البطاقات الخاصة: <strong className="text-[#2b1b4f]">الجوكر الذهبي</strong> و<strong className="text-[#2b1b4f]">الجوكرين الفضيين</strong>، وتدرّب مع بوتات ذكية ثم نافس أصدقاءك. الكلمات والجمل تتجدد بلا توقف!
            </p>

            <div className="flex flex-wrap items-center gap-2.5">
              <motion.button
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => onPlay()}
                className="btn btn-primary btn-lg min-w-[190px]"
              >
                <Play size={20} /> العب الآن
              </motion.button>
              <button type="button" onClick={onOpenLearn} className="btn btn-soft btn-lg">
                <GraduationCap size={19} /> تعلّم القواعد
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] sm:text-xs font-bold text-[#6e6483]">
              <span className="inline-flex items-center gap-1.5"><Shield size={14} className="text-[#0ea5a5]" /> تدريب مجاني بلا طاقة</span>
              <span className="inline-flex items-center gap-1.5"><Users size={14} className="text-[#d9368f]" /> أونلاين من المستوى 7</span>
              <span className="inline-flex items-center gap-1.5"><Timer size={14} className="text-[#6d28d9]" /> مباراة خاطفة 15 ثانية</span>
            </div>

            {/* Progress snapshot */}
            <div className="surface p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-extrabold">
                  <span className="text-[#2b1b4f]">المستوى {levelData.level} {onlineUnlocked && <span className="text-[#0b8484]">• الأونلاين مفتوح</span>}</span>
                  <span className="text-[#6e6483]">{levelData.currentLevelXP}/{levelData.xpForNextLevel} XP</span>
                </div>
                <ProgressBar value={levelData.progressPercent} />
                {!onlineUnlocked && (
                  <p className="text-[10px] font-bold text-[#857b98]">يفتح اللعب أونلاين عند المستوى 7 (متبقٍ {Math.max(0, 7 - levelData.level)} مستويات).</p>
                )}
              </div>
              <button
                type="button"
                onClick={onOpenDailyChallenge}
                className="text-right rounded-2xl bg-[#f5f0fb] hover:bg-[#efe7fb] p-2.5 transition-colors"
              >
                <div className="flex items-center justify-between text-xs font-extrabold">
                  <span className="text-[#2b1b4f]">تحدي اليوم {challengeReady && '• جائزته جاهزة 🎁'}</span>
                  <span className="text-[#6d28d9]">{challenge?.currentCount || 0}/{challenge?.targetCount || 1}</span>
                </div>
                <div className="mt-1.5">
                  <ProgressBar value={challengePercent} color={challengeReady ? 'linear-gradient(90deg,#16a34a,#0ea5a5)' : undefined} />
                </div>
                <div className="text-[10px] font-bold text-[#6e6483] mt-1.5 truncate">{challenge?.title || 'تحدي نحوي يومي'}</div>
              </button>
            </div>
          </div>

          {/* Card showcase */}
          <div className="relative h-[300px] sm:h-[380px] lg:h-[420px] hidden sm:block" aria-hidden="true">
            {/* Original temporary character art (owl) — replaced when official character files arrive */}
            <CharacterAvatar
              avatar="🦉"
              decorative
              className="absolute left-[2%] bottom-[10%] w-[100px] sm:w-[120px] z-30 pointer-events-none drop-shadow-[0_10px_18px_rgba(43,27,79,0.25)] animate-float-soft"
            />
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[230px] sm:w-[270px] rotate-[-7deg] -translate-x-[56%] opacity-95 pointer-events-none">
              <CardBackView size="auto" className="shadow-xl" />
            </div>
            <div className="absolute left-1/2 top-[46%] -translate-x-1/2 -translate-y-1/2 w-[180px] sm:w-[200px] rotate-[9deg] translate-x-[58%] pointer-events-none">
              <ShapeCardView card={DEMO_SHAPE} size="auto" disabled />
            </div>
            <div className="absolute left-1/2 top-[48%] -translate-x-1/2 -translate-y-1/2 w-[190px] sm:w-[220px] z-10 animate-float-soft pointer-events-none" style={{ ['--tilt' as any]: '-2deg' }}>
              <WordCardView card={DEMO_WORD} size="auto" disabled className="!shadow-2xl" />
            </div>
            <div className="absolute left-[4%] bottom-[6%] w-[108px] rotate-[-12deg] z-20 pointer-events-none">
              <WordCardView card={DEMO_NOUN} size="auto" disabled />
            </div>
            <div className="absolute right-[5%] top-[3%] w-[104px] rotate-[12deg] z-20 pointer-events-none">
              <ShapeCardView
                card={{ id: 'demo_king', shape: 'king', label: 'جوكر ذهبي', color: '#EAB308', bonusPoints: 2, usesLeft: 1 }}
                size="auto"
                disabled
              />
            </div>
            {/* Decorative blobs */}
            <div className="absolute -z-10 left-[10%] top-[8%] w-40 h-40 rounded-full bg-[#5cc9d6]/20 blur-2xl" />
            <div className="absolute -z-10 right-[8%] bottom-[8%] w-44 h-44 rounded-full bg-[#f28c28]/20 blur-2xl" />
          </div>

          {/* Mobile cards strip */}
          <div className="sm:hidden flex items-center justify-center gap-2 pt-1" aria-hidden="true">
            <div className="w-[108px] -rotate-6">
              <ShapeCardView card={DEMO_SHAPE} size="auto" disabled />
            </div>
            <div className="w-[122px] z-10 -translate-y-2">
              <WordCardView card={DEMO_WORD} size="auto" disabled />
            </div>
            <div className="w-[98px] rotate-6">
              <WordCardView card={DEMO_NOUN} size="auto" disabled />
            </div>
          </div>
        </section>

        {/* MODES */}
        <section className="space-y-3">
          <div className="flex items-end justify-between gap-2">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#2b1b4f]">اختر طريقة اللعب</h2>
              <p className="text-xs sm:text-sm font-semibold text-[#6e6483]">خمسة أساليب مختلفة، وكلها تحافظ على قواعد اللعبة نفسها.</p>
            </div>
            <button type="button" onClick={() => onPlay()} className="btn btn-ghost btn-sm shrink-0">
              كل الأوضاع <ChevronLeft size={16} />
            </button>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
            <ModeCard
              icon="🤖"
              title="ضد البوت"
              desc="4 مستويات ذكاء من سهل إلى أسطوري"
              color="plum"
              onClick={() => onPlay('bot')}
            />
            <ModeCard
              icon="⚡"
              title="مباراة خاطفة"
              desc="15 ثانية للدور • 20 بطاقة"
              color="teal"
              onClick={() => onPlay('blitz')}
            />
            <ModeCard
              icon="🎓"
              title="وضع الخبراء"
              desc="بدون الجوكر الذهبي والفضي • تحدٍّ خالص"
              color="orange"
              onClick={() => onPlay('expert')}
            />
            <ModeCard
              icon={onlineUnlocked ? '🌍' : <Lock size={22} />}
              title="أونلاين"
              desc={onlineUnlocked ? 'غرف خاصة وبحث تلقائي عن خصم' : `يفتح عند المستوى 7 (أنت ${levelData.level})`}
              color={onlineUnlocked ? 'magenta' : 'muted'}
              onClick={() => onPlay('multiplayer')}
              locked={!onlineUnlocked}
            />
          </div>
        </section>

        {/* FEATURES */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <button type="button" onClick={onOpenLearn} className="surface p-4 text-right hover:-translate-y-0.5 transition-transform flex items-start gap-3 md:col-span-2">
            <span className="w-12 h-12 rounded-2xl bg-[#d9f5f3] text-[#0b8484] flex items-center justify-center shrink-0">
              <BookOpen size={24} />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-extrabold text-[#2b1b4f]">مسار التعلّم النحوي</h3>
                <span className="chip bg-[#ecfdf5] text-[#047857] border border-[#a7f3d0]">5 وحدات تفاعلية</span>
              </div>
              <p className="text-xs sm:text-sm font-semibold text-[#6e6483] leading-relaxed mt-1">
                الاسم، الفعل، الحرف، الجملة الاسمية، والجملة الفعلية: قاعدة مبسطة، أمثلة، ثم تدريب موجّه على النوع نفسه.
              </p>
              <div className="flex flex-wrap gap-1.5 mt-2.5">
                {CATEGORY_META.map((m) => (
                  <span key={m.id} className="inline-flex items-center gap-1 rounded-full bg-[#f7f2ff] border border-[#e9dff5] px-2 py-0.5 text-[10px] font-extrabold text-[#4c1d95]">
                    <ShapeGlyph shape={m.shape} className="w-3.5 h-3.5" /> {m.label}
                  </span>
                ))}
              </div>
            </div>
          </button>

          <button type="button" onClick={onOpenTeacher} className="surface p-4 text-right hover:-translate-y-0.5 transition-transform flex items-start gap-3">
            <span className="w-12 h-12 rounded-2xl bg-[#ede9fe] text-[#6d28d9] flex items-center justify-center shrink-0">
              <Users size={24} />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-extrabold text-[#2b1b4f]">لوحة المعلم</h3>
                {profile.isPremium || profile.isAdmin ? (
                  <span className="chip bg-[#ecfdf5] text-[#047857] border border-[#a7f3d0]">مفتوحة</span>
                ) : (
                  <span className="chip bg-[#fff7ed] text-[#9a3412] border border-[#fed7aa]">VIP</span>
                )}
              </div>
              <p className="text-xs sm:text-sm font-semibold text-[#6e6483] leading-relaxed mt-1">
                فصول حقيقية برمز انضمام محدود الصلاحية، تقارير طلاب فعلية، وبنك كلمات مخصص يظهر في مباريات طلابك.
              </p>
            </div>
          </button>

          <button type="button" onClick={onOpenShop} className="surface p-4 text-right hover:-translate-y-0.5 transition-transform flex items-start gap-3">
            <span className="w-12 h-12 rounded-2xl bg-[#fef3c7] text-[#b45309] flex items-center justify-center shrink-0">
              <ShoppingBag size={24} />
            </span>
            <div className="min-w-0">
              <h3 className="font-extrabold text-[#2b1b4f]">متجر اللعبة</h3>
              <p className="text-xs sm:text-sm font-semibold text-[#6e6483] leading-relaxed mt-1">عملات، طاقة، إطارات، بطاقة الموسم واشتراك المعلمين بأسعار يحددها الخادم.</p>
            </div>
          </button>

          <button type="button" onClick={onOpenSeasonPass} className="surface p-4 text-right hover:-translate-y-0.5 transition-transform flex items-start gap-3">
            <span className="w-12 h-12 rounded-2xl bg-[#fce7f3] text-[#be185d] flex items-center justify-center shrink-0">
              <Trophy size={24} />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-extrabold text-[#2b1b4f]">مسار الموسم</h3>
                <span className="chip bg-[#ede9fe] text-[#5b21b6] border border-[#ddd6fe]">7 مراحل</span>
              </div>
              <p className="text-xs sm:text-sm font-semibold text-[#6e6483] leading-relaxed mt-1">مكافآت مجانية وممتازة تُستلم مرة واحدة لكل مرحلة، دون تكرار.</p>
            </div>
          </button>

          <button type="button" onClick={onOpenDailyChallenge} className="surface p-4 text-right hover:-translate-y-0.5 transition-transform flex items-start gap-3">
            <span className="w-12 h-12 rounded-2xl bg-[#fff7ed] text-[#c2410c] flex items-center justify-center shrink-0">
              <Target size={24} />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-extrabold text-[#2b1b4f]">التحديات النحوية اليومية</h3>
                {challengeReady && <span className="chip bg-[#fef3c7] text-[#92400e] border border-[#fde68a]">جاهزة 🎁</span>}
              </div>
              <p className="text-xs sm:text-sm font-semibold text-[#6e6483] leading-relaxed mt-1">{challenge?.description || 'تحدٍ نحوي يتجدد كل يوم مع مكافأة XP وإطار خاص.'}</p>
            </div>
          </button>

          <button type="button" onClick={onOpenLeaderboard} className="surface p-4 text-right hover:-translate-y-0.5 transition-transform flex items-start gap-3">
            <span className="w-12 h-12 rounded-2xl bg-[#e0f2fe] text-[#0369a1] flex items-center justify-center shrink-0">
              <BarChart3 size={24} />
            </span>
            <div className="min-w-0">
              <h3 className="font-extrabold text-[#2b1b4f]">لوحة الصدارة</h3>
              <p className="text-xs sm:text-sm font-semibold text-[#6e6483] leading-relaxed mt-1">ترتيب اللاعبين الحقيقيين بنقاط الخبرة، بأسماء العرض فقط دون بريد إلكتروني.</p>
            </div>
          </button>
        </section>

        {/* Rules strip */}
        <section className="surface p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#2b1b4f]">تذكير سريع بالقواعد</h2>
              <p className="text-xs sm:text-sm font-semibold text-[#6e6483]">الشكل يطابق نوع الكلمة — والبطاقات الخاصة تضيف متعة واستراتيجية.</p>
            </div>
            <button type="button" onClick={onOpenLearn} className="btn btn-soft btn-sm shrink-0 w-fit">
              الدليل الكامل <ChevronLeft size={15} />
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mt-4">
            {CATEGORY_META.map((m) => (
              <div key={m.id} className="rounded-2xl border border-[#eee5f8] bg-[#fffdf9] p-2.5 flex flex-col items-center text-center gap-1.5">
                <ShapeGlyph shape={m.shape} className="w-9 h-9" />
                <span className="text-xs font-extrabold text-[#2b1b4f]">{m.label}</span>
                <span className="text-[10px] font-bold text-[#857b98] leading-tight">{m.shapeLabel}</span>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
            <div className="rounded-2xl border border-[#fde68a] bg-[#fffbeb] p-3 flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-white flex items-center justify-center border border-[#fde68a]"><Crown size={18} className="text-[#d97706]" /></span>
              <p className="text-[11px] sm:text-xs font-bold text-[#78350f] leading-relaxed">الجوكر الذهبي (الملك): بطاقة واحدة، تطابق أي شكل مرة واحدة، وتُحسب بكلمتين (+2) ضمن كروت الكلمات في نهاية المباراة.</p>
            </div>
            <div className="rounded-2xl border border-[#ddd6fe] bg-[#f5f3ff] p-3 flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-white flex items-center justify-center border border-[#ddd6fe] text-lg">📜</span>
              <p className="text-[11px] sm:text-xs font-bold text-[#4c1d95] leading-relaxed">الجوكران الفضيان (الوزير): بطاقتان، كل منهما تطابق أي شكل مرة واحدة وتُحسب بكلمة واحدة (+1) في نهاية المباراة. عند تعادل النقاط يفوز صاحب أشكال اليد الأقل.</p>
            </div>
          </div>
        </section>
      </main>

      <footer className="w-full max-w-6xl mx-auto px-3 sm:px-6 pb-5 pt-1">
        <div className="border-t border-[#e9dff5] pt-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] font-bold text-[#857b98]">
          <span>© {new Date().getFullYear()} العب نحو — لعبة تعليمية لتعلّم أساسيات النحو العربي.</span>
          <div className="flex items-center gap-3 flex-wrap justify-center">
            <button type="button" onClick={onOpenLearn} className="hover:text-[#6d28d9]">دليل اللعب</button>
            <a href="https://lozaworld.com/product/%D9%84%D8%B9%D8%A8%D8%A9-%D8%A7%D9%84%D8%B9%D8%A8-%D9%86%D8%AD%D9%88-3/" target="_blank" rel="noreferrer" className="hover:text-[#6d28d9]">
              النسخة الورقية
            </a>
            <span className="inline-flex items-center gap-1"><UserIcon size={12} /> بياناتك محفوظة على الخادم</span>
          </div>
        </div>
      </footer>
    </div>
  );
};

const MODE_COLORS: Record<string, string> = {
  plum: 'bg-[#ede9fe] text-[#5b21b6] border-[#ddd6fe]',
  teal: 'bg-[#d9f5f3] text-[#0b8484] border-[#a7e8e5]',
  orange: 'bg-[#ffedd5] text-[#c2410c] border-[#fed7aa]',
  magenta: 'bg-[#fce7f3] text-[#be185d] border-[#fbcfe8]',
  muted: 'bg-[#f3f0f7] text-[#857b98] border-[#e9e2f2]',
};

const ModeCard: React.FC<{
  icon: React.ReactNode;
  title: string;
  desc: string;
  color: keyof typeof MODE_COLORS;
  onClick: () => void;
  locked?: boolean;
}> = ({ icon, title, desc, color, onClick, locked }) => (
  <button
    type="button"
    onClick={onClick}
    className={`surface p-3.5 sm:p-4 text-right hover:-translate-y-1 transition-transform group flex flex-col gap-2.5 ${locked ? 'opacity-85' : ''}`}
  >
    <div className="flex items-center justify-between">
      <span className={`w-11 h-11 rounded-2xl border flex items-center justify-center text-2xl font-black ${MODE_COLORS[color]}`}>{icon}</span>
      {locked ? <Lock size={15} className="text-[#857b98]" /> : <ChevronLeft size={18} className="text-[#b8a9d1] group-hover:text-[#6d28d9] transition-colors" />}
    </div>
    <div>
      <h3 className="font-extrabold text-[#2b1b4f] text-sm sm:text-base leading-snug">{title}</h3>
      <p className="text-[11px] sm:text-xs font-semibold text-[#6e6483] leading-relaxed mt-1">{desc}</p>
    </div>
  </button>
);
