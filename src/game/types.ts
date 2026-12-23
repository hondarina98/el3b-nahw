/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type GrammarCategory = 
  | 'noun'             // اسم (مثلث صغير)
  | 'verb'             // فعل (دائرة صغيرة)
  | 'particle'         // حرف (مربع)
  | 'nominal_sentence' // جملة اسمية (مثلث كبير)
  | 'verbal_sentence'; // جملة فعلية (دائرة كبيرة)

export type ShapeType =
  | 'small_triangle'   // اسم - أحمر
  | 'big_triangle'     // جملة اسمية - أحمر
  | 'small_circle'     // فعل - أصفر
  | 'big_circle'       // جملة فعلية - أصفر
  | 'square'           // حرف - أزرق
  | 'king'             // الملك - جوكر (نقطتان)
  | 'wazir';           // الوزير - جوكر (نقطة واحدة)

export type AvatarAnimationState = 'idle' | 'success' | 'bounce';

export interface WordCard {
  id: string;
  category: GrammarCategory;
  text: string;
  subText?: string;
  explanation: string;
}

export interface ShapeCard {
  id: string;
  shape: ShapeType;
  label: string;
  color: string;
  bonusPoints?: number;
  usesLeft?: number; // For King card: 2 on deal, 1 after 1st use, 0 when discarded
}

export interface Player {
  id: string;
  name: string;
  avatar: string;
  customAvatarUrl?: string;
  isBot: boolean;
  hand: ShapeCard[];
  capturedWords: WordCard[];
  jokersPlayed: ShapeCard[];
  score: number;
  level: number;
  color: string;
}

export interface MatchMistake {
  word: WordCard;
  attemptedShape: ShapeCard;
  correctCategory: GrammarCategory;
  correctShapeName: string;
  explanation: string;
  timestamp: number;
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: string;
  target: number;
  currentProgress: number;
  unlocked: boolean;
  unlockedAt?: string;
  xpReward: number;
  badge: string;
}

export interface DailyChallenge {
  id: string;
  dateKey: string;
  title: string;
  description: string;
  targetCount: number;
  currentCount: number;
  categoryTarget?: GrammarCategory;
  specialCondition?: 'no_jokers' | 'blitz_win' | 'streak_matches';
  xpReward: number;
  frameReward?: string;
  completed: boolean;
}

export interface UserStats {
  gamesPlayed: number;
  gamesWon: number;
  gamesLost: number;
  totalMatches: number;
  totalScore: number;
  nounsMatched: number;
  verbsMatched: number;
  particlesMatched: number;
  sentencesMatched: number;
  kingsPlayed: number;
  currentStreak: number;
  maxStreak: number;
  accuracyRate: number;
}

export interface UserProfile {
  id: string;
  name?: string;
  username: string;
  email?: string;
  avatar: string;
  customAvatarUrl?: string;
  avatarFrame: string;
  title?: string;
  level: number;
  xp: number;
  xpForNextLevel: number;
  stats: UserStats;
  achievements: Achievement[];
  dailyChallenge: DailyChallenge;
  unlockedFrames: string[];
  unlockedTitles?: string[];
  lastDailyResetDateKey?: string;

  // Monetization & Energy System
  coins: number;
  energy: {
    current: number;
    max: number;
    lastRechargeTime: number;
  };
  unlockedSkins: string[]; // Card backs, themes, avatar frames
  selectedCardBack?: string;
  selectedFrame?: string;
  isPremium: boolean; // Teachers pass & VIP subscription
  isAdmin?: boolean; // Administrator access with full premium bypass

  // Season Pass
  seasonPassTier: number;
  seasonPassPremium: boolean;

  // Daily Login Streak
  loginStreak: number;
  lastLoginDate?: string;

  // Security OTP fields (managed on server/Firestore)
  resetPasswordOtp?: string;
  otpExpires?: number;
}

export interface GameMatchSummary {
  matchDurationSeconds: number;
  fastestMatchTime?: number;
  accuracyRate: number;
  correctCount: number;
  wrongCount: number;
  bestCombo: number;
  xpEarned: number;
  coinsEarned: number;
}

export type GameSettingsCardTheme = 'classic' | 'modern' | 'cosmic';

export type BotDifficulty = 'easy' | 'medium' | 'hard' | 'legendary';

export type DeckSizeOption = 'small' | 'medium' | 'large';

export interface SpecialFeaturesConfig {
  tickingBomb: boolean;
  fogOfWar: boolean;
  suddenDeathDuel: boolean;
}

export interface GameSettings {
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  batterySaver: boolean;
  colorBlindMode: boolean;
  darkMode: boolean;
  showHints: boolean;
  cardTheme: GameSettingsCardTheme;
  deckSize?: DeckSizeOption;
  botDifficulty?: BotDifficulty;
  specialFeatures?: SpecialFeaturesConfig;
}

export type GameMode = 'tutorial' | 'bot' | 'multiplayer' | 'blitz' | 'expert';

export interface GameHistoryEntry {
  id: string;
  date: string;
  mode: GameMode;
  playerScore: number;
  opponentScore: number;
  won: boolean;
  opponentName: string;
  mistakesCount: number;
}

