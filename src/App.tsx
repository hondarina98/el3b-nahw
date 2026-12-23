/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  UserProfile,
  GameSettings,
  GameMode,
  Player,
  MatchMistake,
  WordCard,
  ShapeCard,
  BotDifficulty,
  DeckSizeOption,
  SpecialFeaturesConfig,
  GameMatchSummary,
} from './game/types';
import {
  calculateLevelAndXP,
  updateAchievements,
  getTodayDailyChallenge,
  checkAndPerformDailyReset,
} from './game/rules';
import { GameBoard } from './components/GameBoard';
import { ProfileModal } from './components/ProfileModal';
import { DailyChallengeModal } from './components/DailyChallengeModal';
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
import { DailyStreakModal } from './components/DailyStreakModal';
import { soundManager } from './utils/sound';
import { triggerHaptic } from './utils/haptics';
import {
  getActiveAccount,
  saveAccount,
  createDefaultProfile,
  setActiveAccountId,
  recordDailyLogin,
  getUserSession,
  saveUserSession,
  clearUserSession,
  isUserAdmin,
} from './utils/auth';
import { saveUserProfileToFirestore } from './firebase/config';

const STORAGE_KEY_SETTINGS = 'al3ab_nahw_settings_v3';

export default function App() {
  // Game view state
  const [gameState, setGameState] = useState<'home' | 'playing' | 'game_over'>('home');
  const [gameMode, setGameMode] = useState<GameMode>('bot');
  const [turnTimerSetting, setTurnTimerSetting] = useState<number>(30);
  const [gameDeckSize, setGameDeckSize] = useState<DeckSizeOption>('large');
  const [gameBotDifficulty, setGameBotDifficulty] = useState<BotDifficulty>('medium');
  const [gameSpecialFeatures, setGameSpecialFeatures] = useState<SpecialFeaturesConfig>({
    tickingBomb: false,
    fogOfWar: false,
    suddenDeathDuel: false,
  });

  // Online Multiplayer State
  const [onlineRoomCode, setOnlineRoomCode] = useState<string | undefined>(undefined);
  const [onlineRole, setOnlineRole] = useState<'host' | 'guest' | undefined>(undefined);
  const [onlineInitialData, setOnlineInitialData] = useState<any>(undefined);

  const [currentOpponent, setCurrentOpponent] = useState<{
    name: string;
    avatar: string;
    customAvatarUrl?: string;
    level: number;
    isBot: boolean;
  }>({
    name: 'المعلم النحوي الذكي',
    avatar: '🦉',
    level: 5,
    isBot: true,
  });

  // Modals state
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isDailyChallengeOpen, setIsDailyChallengeOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isMatchmakingOpen, setIsMatchmakingOpen] = useState(false);
  const [isLeaderboardOpen, setIsLeaderboardOpen] = useState(false);
  const [isMistakesOpen, setIsMistakesOpen] = useState(false);
  const [isVictoryOpen, setIsVictoryOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isExplanationOpen, setIsExplanationOpen] = useState(false);
  const [isShopOpen, setIsShopOpen] = useState(false);
  const [isTeacherDashboardOpen, setIsTeacherDashboardOpen] = useState(false);
  const [isSeasonPassOpen, setIsSeasonPassOpen] = useState(false);
  const [isRewardedAdOpen, setIsRewardedAdOpen] = useState(false);
  const [rewardedAdType, setRewardedAdType] = useState<RewardType>('energy');

  // Celebratory Level Up & Daily Streak Modals
  const [isLevelUpOpen, setIsLevelUpOpen] = useState(false);
  const [newLevelReached, setNewLevelReached] = useState<number>(1);
  const [isDailyStreakOpen, setIsDailyStreakOpen] = useState(false);
  const [matchStartTime, setMatchStartTime] = useState<number>(Date.now());

  // Match outcome state
  const [lastMatchResults, setLastMatchResults] = useState<{
    player: Player;
    opponent: Player;
    earnedXP: number;
    mistakes: MatchMistake[];
    summary?: GameMatchSummary;
  } | null>(null);

  // Settings: strictly sound and haptics
  const [settings, setSettings] = useState<GameSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_SETTINGS);
      if (saved) return JSON.parse(saved);
    } catch {
      // Fallback
    }
    return {
      soundEnabled: true,
      hapticsEnabled: true,
      batterySaver: false,
      colorBlindMode: false,
      darkMode: true,
      showHints: false,
      cardTheme: 'classic',
    };
  });

  // User Profile
  const [profile, setProfile] = useState<UserProfile>(() => {
    const active = getActiveAccount();
    if (active) return active.profile;

    // Default profile
    return createDefaultProfile('usr_local_hero', 'فارس النحو', 'nahw_hero', '');
  });

  // Session Persistence & Mandatory Login enforcement on app load
  useEffect(() => {
    async function initSession() {
      const session = await getUserSession();
      const active = getActiveAccount();

      if (session && session.id) {
        // Active session exists: verify or restore profile
        if (active && active.id === session.id) {
          if (session.isAdmin || isUserAdmin(session.email, session.username)) {
            active.profile.isAdmin = true;
            active.profile.isPremium = true;
            active.profile.seasonPassPremium = true;
            active.profile.coins = Math.max(active.profile.coins || 0, 99999);
            active.profile.level = Math.max(active.profile.level || 1, 10);
            saveAccount(active);
          }
          setProfile(active.profile);
        } else {
          // Restore from session
          const restored = createDefaultProfile(session.id, session.name, session.username, session.email);
          if (session.isAdmin || isUserAdmin(session.email, session.username)) {
            restored.isAdmin = true;
            restored.isPremium = true;
            restored.seasonPassPremium = true;
            restored.coins = 99999;
            restored.level = 10;
          }
          setProfile(restored);
        }
      } else if (active && !active.id.startsWith('usr_local_hero') && active.email) {
        // Existing active account in local storage
        await saveUserSession({
          id: active.id,
          email: active.email,
          username: active.username,
          name: active.name,
          token: `tok_${active.id}_${Date.now()}`,
          isAdmin: active.profile.isAdmin,
        });
        setProfile(active.profile);
      } else {
        // No active session: enforce mandatory login modal!
        setIsAuthOpen(true);
      }
    }

    initSession();
  }, []);

  // Keep active account profile in sync
  useEffect(() => {
    const active = getActiveAccount();
    if (active) {
      active.profile = profile;
      saveAccount(active);
    }
  }, [profile]);

  // Keep sound manager haptic setting in sync
  useEffect(() => {
    soundManager.setSoundEnabled(settings.soundEnabled);
    soundManager.setHapticsEnabled(settings.hapticsEnabled);
  }, [settings]);

  // Daily reset check (at 12:00 AM midnight): renews achievements & daily challenge
  useEffect(() => {
    const runDailyResetCheck = () => {
      setProfile((prev) => {
        const { profile: updated, didReset } = checkAndPerformDailyReset(prev);
        if (didReset) {
          const active = getActiveAccount();
          if (active) {
            active.profile = updated;
            saveAccount(active);
          }
          return updated;
        }
        return prev;
      });
    };

    runDailyResetCheck();
    const interval = setInterval(runDailyResetCheck, 30000);
    return () => clearInterval(interval);
  }, []);

  const handleUpdateProfile = (newProfileData: Partial<UserProfile>) => {
    setProfile((prev) => {
      const next = { ...prev, ...newProfileData };
      const active = getActiveAccount();
      if (active) {
        active.profile = next;
        saveAccount(active);
      }
      return next;
    });
  };

  const handleUpdateSettings = (newSettings: Partial<GameSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...newSettings };
      localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(next));
      return next;
    });
  };

  // Reward granted from Rewarded Ad with instant application and MongoDB persistence
  const handleRewardGranted = async (type: RewardType) => {
    soundManager.playVictoryFanfare();
    triggerHaptic('success');
    if (type === 'double_xp') {
      if (lastMatchResults) {
        const bonus = lastMatchResults.earnedXP;
        const newTotalXP = profile.xp + bonus;
        const { level, xpForNextLevel } = calculateLevelAndXP(newTotalXP);
        handleUpdateProfile({
          xp: newTotalXP,
          level,
          xpForNextLevel,
        });
        setLastMatchResults((prev) => (prev ? { ...prev, earnedXP: prev.earnedXP * 2 } : null));
        if (level > profile.level) {
          setNewLevelReached(level);
          setIsLevelUpOpen(true);
        }
      }
    } else if (type === 'energy') {
      const current = profile.energy?.current ?? 5;
      handleUpdateProfile({
        energy: {
          ...(profile.energy || { max: 5, lastRechargeTime: Date.now() }),
          current: Math.min(5, current + 1),
        },
      });
    } else if (type === 'coins') {
      handleUpdateProfile({
        coins: (profile.coins || 0) + 100,
      });
    }

    // Persist reward fulfillment to MongoDB
    try {
      await fetch('/api/ads/reward', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: profile.id,
          rewardType: type,
        }),
      });
    } catch (e) {
      console.warn('Backend ad reward sync error:', e);
    }
  };

  // Claim Daily Login Streak with MongoDB record updates & duplicate prevention
  const handleClaimDailyStreak = async (day: number, coins: number, xp: number) => {
    const todayKey = new Date().toISOString().split('T')[0];
    if (profile.lastLoginDate === todayKey) {
      return;
    }

    const prevLevel = profile.level;
    const updated = recordDailyLogin(profile, coins, xp);
    setProfile(updated);
    if (updated.level > prevLevel) {
      setNewLevelReached(updated.level);
      setIsLevelUpOpen(true);
    }

    // Persist streak update and audit log into MongoDB backend
    try {
      await fetch('/api/game/claim-reward', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: updated.id,
          streakDays: updated.loginStreak,
          rewardCoins: coins,
          rewardXP: xp,
        }),
      });
    } catch (e) {
      console.warn('Backend daily streak sync error:', e);
    }
  };

  // Start game with options & Energy consumption check
  const handleStartGame = (
    mode: GameMode,
    opponent: { name: string; avatar: string; customAvatarUrl?: string; level: number; isBot: boolean },
    turnTimeSeconds: number = 30,
    options?: {
      deckSize?: DeckSizeOption;
      botDifficulty?: BotDifficulty;
      specialFeatures?: SpecialFeaturesConfig;
      onlineRoomCode?: string;
      onlineRole?: 'host' | 'guest';
      onlineInitialData?: any;
    }
  ) => {
    triggerHaptic('light');

    // Check energy for competitive/bot matches
    if (mode !== 'tutorial') {
      const currentEnergy = profile.energy?.current ?? 5;
      if (currentEnergy <= 0) {
        soundManager.playMatchError();
        triggerHaptic('error');
        setIsMatchmakingOpen(false);
        setRewardedAdType('energy');
        setIsRewardedAdOpen(true);
        return;
      }
      // Deduct 1 energy
      handleUpdateProfile({
        energy: {
          ...(profile.energy || { max: 5, lastRechargeTime: Date.now() }),
          current: Math.max(0, currentEnergy - 1),
        },
      });
    }

    setMatchStartTime(Date.now());
    setGameMode(mode);
    setCurrentOpponent(opponent);
    setTurnTimerSetting(turnTimeSeconds);
    if (options?.deckSize) setGameDeckSize(options.deckSize);
    if (options?.botDifficulty) setGameBotDifficulty(options.botDifficulty);
    if (options?.specialFeatures) setGameSpecialFeatures(options.specialFeatures);
    setOnlineRoomCode(options?.onlineRoomCode);
    setOnlineRole(options?.onlineRole);
    setOnlineInitialData(options?.onlineInitialData);
    setIsMatchmakingOpen(false);
    setGameState('playing');
  };

  // Real-time Card Match Callback (Updates Daily Challenge & Achievements LIVE)
  const handleCardMatchedLive = (wordCard: WordCard, shapeCard: ShapeCard) => {
    setProfile((prev) => {
      // 1. Daily challenge progress check
      let nextDailyCount = prev.dailyChallenge.currentCount;
      const targetCat = prev.dailyChallenge.categoryTarget;
      if (
        !targetCat ||
        wordCard.category === targetCat ||
        (targetCat === 'nominal_sentence' && (wordCard.category === 'nominal_sentence' || wordCard.category === 'verbal_sentence'))
      ) {
        nextDailyCount += 1;
      }

      // 2. Stats update
      const isKing = shapeCard.shape === 'king';
      const isNoun = wordCard.category === 'noun';
      const isVerb = wordCard.category === 'verb';

      const nextStats = {
        ...prev.stats,
        totalMatches: prev.stats.totalMatches + 1,
        nounsMatched: prev.stats.nounsMatched + (isNoun ? 1 : 0),
        verbsMatched: prev.stats.verbsMatched + (isVerb ? 1 : 0),
        kingsPlayed: prev.stats.kingsPlayed + (isKing ? 1 : 0),
      };

      // 3. Live achievement check
      const { updatedAchievements, awardedXP } = updateAchievements(
        { ...prev, stats: nextStats },
        {
          type: isKing ? 'king_played' : 'match_category',
          category: wordCard.category,
          kingCountInGame: isKing ? 1 : 0,
        }
      );

      // Award +15 XP for every correct match, plus achievement XP
      const matchRewardXP = 15;
      const newXP = prev.xp + matchRewardXP + awardedXP;
      const { level, xpForNextLevel } = calculateLevelAndXP(newXP);

      const nextProfile: UserProfile = {
        ...prev,
        xp: newXP,
        level,
        xpForNextLevel,
        stats: nextStats,
        achievements: updatedAchievements,
        dailyChallenge: {
          ...prev.dailyChallenge,
          currentCount: nextDailyCount,
        },
      };

      // Background Firestore sync
      if (!nextProfile.id.startsWith('usr_local_hero')) {
        saveUserProfileToFirestore(nextProfile.id, {
          username: nextProfile.username,
          name: nextProfile.name,
          level: nextProfile.level,
          xp: nextProfile.xp,
          avatar: nextProfile.avatar,
        });
      }

      return nextProfile;
    });
  };

  // Game End callback from GameBoard
  const handleGameEnd = (results: {
    player: Player;
    opponent: Player;
    earnedXP: number;
    mistakes: MatchMistake[];
  }) => {
    const isWin = results.player.score >= results.opponent.score;
    const newStreak = isWin ? profile.stats.currentStreak + 1 : 0;
    const maxStreak = Math.max(profile.stats.maxStreak, newStreak);

    const newTotalXP = profile.xp + results.earnedXP;
    const { level: newLevel, xpForNextLevel: newNextLevelXP } = calculateLevelAndXP(newTotalXP);

    const { updatedAchievements, awardedXP: bonusAchXP } = updateAchievements(profile, {
      type: isWin ? 'game_win' : 'game_played',
      streak: newStreak,
    });

    const finalXP = newTotalXP + bonusAchXP;
    const { level: finalLevel, xpForNextLevel: finalNextLevelXP } = calculateLevelAndXP(finalXP);

    // Compute Match Summary
    const duration = Math.max(15, Math.round((Date.now() - matchStartTime) / 1000));
    const totalCaptured = results.player.capturedWords.length;
    const totalErrors = results.mistakes.length;
    const accuracy = totalCaptured + totalErrors > 0
      ? Math.round((totalCaptured / (totalCaptured + totalErrors)) * 100)
      : 100;

    const summary: GameMatchSummary = {
      matchDurationSeconds: duration,
      fastestMatchTime: 42,
      accuracyRate: accuracy,
      correctCount: totalCaptured,
      wrongCount: totalErrors,
      bestCombo: Math.max(1, results.player.capturedWords.length),
      xpEarned: results.earnedXP,
      coinsEarned: results.player.score * 10,
    };

    setLastMatchResults({
      ...results,
      summary,
    });

    // Check celebratory Level Up trigger!
    if (finalLevel > profile.level) {
      setNewLevelReached(finalLevel);
      setIsLevelUpOpen(true);
    }

    setProfile((prev) => {
      const updatedProfile: UserProfile = {
        ...prev,
        level: finalLevel,
        xp: finalXP,
        xpForNextLevel: finalNextLevelXP,
        stats: {
          ...prev.stats,
          gamesPlayed: prev.stats.gamesPlayed + 1,
          gamesWon: prev.stats.gamesWon + (isWin ? 1 : 0),
          gamesLost: prev.stats.gamesLost + (isWin ? 0 : 1),
          totalScore: prev.stats.totalScore + results.player.score,
          currentStreak: newStreak,
          maxStreak,
        },
        achievements: updatedAchievements,
      };

      // Sync to localStorage
      const active = getActiveAccount();
      if (active) {
        active.profile = updatedProfile;
        saveAccount(active);
      }

      // Sync to Firestore
      if (!updatedProfile.id.startsWith('usr_local_hero')) {
        saveUserProfileToFirestore(updatedProfile.id, {
          username: updatedProfile.username,
          name: updatedProfile.name,
          level: updatedProfile.level,
          xp: updatedProfile.xp,
          avatar: updatedProfile.avatar,
          gamesPlayed: updatedProfile.stats.gamesPlayed,
          gamesWon: updatedProfile.stats.gamesWon,
        });
      }

      return updatedProfile;
    });

    setIsVictoryOpen(true);
    setGameState('game_over');
  };

  const handleClaimDailyReward = () => {
    if (profile.dailyChallenge.completed) return;

    triggerHaptic('success');
    const rewardXP = profile.dailyChallenge.xpReward;
    const newTotalXP = profile.xp + rewardXP;
    const { level, xpForNextLevel } = calculateLevelAndXP(newTotalXP);

    const frame = profile.dailyChallenge.frameReward;
    const nextFrames =
      frame && !profile.unlockedFrames.includes(frame)
        ? [...profile.unlockedFrames, frame]
        : profile.unlockedFrames;

    if (level > profile.level) {
      setNewLevelReached(level);
      setIsLevelUpOpen(true);
    }

    setProfile((prev) => ({
      ...prev,
      level,
      xp: newTotalXP,
      xpForNextLevel,
      unlockedFrames: nextFrames,
      dailyChallenge: {
        ...prev.dailyChallenge,
        completed: true,
      },
    }));
  };

  const isDailyComplete = profile.dailyChallenge.currentCount >= profile.dailyChallenge.targetCount;
  const profileLevelData = calculateLevelAndXP(profile.xp);
  const todayDateKey = new Date().toISOString().split('T')[0];
  const hasUnclaimedStreak = profile.lastLoginDate !== todayDateKey;

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden select-none font-sans bg-slate-950 text-white">
      {/* 1. PLAYING SCREEN */}
      {gameState === 'playing' && (
        <GameBoard
          mode={gameMode}
          userProfile={profile}
          settings={settings}
          opponentInfo={currentOpponent}
          turnDurationSeconds={turnTimerSetting}
          deckSize={gameDeckSize}
          botDifficulty={gameBotDifficulty}
          specialFeatures={gameSpecialFeatures}
          onlineRoomCode={onlineRoomCode}
          onlineRole={onlineRole}
          onlineInitialData={onlineInitialData}
          onGameEnd={handleGameEnd}
          onExitGame={() => {
            soundManager.playCardSelect();
            triggerHaptic('light');
            setGameState('home');
          }}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onCardMatchedLive={handleCardMatchedLive}
        />
      )}

      {/* 2. HOME / TITLE SCREEN (RESPONSIVE NO-SCROLL LUXURY UI) */}
      {gameState !== 'playing' && (
        <div className="relative w-full h-[100dvh] max-h-[100dvh] overflow-hidden flex flex-col justify-between animated-home-bg p-2 sm:p-4 select-none">
          {/* Ambient Lighting & Floating Glows */}
          <div className="absolute inset-0 pointer-events-none opacity-25 overflow-hidden">
            <div className="absolute -top-20 -left-20 w-96 h-96 rounded-full bg-cyan-500 blur-3xl animate-float-soft" />
            <div className="absolute top-1/2 -right-24 w-80 h-80 rounded-full bg-emerald-500 blur-3xl opacity-40 animate-pulse" />
            <div className="absolute -bottom-20 left-1/3 w-96 h-96 rounded-full bg-purple-600 blur-3xl animate-float-soft" />
          </div>

          {/* Top Bar: Profile Pill, Status Badges, System Controls */}
          <header className="relative z-10 w-full max-w-5xl mx-auto shrink-0 pt-0.5">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-1.5 sm:gap-2 w-full bg-slate-900/85 border border-slate-800 rounded-2xl sm:rounded-3xl p-1.5 sm:p-2.5 backdrop-blur-md shadow-2xl">
              {/* Top row on mobile: User Profile & System Controls */}
              <div className="flex items-center justify-between w-full sm:w-auto gap-1.5 shrink-0">
                {/* Left: User Profile Pill */}
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => {
                    soundManager.playCardSelect();
                    triggerHaptic('selection');
                    setIsProfileOpen(true);
                  }}
                  className="flex items-center gap-1.5 sm:gap-2 bg-slate-950/80 hover:bg-slate-800/80 border border-purple-500/40 rounded-xl sm:rounded-2xl px-2 py-1 sm:px-2.5 sm:py-1.5 shadow transition-all cursor-pointer shrink-0"
                >
                  <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-xl bg-purple-900/90 border border-purple-400 flex items-center justify-center text-base sm:text-xl overflow-hidden shadow shrink-0">
                    {profile.customAvatarUrl ? (
                      <img src={profile.customAvatarUrl} alt={profile.username} className="w-full h-full object-cover" />
                    ) : (
                      <span>{profile.avatar}</span>
                    )}
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] sm:text-xs font-black text-white block leading-tight truncate max-w-[85px] sm:max-w-none">
                      {profile.name || profile.username}
                    </span>
                    <span className="text-[9px] sm:text-[10px] text-amber-300 font-bold block leading-tight mt-0.5">
                      مستوى {profileLevelData.level} • {profileLevelData.currentLevelXP}/{profileLevelData.xpForNextLevel} XP
                    </span>
                    <div className="hidden sm:block w-20 sm:w-24 h-1 bg-slate-800 rounded-full overflow-hidden border border-purple-500/30 mt-0.5">
                      <div
                        className="h-full bg-gradient-to-r from-amber-400 to-yellow-300 rounded-full transition-all duration-300"
                        style={{
                          width: `${profileLevelData.progressPercent}%`,
                        }}
                      />
                    </div>
                  </div>
                </motion.button>

                {/* Right controls on mobile */}
                <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 sm:hidden">
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => {
                      soundManager.playCardSelect();
                      triggerHaptic('light');
                      setIsDailyChallengeOpen(true);
                    }}
                    className="relative px-2 py-1 rounded-lg bg-gradient-to-r from-amber-600 to-yellow-600 text-slate-950 font-black text-[11px] flex items-center gap-1 shadow border border-yellow-300 cursor-pointer"
                    title="التحدي اليومي"
                  >
                    <span>🎯</span>
                    {isDailyComplete && !profile.dailyChallenge.completed && (
                      <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-red-500 rounded-full animate-ping" />
                    )}
                  </motion.button>

                  <button
                    type="button"
                    onClick={() => {
                      soundManager.playCardSelect();
                      triggerHaptic('light');
                      setIsAuthOpen(true);
                    }}
                    className="w-7 h-7 rounded-lg bg-slate-950/80 hover:bg-slate-800 border border-slate-700 text-slate-200 flex items-center justify-center text-xs cursor-pointer shadow"
                    title="تسجيل الدخول / الحساب"
                  >
                    🔐
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      soundManager.playCardSelect();
                      triggerHaptic('light');
                      setIsSettingsOpen(true);
                    }}
                    className="w-7 h-7 rounded-lg bg-slate-950/80 hover:bg-slate-800 border border-slate-700 text-slate-200 flex items-center justify-center text-xs cursor-pointer shadow"
                    title="الإعدادات"
                  >
                    ⚙️
                  </button>
                </div>
              </div>

              {/* Middle on desktop / bottom row on mobile: Energy, Coins, Streak */}
              <div className="flex items-center justify-center gap-1.5 sm:gap-2.5 w-full sm:w-auto">
                {/* Energy Indicator */}
                <div
                  className="bg-slate-950/80 border border-cyan-500/40 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg sm:rounded-xl text-cyan-300 text-[11px] sm:text-xs font-black flex items-center gap-1 shadow"
                  title="طاقة المباريات المتبقية اليوم"
                >
                  <span className="text-xs sm:text-sm">⚡</span>
                  <span className="font-mono">{profile.energy?.current ?? 5}/5</span>
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.playCardSelect();
                      triggerHaptic('light');
                      setRewardedAdType('energy');
                      setIsRewardedAdOpen(true);
                    }}
                    className="w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-[9px] sm:text-[10px] flex items-center justify-center cursor-pointer shadow ml-0.5"
                    title="شحن الطاقة بمشاهدة إعلان فيديو"
                  >
                    +
                  </button>
                </div>

                {/* Coins Indicator (Clickable to Shop) */}
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => {
                    soundManager.playCardSelect();
                    triggerHaptic('selection');
                    setIsShopOpen(true);
                  }}
                  className="bg-slate-950/80 hover:bg-slate-800 border border-yellow-400/50 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg sm:rounded-xl text-amber-300 text-[11px] sm:text-xs font-mono font-black flex items-center gap-1 shadow cursor-pointer"
                  title="العملات الذهبية - افتح المتجر"
                >
                  <span>🪙</span>
                  <span>{(profile.coins || 0).toLocaleString('ar-EG')}</span>
                </motion.button>

                {/* Daily Login Streak with Animated Fire */}
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => {
                    soundManager.playCardSelect();
                    triggerHaptic('selection');
                    setIsDailyStreakOpen(true);
                  }}
                  className="relative bg-slate-950/80 hover:bg-slate-800 border border-orange-500/50 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg sm:rounded-xl text-orange-400 text-[11px] sm:text-xs font-black flex items-center gap-1 shadow cursor-pointer"
                  title="سلسلة تسجيل الدخول اليومية (Daily Streak)"
                >
                  <motion.span
                    animate={{ scale: [1, 1.25, 1], rotate: [0, -8, 8, 0] }}
                    transition={{ duration: 1.2, repeat: Infinity, ease: 'easeInOut' }}
                    className="text-xs sm:text-sm inline-block"
                  >
                    🔥
                  </motion.span>
                  <span className="font-mono text-white">{profile.loginStreak || 1}</span>
                  <span className="text-[9px]">{(profile.loginStreak || 1) === 1 ? 'يوم' : 'أيام'}</span>
                  {hasUnclaimedStreak && (
                    <span className="absolute -top-1 -right-1 w-2 sm:w-2.5 h-2 sm:h-2.5 bg-orange-500 rounded-full animate-ping" />
                  )}
                </motion.button>
              </div>

              {/* Right desktop-only controls */}
              <div className="hidden sm:flex items-center gap-1.5 shrink-0">
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => {
                    soundManager.playCardSelect();
                    triggerHaptic('light');
                    setIsDailyChallengeOpen(true);
                  }}
                  className="relative px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-600 to-yellow-600 text-slate-950 font-black text-xs flex items-center gap-1 shadow border border-yellow-300 cursor-pointer"
                  title="التحدي اليومي"
                >
                  <span>🎯</span>
                  <span>التحدي</span>
                  {isDailyComplete && !profile.dailyChallenge.completed && (
                    <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-red-500 rounded-full animate-ping" />
                  )}
                </motion.button>

                <button
                  type="button"
                  onClick={() => {
                    soundManager.playCardSelect();
                    triggerHaptic('light');
                    setIsAuthOpen(true);
                  }}
                  className="w-8 h-8 rounded-xl bg-slate-950/80 hover:bg-slate-800 border border-slate-700 text-slate-200 flex items-center justify-center text-xs cursor-pointer shadow"
                  title="تسجيل الدخول / الحساب"
                >
                  🔐
                </button>

                <button
                  type="button"
                  onClick={() => {
                    soundManager.playCardSelect();
                    triggerHaptic('light');
                    setIsSettingsOpen(true);
                  }}
                  className="w-8 h-8 rounded-xl bg-slate-950/80 hover:bg-slate-800 border border-slate-700 text-slate-200 flex items-center justify-center text-sm cursor-pointer shadow"
                  title="الإعدادات"
                >
                  ⚙️
                </button>
              </div>
            </div>
          </header>

          {/* Hero Centerpiece: Logo & Main Actions (Proportionally Scaled to Fit Zero-Scroll Viewport) */}
          <main className="relative z-10 flex-1 flex flex-col items-center justify-center text-center px-2 sm:px-4 max-w-xl mx-auto w-full my-auto space-y-2 sm:space-y-3.5 shrink-0 overflow-hidden">
            <motion.div
              initial={{ scale: 0.88, opacity: 0, y: -10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: 'easeOut' }}
              className="relative flex flex-col items-center"
            >
              <img
                src="/assets/aistudio/watermarked_img_4979133552464234693-Photoroom_a99be156.png"
                alt="شعار لعبة العب نحو"
                className="w-48 sm:w-60 md:w-72 max-h-[17vh] sm:max-h-40 object-contain drop-shadow-[0_10px_20px_rgba(0,0,0,0.65)] hover:scale-105 transition-transform duration-300"
              />
            </motion.div>

            {/* Primary Action Buttons */}
            <div className="w-full max-w-xs space-y-1.5 sm:space-y-2">
              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => {
                  soundManager.playCardDraw();
                  triggerHaptic('medium');
                  setIsMatchmakingOpen(true);
                }}
                className="w-full py-2.5 sm:py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 hover:from-emerald-400 hover:to-teal-500 text-slate-950 font-black text-base sm:text-lg shadow-xl shadow-emerald-500/30 border-2 border-emerald-300 flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                <span className="text-xl sm:text-2xl">🎮</span>
                <span>العب الآن</span>
              </motion.button>

              <button
                type="button"
                onClick={() => {
                  soundManager.playCardSelect();
                  triggerHaptic('light');
                  handleStartGame('tutorial', {
                    name: 'المعلم النحوي (طور التدريب)',
                    avatar: '🦉',
                    level: 1,
                    isBot: true,
                  }, 0);
                }}
                className="w-full py-1.5 sm:py-2 rounded-xl bg-purple-900/60 hover:bg-purple-800 text-purple-200 text-xs sm:text-sm font-black border border-purple-500/40 transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow"
              >
                <span>🌱</span>
                <span>تدريب القواعد النحوية</span>
              </button>
            </div>

            {/* Feature Cards Hub (Pure generic labels with Flexbox & flexWrap - strictly no scroll) */}
            <div className="flex flex-row flex-wrap items-stretch justify-center gap-1.5 sm:gap-2.5 w-full pt-0.5">
              {/* Shop / Store */}
              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => {
                  soundManager.playCardSelect();
                  triggerHaptic('selection');
                  setIsShopOpen(true);
                }}
                className="flex-1 min-w-[45%] max-w-[49%] sm:min-w-[120px] sm:max-w-none p-2 sm:p-2.5 rounded-xl sm:rounded-2xl bg-slate-900/90 hover:bg-slate-800 border border-amber-500/40 text-right shadow-lg flex flex-col justify-between cursor-pointer transition-all"
              >
                <div className="flex items-center justify-between">
                  <span className="text-lg sm:text-xl">🛍️</span>
                  <span className="text-[9px] bg-amber-500/20 text-amber-300 px-1.5 py-0.5 rounded-full font-bold">شراء فوري</span>
                </div>
                <div className="mt-1">
                  <span className="text-xs font-black text-white block">متجر اللعبة</span>
                  <span className="text-[10px] text-slate-400 block mt-0.5">عملات، طاقة، VIP</span>
                </div>
              </motion.button>

              {/* Season Pass */}
              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => {
                  soundManager.playCardSelect();
                  triggerHaptic('selection');
                  setIsSeasonPassOpen(true);
                }}
                className="flex-1 min-w-[45%] max-w-[49%] sm:min-w-[120px] sm:max-w-none p-2 sm:p-2.5 rounded-xl sm:rounded-2xl bg-slate-900/90 hover:bg-slate-800 border border-purple-500/40 text-right shadow-lg flex flex-col justify-between cursor-pointer transition-all"
              >
                <div className="flex items-center justify-between">
                  <span className="text-lg sm:text-xl">🏆</span>
                  <span className="text-[9px] bg-purple-500/20 text-purple-300 px-1.5 py-0.5 rounded-full font-bold font-mono">
                    المرحلة {profile.seasonPassTier || 1}
                  </span>
                </div>
                <div className="mt-1">
                  <span className="text-xs font-black text-white block">مسار الموسم</span>
                  <span className="text-[10px] text-slate-400 block mt-0.5">جوائز وبطاقة الموسم</span>
                </div>
              </motion.button>

              {/* Teacher Dashboard */}
              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => {
                  soundManager.playCardSelect();
                  triggerHaptic('selection');
                  setIsTeacherDashboardOpen(true);
                }}
                className="flex-1 min-w-[45%] max-w-[49%] sm:min-w-[120px] sm:max-w-none p-2 sm:p-2.5 rounded-xl sm:rounded-2xl bg-slate-900/90 hover:bg-slate-800 border border-indigo-500/40 text-right shadow-lg flex flex-col justify-between cursor-pointer transition-all"
              >
                <div className="flex items-center justify-between">
                  <span className="text-lg sm:text-xl">🧑‍🏫</span>
                  {profile.isPremium || profile.isAdmin ? (
                    <span className="text-[9px] bg-emerald-500/20 text-emerald-300 px-1.5 py-0.5 rounded-full font-bold">مفتوح</span>
                  ) : (
                    <span className="text-[9px] bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded-full font-bold">🔒 VIP</span>
                  )}
                </div>
                <div className="mt-1">
                  <span className="text-xs font-black text-white block">لوحة المعلم</span>
                  <span className="text-[10px] text-slate-400 block mt-0.5">الفصول وتقارير الطلاب</span>
                </div>
              </motion.button>

              {/* Daily Grammar Challenges */}
              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => {
                  soundManager.playCardSelect();
                  triggerHaptic('selection');
                  setIsDailyChallengeOpen(true);
                }}
                className="flex-1 min-w-[45%] max-w-[49%] sm:min-w-[120px] sm:max-w-none p-2 sm:p-2.5 rounded-xl sm:rounded-2xl bg-slate-900/90 hover:bg-slate-800 border border-amber-500/40 text-right shadow-lg flex flex-col justify-between cursor-pointer transition-all"
              >
                <div className="flex items-center justify-between">
                  <span className="text-lg sm:text-xl">🎯</span>
                  <span className="text-[9px] bg-amber-500/20 text-amber-300 px-1.5 py-0.5 rounded-full font-bold">مكافآت يومية</span>
                </div>
                <div className="mt-1">
                  <span className="text-xs font-black text-white block">التحديات النحوية</span>
                  <span className="text-[10px] text-slate-400 block mt-0.5">أسئلة وجوائز إضافية</span>
                </div>
              </motion.button>
            </div>
          </main>

          {/* Footer Bar: Physical Game, Rules Explanation, Leaderboard (Flex-wrapped and responsive) */}
          <footer className="relative z-10 w-full max-w-2xl mx-auto flex flex-row flex-wrap items-center justify-center gap-1.5 pt-1 pb-0.5 border-t border-purple-500/20 text-xs shrink-0">
            <button
              type="button"
              onClick={() => {
                soundManager.playCardSelect();
                triggerHaptic('light');
                setIsLeaderboardOpen(true);
              }}
              className="flex-1 min-w-[85px] sm:min-w-[120px] px-2 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-bold flex items-center justify-center gap-1 text-[11px] sm:text-xs shadow cursor-pointer transition-all"
            >
              <span>🏅</span>
              <span>لوحة الصدارة</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundManager.playCardSelect();
                triggerHaptic('light');
                setIsExplanationOpen(true);
              }}
              className="flex-1 min-w-[85px] sm:min-w-[120px] px-2 py-1.5 rounded-xl bg-purple-900/70 hover:bg-purple-800 border border-purple-500/40 text-purple-200 font-bold flex items-center justify-center gap-1 text-[11px] sm:text-xs shadow cursor-pointer transition-all"
            >
              <span>📖</span>
              <span>شرح القواعد</span>
            </button>

            <a
              href="https://lozaworld.com/product/%D9%84%D8%B9%D8%A8%D8%A9-%D8%A7%D9%84%D8%B9%D8%A8-%D9%86%D8%AD%D9%88-3/"
              target="_blank"
              rel="noreferrer"
              className="flex-1 min-w-[85px] sm:min-w-[120px] px-2 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 text-slate-950 font-black flex items-center justify-center gap-1 text-[11px] sm:text-xs shadow cursor-pointer transition-all"
            >
              <span>📦</span>
              <span>النسخة المادية</span>
            </a>
          </footer>
        </div>
      )}

      {/* ALL MODALS */}
      <ProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        profile={profile}
        onUpdateProfile={handleUpdateProfile}
        onOpenAuth={() => setIsAuthOpen(true)}
      />

      <DailyChallengeModal
        isOpen={isDailyChallengeOpen}
        onClose={() => setIsDailyChallengeOpen(false)}
        challenge={profile.dailyChallenge}
        onClaimReward={handleClaimDailyReward}
      />

      <DailyStreakModal
        isOpen={isDailyStreakOpen}
        onClose={() => setIsDailyStreakOpen(false)}
        streakDays={profile.loginStreak || 1}
        lastLoginDate={profile.lastLoginDate}
        onClaimDailyReward={handleClaimDailyStreak}
      />

      <LevelUpModal
        isOpen={isLevelUpOpen}
        newLevel={newLevelReached}
        onClose={() => setIsLevelUpOpen(false)}
      />

      <LeaderboardModal
        isOpen={isLeaderboardOpen}
        onClose={() => setIsLeaderboardOpen(false)}
        userProfile={profile}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
      />

      <MatchmakingModal
        isOpen={isMatchmakingOpen}
        onClose={() => setIsMatchmakingOpen(false)}
        userProfile={profile}
        onStartGame={handleStartGame}
      />

      <AuthModal
        isOpen={isAuthOpen}
        isMandatory={profile.id.startsWith('usr_local_hero') && !getActiveAccount()}
        onClose={() => {
          const active = getActiveAccount();
          if (active || !profile.id.startsWith('usr_local_hero')) {
            setIsAuthOpen(false);
          }
        }}
        onLoginSuccess={(newProfile) => {
          setProfile(newProfile);
          setIsAuthOpen(false);
        }}
        onLogout={async () => {
          await clearUserSession();
          setActiveAccountId(null);
          const guestProfile = createDefaultProfile('usr_local_hero', 'فارس النحو', 'nahw_hero', '');
          setProfile(guestProfile);
          setIsAuthOpen(true);
        }}
        currentProfile={profile}
      />

      <ExplanationModal
        isOpen={isExplanationOpen}
        onClose={() => setIsExplanationOpen(false)}
      />

      {lastMatchResults && (
        <LearnFromMistakesModal
          isOpen={isMistakesOpen}
          onClose={() => setIsMistakesOpen(false)}
          mistakes={lastMatchResults.mistakes}
        />
      )}

      <ShopModal
        isOpen={isShopOpen}
        onClose={() => setIsShopOpen(false)}
        userProfile={profile}
        onUpdateProfile={handleUpdateProfile}
      />

      <TeacherDashboardModal
        isOpen={isTeacherDashboardOpen}
        onClose={() => setIsTeacherDashboardOpen(false)}
        userProfile={profile}
        onOpenShop={() => setIsShopOpen(true)}
      />

      <SeasonPassModal
        isOpen={isSeasonPassOpen}
        onClose={() => setIsSeasonPassOpen(false)}
        userProfile={profile}
        onUpdateProfile={handleUpdateProfile}
        onOpenShop={() => setIsShopOpen(true)}
      />

      <RewardedAdModal
        isOpen={isRewardedAdOpen}
        onClose={() => setIsRewardedAdOpen(false)}
        rewardType={rewardedAdType}
        onRewardGranted={handleRewardGranted}
      />

      {lastMatchResults && (
        <VictoryModal
          isOpen={isVictoryOpen}
          player={lastMatchResults.player}
          opponent={lastMatchResults.opponent}
          earnedXP={lastMatchResults.earnedXP}
          mistakes={lastMatchResults.mistakes}
          summary={lastMatchResults.summary}
          onPlayAgain={() => {
            setIsVictoryOpen(false);
            setGameState('playing');
          }}
          onGoHome={() => {
            setIsVictoryOpen(false);
            setGameState('home');
          }}
          onOpenMistakes={() => {
            setIsVictoryOpen(false);
            setIsMistakesOpen(true);
          }}
          onWatchAdForDoubleXP={() => {
            setRewardedAdType('double_xp');
            setIsRewardedAdOpen(true);
          }}
        />
      )}
    </div>
  );
}
