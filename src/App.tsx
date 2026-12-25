/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState, Profiler } from 'react';
import {
  UserProfile,
  GameSettings,
  GameMode,
  Player,
  MatchMistake,
  BotDifficulty,
  DeckSizeOption,
  SpecialFeaturesConfig,
  GameMatchSummary,
  MatchRewardSummary,
  MatchSnapshot,
  GrammarCategory,
  GameSettingsCardTheme,
} from './game/types';
import { GameBoard } from './components/GameBoard';
import { HomeScreen } from './components/HomeScreen';
import { BottomNav, MainTab } from './components/BottomNav';
import { CardsScreen } from './components/CardsScreen';
import { CardThemeContext } from './components/CardViews';
import { ProfileModal } from './components/ProfileModal';
import { DailyChallengeModal } from './components/DailyChallengeModal';
import { DailyStreakModal } from './components/DailyStreakModal';
import { LeaderboardModal } from './components/LeaderboardModal';
import { LearnFromMistakesModal } from './components/LearnFromMistakesModal';
import { VictoryModal } from './components/VictoryModal';
import { SettingsModal } from './components/SettingsModal';
import { MatchmakingModal } from './components/MatchmakingModal';
import { AuthModal } from './components/AuthModal';
import { ExplanationModal } from './components/ExplanationModal';
import { ShopModal } from './components/ShopModal';
import { TeacherDashboardModal } from './components/TeacherDashboardModal';
import { SeasonPassModal } from './components/SeasonPassModal';
import { RewardedAdModal, RewardType } from './components/RewardedAdModal';
import { LevelUpModal } from './components/LevelUpModal';
import { Modal, Alert, BrandLogo, Spinner } from './components/ui/Primitives';
import { soundManager } from './utils/sound';
import { triggerHaptic } from './utils/haptics';
import {
  fetchCurrentUser,
  getStoredSession,
  clearUserSession,
  logoutAccount,
  purgeLegacyLocalAuth,
} from './utils/auth';
import { apiRequest, ApiError } from './api/client';
import { Zap } from 'lucide-react';

const STORAGE_KEY_SETTINGS = 'al3ab_nahw_settings_v4';

/**
 * Lightweight React Profiler hook for the game screen. It records real commits
 * (id, phase, actualDuration, baseDuration, timestamp) on window.__EL3AB_PROFILE__
 * so performance checks (and Playwright tests) can report measured numbers.
 */
function onGameProfilerRender(
  id: string,
  phase: 'mount' | 'update' | 'nested-update',
  actualDuration: number,
  baseDuration: number
) {
  if (typeof window === 'undefined') return;
  const w = window as any;
  if (!w.__EL3AB_PROFILE__) w.__EL3AB_PROFILE__ = { commits: [] as any[], totalActual: 0 };
  const store = w.__EL3AB_PROFILE__;
  store.commits.push({ id, phase, actualDuration, baseDuration, at: performance.now() });
  store.totalActual += actualDuration;
  if (store.commits.length > 500) store.commits.splice(0, store.commits.length - 500);
}

const DEFAULT_SETTINGS: GameSettings = {
  soundEnabled: true,
  hapticsEnabled: true,
  batterySaver: false,
  colorBlindMode: false,
  darkMode: false,
  showHints: false,
  reduceMotion: false,
  cardTheme: 'classic',
};

interface ActiveMatch {
  key: string;
  mode: GameMode;
  opponent: { name: string; avatar: string; customAvatarUrl?: string; level: number; isBot: boolean };
  turnSeconds: number;
  options: {
    deckSize?: DeckSizeOption;
    botDifficulty?: BotDifficulty;
    specialFeatures?: SpecialFeaturesConfig;
    focusCategory?: GrammarCategory | null;
    onlineRoomCode?: string;
    onlineRole?: 'host' | 'guest';
    onlineInitialState?: MatchSnapshot | null;
  };
}

