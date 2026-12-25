/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Thin typed facade over the shared engine. Keeping all rule logic in
 * `shared/engine.mjs` guarantees the client, the server and the tests
 * can never drift apart.
 */

import {
  GrammarCategory,
  ShapeCard,
  WordCard,
  Player,
  UserProfile,
  Achievement,
  DailyChallenge,
  BotDifficulty,
  DeckSizeOption,
} from './types';
import { DAILY_CHALLENGES_POOL } from './data';

// @ts-ignore - shared ESM engine is typed structurally through this facade
import * as shared from '../../shared/engine.mjs';

export const KING_USES: number = shared.KING_USES;
export const KING_BONUS: number = shared.KING_BONUS;
export const WAZIR_BONUS: number = shared.WAZIR_BONUS;
export const ONLINE_UNLOCK_LEVEL: number = shared.ONLINE_UNLOCK_LEVEL;

/**
 * Shape ↔ grammar category matching:
 * - small_triangle  → noun (اسم)
 * - big_triangle    → nominal_sentence (جملة اسمية)
 * - small_circle    → verb (فعل)
 * - big_circle      → verbal_sentence (جملة فعلية)
 * - square          → particle (حرف)
 * - king / wazir    → wildcard for any word card
 *   (King / gold joker: 1 copy, 2 uses × +2 words; Wazir / silver joker: 2 copies × +1 word)
 */
export function validateMatch(shapeCard: ShapeCard, wordCard: WordCard): boolean {
  return shared.validateMatch(shapeCard, wordCard);
}

/**
 * 1 point per captured word + bonus points of played jokers
 * (King = 2 per use, Wazir = 1 per card).
 */
export function calculatePlayerScore(player: Pick<Player, 'capturedWords' | 'jokersPlayed'>): number {
  return shared.calculatePlayerScore(player);
}

export function shuffleArray<T>(array: T[]): T[] {
  return shared.shuffleArray(array) as T[];
}

export function generateWordDeck(
  sizeOrMultiplier: DeckSizeOption | number = 'large',
  options?: { focusCategory?: GrammarCategory | null; extraWords?: Array<Partial<WordCard>> }
): WordCard[] {
  return shared.generateWordDeck(sizeOrMultiplier as any, options || {}) as WordCard[];
}

export function generateShapeDeck(sizeOption: DeckSizeOption = 'large', options?: { noJokers?: boolean }): ShapeCard[] {
  return shared.generateShapeDeck(sizeOption, options || {}) as ShapeCard[];
}

export function canPlayerDrawFromShapeBank(hand: ShapeCard[], boardWords: (WordCard | null)[]): boolean {
  return shared.canPlayerDrawFromShapeBank(hand, boardWords);
}

export function calculateLevelAndXP(totalXP: number): {
  level: number;
  currentLevelXP: number;
  xpForNextLevel: number;
  progressPercent: number;
} {
  return shared.calculateLevelAndXP(totalXP);
}

export function streakReward(streak: number): { coins: number; xp: number } {
  return shared.streakReward(streak);
}

export function getBotReactionDelay(difficulty: BotDifficulty = 'medium'): number {
  return shared.getBotReactionDelay(difficulty);
}

export function botSelectMove(
  botHand: ShapeCard[],
  boardWords: WordCard[],
  difficulty: BotDifficulty = 'medium'
): { shapeCard: ShapeCard; wordCard: WordCard; isIntentionalMistake?: boolean } | null {
  return shared.botSelectMove(botHand, boardWords, difficulty);
}

/**
 * Pure bot move used by tests to verify each difficulty never produces an
 * illegal pair (apart from the explicitly flagged human-like "missed guess").
 */
export function validateBotDifficultyMove(
  botHand: ShapeCard[],
  boardWords: WordCard[],
  difficulty: BotDifficulty,
  iterations = 300
): { illegal: number; intentionalMistakes: number; moves: number; skips: number } {
  let illegal = 0;
  let intentionalMistakes = 0;
  let moves = 0;
  let skips = 0;
  for (let i = 0; i < iterations; i++) {
    const decision = botSelectMove(botHand, boardWords, difficulty);
    if (!decision) {
      skips++;
      continue;
    }
    moves++;
    if (decision.isIntentionalMistake) {
      intentionalMistakes++;
      if (validateMatch(decision.shapeCard, decision.wordCard)) illegal++;
      continue;
    }
    if (!botHand.some((c) => c.id === decision.shapeCard.id)) illegal++;
    if (!validateMatch(decision.shapeCard, decision.wordCard)) illegal++;
  }
  return { illegal, intentionalMistakes, moves, skips };
}

/**
 * Kept for backwards compatibility. Online matchmaking is now handled by the
 * server (`POST /api/online/queue`); this helper no longer feeds any UI.
 */
export function findMatchmakingOpponent(userLevel: number, mode: string = 'ranked') {
  const minLevel = Math.max(1, userLevel - 2);
  const maxLevel = userLevel + 2;
  const targetLevel = Math.floor(Math.random() * (maxLevel - minLevel + 1)) + minLevel;
  return { name: 'لاعب أونلاين', avatar: '🎓', level: targetLevel, winRate: 60, isBot: mode !== 'live_player' };
}

export function updateAchievements(
  profile: Pick<UserProfile, 'achievements'>,
  event: {
    type: 'game_win' | 'game_played' | 'match_category' | 'king_played' | 'joker_played' | 'streak_update';
    category?: GrammarCategory;
    /** Total jokers (golden king + silver wazir) used by the player in the match. */
    jokerCountInGame?: number;
    streak?: number;
  }
): { updatedAchievements: Achievement[]; newlyUnlocked: Achievement[]; awardedXP: number } {
  let awardedXP = 0;
  const newlyUnlocked: Achievement[] = [];

  const updatedAchievements = profile.achievements.map((ach) => {
    if (ach.unlocked) return ach;
    let progress = ach.currentProgress;

    if (ach.id === 'first_win' && event.type === 'game_win') progress += 1;
    else if (ach.id === 'win_10' && event.type === 'game_win') progress += 1;
    else if (ach.id === 'play_50' && (event.type === 'game_played' || event.type === 'game_win')) progress += 1;
    else if (ach.id === 'double_king' && event.type === 'joker_played' && (event.jokerCountInGame || 0) >= 2) progress = Math.max(progress, 2);
    else if (ach.id === 'noun_master' && event.type === 'match_category' && event.category === 'noun') progress += 1;
    else if (ach.id === 'verb_master' && event.type === 'match_category' && event.category === 'verb') progress += 1;
    else if (ach.id === 'streak_5' && event.type === 'streak_update' && (event.streak || 0) >= 5) progress = 5;
    else if (ach.id === 'joker_master' && event.type === 'joker_played') progress += 1;

    const isNowUnlocked = progress >= ach.target;
    if (isNowUnlocked) {
      awardedXP += ach.xpReward;
      const unlockedItem = {
        ...ach,
        currentProgress: ach.target,
        unlocked: true,
        unlockedAt: new Date().toLocaleDateString('ar-EG'),
      };
      newlyUnlocked.push(unlockedItem);
      return unlockedItem;
    }
    return { ...ach, currentProgress: Math.min(ach.target, progress) };
  });

  return { updatedAchievements, newlyUnlocked, awardedXP };
}

export function getLocalDateKey(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayDailyChallenge(): DailyChallenge {
  const dateKey = getLocalDateKey();
  const d = new Date();
  const daySeed = d.getFullYear() * 372 + (d.getMonth() + 1) * 31 + d.getDate();
  const dayIndex = Math.abs(daySeed) % DAILY_CHALLENGES_POOL.length;
  const template = DAILY_CHALLENGES_POOL[dayIndex];
  return {
    id: `daily_${dateKey}`,
    dateKey,
    title: template.title,
    description: template.description,
    targetCount: template.targetCount,
    currentCount: 0,
    categoryTarget: template.categoryTarget,
    xpReward: template.xpReward,
    frameReward: template.frameReward,
    completed: false,
  };
}

/**
 * Daily reset: renews today's daily challenge at midnight.
 * Achievements are persistent long-term goals and are intentionally NOT wiped.
 */
export function checkAndPerformDailyReset(profile: UserProfile): { profile: UserProfile; didReset: boolean } {
  const todayKey = getLocalDateKey();
  if (profile.lastDailyResetDateKey === todayKey && profile.dailyChallenge.dateKey === todayKey) {
    return { profile, didReset: false };
  }
  return {
    profile: {
      ...profile,
      lastDailyResetDateKey: todayKey,
      dailyChallenge: getTodayDailyChallenge(),
    },
    didReset: true,
  };
}