export default function App() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authOpen, setAuthOpen] = useState(false);

  const [gameState, setGameState] = useState<'home' | 'playing'>('home');
  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [activeMatch, setActiveMatch] = useState<ActiveMatch | null>(null);
  const [lastMatchMode, setLastMatchMode] = useState<GameMode>('bot');

  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isDailyChallengeOpen, setIsDailyChallengeOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isMatchmakingOpen, setIsMatchmakingOpen] = useState(false);
  const [matchmakingInitialMode, setMatchmakingInitialMode] = useState<GameMode | null>(null);
  const [matchmakingFocusCategory, setMatchmakingFocusCategory] = useState<GrammarCategory | null>(null);
  const [isLeaderboardOpen, setIsLeaderboardOpen] = useState(false);
  const [isMistakesOpen, setIsMistakesOpen] = useState(false);
  const [isVictoryOpen, setIsVictoryOpen] = useState(false);
  const [isLearnOpen, setIsLearnOpen] = useState(false);
  const [learnInitialTab, setLearnInitialTab] = useState<'game' | 'types' | 'special' | 'features' | 'modes'>('game');
  const [isShopOpen, setIsShopOpen] = useState(false);
  const [isTeacherOpen, setIsTeacherOpen] = useState(false);
  const [isSeasonPassOpen, setIsSeasonPassOpen] = useState(false);
  const [isRewardedAdOpen, setIsRewardedAdOpen] = useState(false);
  const [rewardedAdType, setRewardedAdType] = useState<RewardType>('energy');
  const [isLevelUpOpen, setIsLevelUpOpen] = useState(false);
  const [newLevelReached, setNewLevelReached] = useState(1);
  const [isDailyStreakOpen, setIsDailyStreakOpen] = useState(false);
  const [isEnergyInfoOpen, setIsEnergyInfoOpen] = useState(false);

  const [lastMatchResults, setLastMatchResults] = useState<{
    player: Player;
    opponent: Player;
    earnedXP: number;
    mistakes: MatchMistake[];
    summary?: GameMatchSummary;
    rewards?: MatchRewardSummary | null;
  } | null>(null);

  const [settings, setSettings] = useState<GameSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_SETTINGS);
      if (saved) return { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
    } catch {
      // fallback
    }
    return DEFAULT_SETTINGS;
  });

  /* ------------------------- Session bootstrap ------------------------- */

  useEffect(() => {
    purgeLegacyLocalAuth();
    (async () => {
      const session = getStoredSession();
      if (!session) {
        setAuthLoading(false);
        return;
      }
      try {
        const user = await fetchCurrentUser();
        setProfile(user);
      } catch (err) {
        if (err instanceof ApiError && (err.status === 401 || err.status === 404)) {
          await clearUserSession();
          setProfile(null);
        } else {
          // Transient network issue: keep the cached server-verified profile so the UI opens.
          setProfile(session.user);
        }
      } finally {
        setAuthLoading(false);
      }
    })();
  }, []);

  /* ------------------------- Settings sync ------------------------- */

  useEffect(() => {
    soundManager.setSoundEnabled(settings.soundEnabled);
    soundManager.setHapticsEnabled(settings.hapticsEnabled);
    const prefersReduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const reduce = !!(settings.reduceMotion || prefersReduced);
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.reduceMotion = reduce ? 'true' : 'false';
      document.documentElement.dataset.darkMode = settings.darkMode ? 'true' : 'false';
      document.documentElement.dataset.colorBlindMode = settings.colorBlindMode ? 'true' : 'false';
      document.documentElement.dataset.cardTheme = settings.cardTheme || 'classic';
    }
  }, [settings]);

  // Restore the active card skin from the account (server is the source of truth).
  useEffect(() => {
    if (!profile) return;
    const skinToTheme: Record<string, GameSettingsCardTheme> = {
      skin_classic: 'classic',
      skin_modern: 'modern',
      skin_cosmic: 'cosmic',
    };
    const themeToSkin: Record<GameSettingsCardTheme, string> = {
      classic: 'skin_classic',
      modern: 'skin_modern',
      cosmic: 'skin_cosmic',
    };
    const mapped = skinToTheme[profile.selectedCardBack || 'skin_classic'] || 'classic';
    const owns = profile.isAdmin || mapped === 'classic' || (profile.unlockedSkins || []).includes(themeToSkin[mapped]);
    if (!owns) return;
    setSettings((prev) => {
      if (prev.cardTheme === mapped) return prev;
      const next = { ...prev, cardTheme: mapped };
      try {
        localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, [profile?.id, profile?.selectedCardBack, profile?.unlockedSkins, profile?.isAdmin]);

  const handleUpdateSettings = (newSettings: Partial<GameSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...newSettings };
      try {
        localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  /* ------------------------- Auth handlers ------------------------- */

  const handleLoginSuccess = (user: UserProfile) => {
    setProfile(user);
    setAuthOpen(false);
  };

  const handleLogout = async () => {
    await logoutAccount();
    try {
      const { logoutFirebase } = await import('./firebase/config');
      await logoutFirebase();
    } catch {
      // ignore
    }
    setProfile(null);
    setAuthOpen(false);
    setIsProfileOpen(false);
    setGameState('home');
    setActiveMatch(null);
    setIsVictoryOpen(false);
  };

  /* ------------------------- Profile updates ------------------------- */

  const handleUserUpdated = (user: UserProfile) => {
    setProfile(user);
  };

  const refreshProfile = async () => {
    try {
      const user = await fetchCurrentUser();
      setProfile(user);
      return user;
    } catch {
      return null;
    }
  };

  /* ------------------------- Daily rewards ------------------------- */

  const handleClaimDailyStreak = async (): Promise<{ success: boolean; error?: string }> => {
    if (!profile) return { success: false, error: 'يرجى تسجيل الدخول.' };
    const prevLevel = profile.level;
    try {
      const res = await apiRequest<{ success: boolean; user: UserProfile; coinsReward: number; xpReward: number }>('/api/game/claim-reward', {
        method: 'POST',
        body: '{}',
      });
      handleUserUpdated(res.user);
      if (res.user.level > prevLevel) {
        setIsDailyStreakOpen(false);
        setNewLevelReached(res.user.level);
        setIsLevelUpOpen(true);
      }
      return { success: true };
    } catch (err) {
      const error = err instanceof ApiError ? err.message : 'تعذر استلام المكافأة اليومية.';
      if (err instanceof ApiError && err.code === 'ALREADY_CLAIMED') await refreshProfile();
      return { success: false, error };
    }
  };

  const handleClaimDailyChallenge = async (): Promise<{ success: boolean; error?: string }> => {
    if (!profile) return { success: false, error: 'يرجى تسجيل الدخول.' };
    const prevLevel = profile.level;
    try {
      const res = await apiRequest<{ success: boolean; user: UserProfile }>('/api/game/claim-daily-challenge', {
        method: 'POST',
        body: '{}',
      });
      handleUserUpdated(res.user);
      if (res.user.level > prevLevel) {
        setIsDailyChallengeOpen(false);
        setNewLevelReached(res.user.level);
        setIsLevelUpOpen(true);
      }
      return { success: true };
    } catch (err) {
      const error = err instanceof ApiError ? err.message : 'تعذر استلام مكافأة التحدي.';
      if (err instanceof ApiError && err.code === 'ALREADY_CLAIMED') await refreshProfile();
      return { success: false, error };
    }
  };

  /* ------------------------- Match lifecycle ------------------------- */

  const goToTab = (tab: MainTab, mode?: GameMode | null) => {
    if (tab === 'matches') setMatchmakingInitialMode(mode ?? null);
    setActiveTab(tab);
  };

  const openMatchmaking = (mode?: GameMode, focusCategory?: GrammarCategory | null) => {
    if (!profile) return;
    setMatchmakingInitialMode(mode || null);
    setMatchmakingFocusCategory(focusCategory || null);
    setActiveTab('matches');
  };

  const handleStartGame = async (
    mode: GameMode,
    opponent: { name: string; avatar: string; customAvatarUrl?: string; level: number; isBot: boolean },
    turnSeconds: number,
    options: ActiveMatch['options'] = {}
  ) => {
    if (!profile) return;
    if (mode !== 'tutorial' && mode !== 'multiplayer') {
      // Refresh server-computed energy (auto refill may have added a point).
      let current = profile;
      try {
        const fresh = await fetchCurrentUser();
        setProfile(fresh);
        current = fresh;
      } catch {
        // keep cached profile; the server still authoritatively validates energy
      }
      if ((current.energy?.current ?? 0) <= 0) {
        setRewardedAdType('energy');
        setIsEnergyInfoOpen(true);
        soundManager.playMatchError();
        triggerHaptic('error');
        return;
      }
    }
    triggerHaptic('light');
    setActiveTab('home');
    setLastMatchMode(mode);
    setActiveMatch({
      key: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      mode,
      opponent,
      turnSeconds,
      options,
    });
    setGameState('playing');
  };

  const handleGameEnd = (results: {
    player: Player;
    opponent: Player;
    earnedXP: number;
    mistakes: MatchMistake[];
    summary?: GameMatchSummary;
    rewards?: MatchRewardSummary | null;
  }) => {
    setLastMatchResults(results);
    if (results.rewards?.user) setProfile(results.rewards.user);
    setGameState('home');
    setActiveTab('home');
    setActiveMatch(null);
    setIsVictoryOpen(true);
  };

  const handlePlayAgain = () => {
    setIsVictoryOpen(false);
    setLastMatchResults(null);
    openMatchmaking(lastMatchMode === 'multiplayer' ? 'multiplayer' : lastMatchMode);
  };

  const handleGoHomeFromVictory = () => {
    setIsVictoryOpen(false);
    setLastMatchResults(null);
  };

  const handleQuickTutorial = (category: GrammarCategory | null = null) => {
    if (!profile) return;
    handleStartGame(
      'tutorial',
      { name: 'المعلم النحوي (تدريب موجّه)', avatar: '🦉', level: 1, isBot: true },
      0,
      {
        deckSize: 'small',
        botDifficulty: 'easy',
        specialFeatures: { tickingBomb: false, fogOfWar: false, suddenDeathDuel: false },
        focusCategory: category,
      }
    );
  };

  const openLearn = (tab: typeof learnInitialTab = 'game') => {
    setLearnInitialTab(tab);
    setActiveTab('learn');
  };

  /* ------------------------- Render ------------------------- */

  if (authLoading) {
    return (
      <div dir="rtl" className="min-h-[100dvh] play-bg flex flex-col items-center justify-center gap-4 p-6 text-center">
        <BrandLogo className="h-24 w-auto animate-float-soft" />
        <Spinner className="w-8 h-8" />
        <p className="text-sm font-extrabold text-[#6e6483]">جارٍ التحقق من جلستك…</p>
      </div>
    );
  }

  if (!profile) {
    return (
      <div dir="rtl" className="min-h-[100dvh] play-bg flex flex-col items-center justify-center p-4">
        <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
          <div className="absolute -top-24 -right-16 w-80 h-80 rounded-full bg-[#c4b5fd]/40 blur-3xl" />
          <div className="absolute -bottom-20 -left-16 w-80 h-80 rounded-full bg-[#7dd3d3]/40 blur-3xl" />
        </div>
        <div className="relative z-10 text-center space-y-3 mb-4 max-w-md">
          <BrandLogo className="h-28 w-auto mx-auto" />
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#2b1b4f]">أهلاً بك في العب نحو</h1>
          <p className="text-sm font-semibold text-[#6e6483] leading-relaxed">سجّل الدخول أو أنشئ حساباً لحفظ تقدمك ومستواك ومكافآتك على الخادم.</p>
        </div>
        <AuthModal
          isOpen={true}
          isMandatory={true}
          onClose={() => setAuthOpen(false)}
          onLoginSuccess={handleLoginSuccess}
          onLogout={handleLogout}
          currentProfile={null}
        />
      </div>
    );
  }

  return (
    <CardThemeContext.Provider value={settings.cardTheme}>
    <div dir="rtl" className="min-h-[100dvh] w-full">
      {/* PLAYING */}
      {gameState === 'playing' && activeMatch && (
        <Profiler id="GameBoard" onRender={onGameProfilerRender}>
          <GameBoard
          key={activeMatch.key}
          mode={activeMatch.mode}
          userProfile={profile}
          settings={settings}
          opponentInfo={activeMatch.opponent}
          turnDurationSeconds={activeMatch.turnSeconds}
          deckSize={activeMatch.options.deckSize}
          botDifficulty={activeMatch.options.botDifficulty}
          specialFeatures={activeMatch.options.specialFeatures}
          focusCategory={activeMatch.options.focusCategory}
          onlineRoomCode={activeMatch.options.onlineRoomCode}
          onlineRole={activeMatch.options.onlineRole}
          onlineInitialState={activeMatch.options.onlineInitialState}
          onGameEnd={handleGameEnd}
          onExitGame={() => {
            soundManager.playCardSelect();
            triggerHaptic('light');
            setGameState('home');
            setActiveTab('home');
            setActiveMatch(null);
            refreshProfile();
          }}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onProfileUpdated={handleUserUpdated}
        />
        </Profiler>
      )}

      {/* MAIN TABS */}
      {gameState !== 'playing' && (
        <>
          {activeTab === 'home' && (
            <HomeScreen
              profile={profile}
              onPlay={(mode) => openMatchmaking(mode || undefined)}
              onQuickTutorial={() => openMatchmaking('tutorial')}
              onOpenProfile={() => setIsProfileOpen(true)}
              onOpenDailyStreak={() => setIsDailyStreakOpen(true)}
              onOpenDailyChallenge={() => setIsDailyChallengeOpen(true)}
              onOpenShop={() => goToTab('shop')}
              onOpenSeasonPass={() => setIsSeasonPassOpen(true)}
              onOpenTeacher={() => setIsTeacherOpen(true)}
              onOpenLeaderboard={() => setIsLeaderboardOpen(true)}
              onOpenLearn={() => openLearn('game')}
              onOpenSettings={() => setIsSettingsOpen(true)}
              onOpenAuth={() => setAuthOpen(true)}
              onOpenEnergyInfo={() => setIsEnergyInfoOpen(true)}
            />
          )}

          {activeTab === 'matches' && (
            <div className="play-bg min-h-[100dvh] px-3 sm:px-6 pt-4 sm:pt-6 pb-28">
              <MatchmakingModal
                isOpen
                inline
                onClose={() => {}}
                userProfile={profile}
                initialMode={matchmakingInitialMode}
                initialFocusCategory={matchmakingFocusCategory}
                onStartGame={handleStartGame}
              />
            </div>
          )}

          {activeTab === 'learn' && (
            <div className="play-bg min-h-[100dvh] px-3 sm:px-6 pt-4 sm:pt-6 pb-28">
              <ExplanationModal
                isOpen
                inline
                onClose={() => {}}
                initialTab={learnInitialTab}
                onStartPractice={(category) => handleQuickTutorial(category)}
              />
            </div>
          )}

          {activeTab === 'cards' && <CardsScreen />}

          {activeTab === 'shop' && (
            <div className="play-bg min-h-[100dvh] px-3 sm:px-6 pt-4 sm:pt-6 pb-28">
              <ShopModal
                isOpen
                inline
                onClose={() => {}}
                userProfile={profile}
                onUserUpdated={handleUserUpdated}
              />
            </div>
          )}

          <BottomNav active={activeTab} onChange={(tab) => goToTab(tab)} />
        </>
      )}

      {/* MODALS */}
      <AuthModal
        isOpen={authOpen && !!profile}
        isMandatory={false}
        onClose={() => setAuthOpen(false)}
        onLoginSuccess={handleLoginSuccess}
        onLogout={handleLogout}
        currentProfile={profile}
      />

      <ProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        profile={profile}
        onProfileUpdated={handleUserUpdated}
        onLogout={handleLogout}
      />

      <DailyChallengeModal
        isOpen={isDailyChallengeOpen}
        onClose={() => setIsDailyChallengeOpen(false)}
        challenge={profile.dailyChallenge}
        onClaimReward={handleClaimDailyChallenge}
      />

      <DailyStreakModal
        isOpen={isDailyStreakOpen}
        onClose={() => setIsDailyStreakOpen(false)}
        profile={profile}
        onClaim={handleClaimDailyStreak}
      />

      <LeaderboardModal isOpen={isLeaderboardOpen} onClose={() => setIsLeaderboardOpen(false)} userProfile={profile} />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        userProfile={profile}
        onUserUpdated={handleUserUpdated}
        onOpenShop={() => {
          setIsSettingsOpen(false);
          goToTab('shop');
        }}
      />

      <SeasonPassModal
        isOpen={isSeasonPassOpen}
        onClose={() => setIsSeasonPassOpen(false)}
        userProfile={profile}
        onUserUpdated={handleUserUpdated}
        onOpenShop={() => {
          setIsSeasonPassOpen(false);
          goToTab('shop');
        }}
      />

      <TeacherDashboardModal
        isOpen={isTeacherOpen}
        onClose={() => setIsTeacherOpen(false)}
        userProfile={profile}
        onOpenShop={() => {
          setIsTeacherOpen(false);
          goToTab('shop');
        }}
        onUserUpdated={handleUserUpdated}
      />

      <RewardedAdModal
        isOpen={isRewardedAdOpen}
        onClose={() => setIsRewardedAdOpen(false)}
        rewardType={rewardedAdType}
      />

      {/* Energy info */}
      <Modal
        isOpen={isEnergyInfoOpen}
        onClose={() => setIsEnergyInfoOpen(false)}
        title="طاقة المباريات"
        subtitle="تتجدد الطاقة تلقائياً مع الوقت — دون انتظار إعلانات."
        icon={<Zap size={22} />}
        size="sm"
      >
        <div className="space-y-4">
          <div className="rounded-3xl border-2 border-[#a7e8e5] bg-[#ecfdfa] p-4 text-center">
            <div className="text-4xl font-black text-[#0b6b6b]">{profile.energy?.current ?? 5}<span className="text-lg text-[#6e6483]">/{profile.energy?.max ?? 5}</span></div>
            <div className="text-xs font-extrabold text-[#0b6b6b] mt-1">الطاقة الحالية</div>
            {(profile.energy?.current ?? 5) < (profile.energy?.max ?? 5) && (
              <div className="text-[11px] font-bold text-[#3b6e6e] mt-1.5">
                النقطة التالية خلال {Math.max(1, Math.ceil(((profile.energy?.lastRechargeTime || Date.now()) + 15 * 60 * 1000 - Date.now()) / 60000))} دقيقة تقريباً
              </div>
            )}
          </div>
          <Alert type="info">
            كل مباراة (ضد البوت، الخاطفة، الخبراء، أونلاين) تستهلك نقطة واحدة. «التدريب الموجّه» مجاني دائماً ولا يستهلك طاقة. تتجدد نقطة كل 15 دقيقة حتى 5/5.
          </Alert>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              className="btn btn-soft btn-sm"
              onClick={() => {
                setIsEnergyInfoOpen(false);
                setRewardedAdType('energy');
                setIsRewardedAdOpen(true);
              }}
            >
              مكافآت الإعلانات
            </button>
            <button
              type="button"
              className="btn btn-gold btn-sm"
              onClick={() => {
                setIsEnergyInfoOpen(false);
                goToTab('shop');
              }}
            >
              شحن الطاقة بالعملات
            </button>
          </div>
          <button type="button" className="btn btn-primary w-full" onClick={() => setIsEnergyInfoOpen(false)}>حسناً</button>
        </div>
      </Modal>

      <LevelUpModal isOpen={isLevelUpOpen} newLevel={newLevelReached} onClose={() => setIsLevelUpOpen(false)} />

      <LearnFromMistakesModal
        isOpen={isMistakesOpen}
        onClose={() => setIsMistakesOpen(false)}
        mistakes={lastMatchResults?.mistakes || []}
      />

      {lastMatchResults && (
        <VictoryModal
          isOpen={isVictoryOpen}
          player={lastMatchResults.player}
          opponent={lastMatchResults.opponent}
          earnedXP={lastMatchResults.earnedXP}
          mistakes={lastMatchResults.mistakes}
          summary={lastMatchResults.summary}
          rewards={lastMatchResults.rewards}
          onPlayAgain={handlePlayAgain}
          onGoHome={handleGoHomeFromVictory}
          onOpenMistakes={() => setIsMistakesOpen(true)}
        />
      )}
    </div>
    </CardThemeContext.Provider>
  );
}
