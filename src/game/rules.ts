/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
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
import { WORD_BANK_MASTER, SHAPE_CARDS_DEFINITIONS, DAILY_CHALLENGES_POOL, INITIAL_ACHIEVEMENTS } from './data';

/**
 * Validates whether a played Shape Card matches a Word Card on the board.
 * - Small Triangle -> Noun (اسم)
 * - Big Triangle -> Nominal Sentence (جملة اسمية)
 * - Small Circle -> Verb (فعل)
 * - Big Circle -> Verbal Sentence (جملة فعلية)
 * - Square -> Particle / Preposition (حرف)
 * - King -> Wildcard / Joker (Matches ANY card, 2 bonus points)
 * - Wazir -> Wildcard / Joker (Matches ANY card, 1 bonus point)
 */
export function validateMatch(shapeCard: ShapeCard, wordCard: WordCard): boolean {
  if (shapeCard.shape === 'king' || shapeCard.shape === 'wazir') {
    return true;
  }

  switch (wordCard.category) {
    case 'noun':
      return shapeCard.shape === 'small_triangle';
    case 'nominal_sentence':
      return shapeCard.shape === 'big_triangle';
    case 'verb':
      return shapeCard.shape === 'small_circle';
    case 'verbal_sentence':
      return shapeCard.shape === 'big_circle';
    case 'particle':
      return shapeCard.shape === 'square';
    default:
      return false;
  }
}

/**
 * Calculates score for a player:
 * - 1 point per captured Word Card
 * - 2 points per King card played
 * - 1 point per Wazir card played
 */
export function calculatePlayerScore(player: Pick<Player, 'capturedWords' | 'jokersPlayed'>): number {
  const wordsScore = player.capturedWords.length;
  const jokersScore = player.jokersPlayed.reduce((sum, j) => sum + (j.bonusPoints !== undefined ? j.bonusPoints : 2), 0);
  return wordsScore + jokersScore;
}

/**
 * Shuffles an array deterministically or pseudo-randomly
 */
export function shuffleArray<T>(array: T[]): T[] {
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Generates a full shuffled deck of word cards with unique IDs based on target deck size.
 * - small: 20 cards
 * - medium: 40 cards
 * - large (default): 60 cards
 */
export function generateWordDeck(sizeOrMultiplier: DeckSizeOption | number = 'large'): WordCard[] {
  let targetCount = 60;
  if (typeof sizeOrMultiplier === 'number') {
    targetCount = sizeOrMultiplier * WORD_BANK_MASTER.length;
  } else if (sizeOrMultiplier === 'small') {
    targetCount = 20;
  } else if (sizeOrMultiplier === 'medium') {
    targetCount = 40;
  } else if (sizeOrMultiplier === 'large') {
    targetCount = 60;
  }

  let deck: WordCard[] = [];
  let counter = 1;
  const pool = [...WORD_BANK_MASTER];

  while (deck.length < targetCount) {
    const shuffledPool = shuffleArray(pool);
    for (const item of shuffledPool) {
      if (deck.length >= targetCount) break;
      deck.push({
        id: `word_${counter++}_${item.category}_${Math.random().toString(36).substring(2, 7)}`,
        ...item,
      });
    }
  }

  return shuffleArray(deck);
}

/**
 * Generates a full shape card deck:
 * In the physical game, the shape deck has balanced quantities of:
 * - Small Triangles (Noun)
 * - Big Triangles (Nominal sentence)
 * - Small Circles (Verb)
 * - Big Circles (Verbal sentence)
 * - Squares (Particle)
 * - Exactly 1 King card (can be played twice or preserved, 2 bonus points)
 * - Exactly 2 Wazir cards (2 bonus points each)
 */
export function generateShapeDeck(sizeOption: DeckSizeOption = 'large'): ShapeCard[] {
  const deck: ShapeCard[] = [];
  let counter = 1;

  const regularShapes = SHAPE_CARDS_DEFINITIONS.filter(s => s.shape !== 'king' && s.shape !== 'wazir');
  const kingDef = SHAPE_CARDS_DEFINITIONS.find(s => s.shape === 'king')!;
  const wazirDef = SHAPE_CARDS_DEFINITIONS.find(s => s.shape === 'wazir')!;

  // Number of copies of each base shape
  // large: 10 copies per shape (10*5 = 50 + 1 King + 2 Wazirs = 53 cards)
  const copiesPerShape = sizeOption === 'small' ? 4 : sizeOption === 'medium' ? 7 : 10;
  // RULE: Exactly 1 King card in the shape bank across the entire match!
  const kingCount = 1;
  // RULE: Exactly 2 Wazir cards in the shape bank with 2 bonus points each!
  const wazirCount = 2;

  for (let i = 0; i < copiesPerShape; i++) {
    for (const def of regularShapes) {
      deck.push({
        id: `shape_${counter++}_${def.shape}`,
        shape: def.shape,
        label: def.label,
        color: def.color,
      });
    }
  }

  for (let i = 0; i < kingCount; i++) {
    deck.push({
      id: `shape_${counter++}_king`,
      shape: 'king',
      label: kingDef.label,
      color: kingDef.color,
      bonusPoints: 2,
      usesLeft: 2, // King card can be used twice or kept
    });
  }

  for (let i = 0; i < wazirCount; i++) {
    deck.push({
      id: `shape_${counter++}_wazir`,
      shape: 'wazir',
      label: wazirDef.label,
      color: wazirDef.color,
      bonusPoints: 2,
    });
  }

  return shuffleArray(deck);
}

/**
 * Evaluates whether a player is permitted to draw a card from the Shape Bank:
 * - If the player holds any playable regular card (noun, verb, particle, nominal/verbal sentence):
 *   THEY CANNOT DRAW FROM THE BANK (they must play their card).
 * - Exception: If the player has no regular match on the board, but holds the King card:
 *   THEY CAN CHOOSE TO PRESERVE THE KING and DRAW FROM THE BANK!
 * - If the player has no playable card at all:
 *   THEY CAN DRAW FROM THE BANK.
 */
export function canPlayerDrawFromShapeBank(
  hand: ShapeCard[],
  boardWords: (WordCard | null)[]
): boolean {
  const activeWords = boardWords.filter((w): w is WordCard => w !== null);
  if (activeWords.length === 0) return true;

  // Check if hand contains any regular playable card other than the King
  const hasPlayableRegularCard = hand.some((shape) => {
    if (shape.shape === 'king') return false; // King can be preserved!
    return activeWords.some((word) => validateMatch(shape, word));
  });

  // If player has a regular card they can play, they cannot draw from the bank
  if (hasPlayableRegularCard) {
    return false;
  }

  // Otherwise (no regular match, even if they have King), they CAN draw!
  return true;
}

/**
 * Progressive XP & Level system
 * Base level 1 requires 100 XP, level 2 requires 200 XP, etc.
 */
export function calculateLevelAndXP(totalXP: number): {
  level: number;
  currentLevelXP: number;
  xpForNextLevel: number;
  progressPercent: number;
} {
  let level = 1;
  let remainingXP = Math.max(0, totalXP);
  let requiredXP = 150;

  while (remainingXP >= requiredXP) {
    remainingXP -= requiredXP;
    level++;
    requiredXP = Math.floor(requiredXP * 1.25);
  }

  const progressPercent = Math.min(100, Math.floor((remainingXP / requiredXP) * 100));

  return {
    level,
    currentLevelXP: remainingXP,
    xpForNextLevel: requiredXP,
    progressPercent,
  };
}

/**
 * Bot thinking delay calculation in ms based on difficulty
 */

export function getBotReactionDelay(difficulty: BotDifficulty = 'medium'): number {
  switch (difficulty) {
    case 'easy':
      return 2600 + Math.random() * 1500; // 2.6s - 4.1s (slow, pondering)
    case 'medium':
      return 1800 + Math.random() * 1000; // 1.8s - 2.8s (natural)
    case 'hard':
      return 1200 + Math.random() * 800;  // 1.2s - 2.0s (fast, competitive)
    case 'legendary':
      return 700 + Math.random() * 600;   // 0.7s - 1.3s (lightning fast)
  }
}

/**
 * Intelligent & Human-like Bot AI with 4 difficulty levels:
 * - Easy (سهل): 35% chance to hesitate or pass/miss, makes human-like grammar mistakes.
 * - Medium (متوسط): 18% chance to hesitate or pick sub-optimally.
 * - Hard (صعب): 5% chance of imperfection; saves Jokers strategically.
 * - Legendary (اسطوري): 0% errors; plays flawless optimal moves.
 */
export function botSelectMove(
  botHand: ShapeCard[],
  boardWords: WordCard[],
  difficulty: BotDifficulty = 'medium'
): { shapeCard: ShapeCard; wordCard: WordCard; isIntentionalMistake?: boolean } | null {
  if (botHand.length === 0 || boardWords.length === 0) return null;

  // Find all valid pairs
  const validPairs: { shapeCard: ShapeCard; wordCard: WordCard; isJoker: boolean }[] = [];

  for (const shape of botHand) {
    const isJoker = shape.shape === 'king' || shape.shape === 'wazir';
    for (const word of boardWords) {
      if (validateMatch(shape, word)) {
        validPairs.push({ shapeCard: shape, wordCard: word, isJoker });
      }
    }
  }

  const nonJokerMatches = validPairs.filter(p => !p.isJoker);

  if (difficulty === 'easy') {
    // 35% chance to "timeout" / fail to notice a match
    if (Math.random() < 0.35) {
      return null;
    }
    // 25% chance of attempting a wrong card if multiple shapes in hand
    if (Math.random() < 0.25 && botHand.length > 1) {
      // Pick a random shape and a word that do NOT match
      for (const shape of botHand) {
        if (shape.shape === 'king' || shape.shape === 'wazir') continue;
        for (const word of boardWords) {
          if (!validateMatch(shape, word)) {
            return { shapeCard: shape, wordCard: word, isIntentionalMistake: true };
          }
        }
      }
    }
    if (validPairs.length === 0) return null;
    return validPairs[Math.floor(Math.random() * validPairs.length)];
  }

  if (difficulty === 'medium') {
    // 15% chance to hesitate or let timer expire
    if (Math.random() < 0.15) {
      return null;
    }
    // 10% chance of mistake
    if (Math.random() < 0.10 && botHand.length > 1) {
      for (const shape of botHand) {
        if (shape.shape === 'king' || shape.shape === 'wazir') continue;
        for (const word of boardWords) {
          if (!validateMatch(shape, word)) {
            return { shapeCard: shape, wordCard: word, isIntentionalMistake: true };
          }
        }
      }
    }
    if (validPairs.length === 0) return null;
    // Prefer non-joker matches to preserve jokers
    if (nonJokerMatches.length > 0) {
      return nonJokerMatches[Math.floor(Math.random() * nonJokerMatches.length)];
    }
    return validPairs[0];
  }

  if (difficulty === 'hard') {
    // 4% chance of hesitation
    if (Math.random() < 0.04) {
      return null;
    }
    if (validPairs.length === 0) return null;
    // Always prefer standard match, save jokers
    if (nonJokerMatches.length > 0) {
      return nonJokerMatches[0];
    }
    return validPairs[0];
  }

  // Legendary (اسطوري): Flawless, rapid play
  if (validPairs.length === 0) return null;
  // If player has lots of points, play King for maximum score or best match
  if (nonJokerMatches.length > 0) {
    return nonJokerMatches[0];
  }
  return validPairs[0];
}


/**
 * Matchmaking algorithm helper for online simulator:
 * Pairs players within +/- 2 levels
 */
export function findMatchmakingOpponent(
  userLevel: number,
  mode: string = 'ranked'
): { name: string; avatar: string; level: number; winRate: number; isBot: boolean } {
  const minLevel = Math.max(1, userLevel - 2);
  const maxLevel = userLevel + 2;
  const targetLevel = Math.floor(Math.random() * (maxLevel - minLevel + 1)) + minLevel;

  const names = [
    'سيف الدين البغدادي',
    'فاطمة الزهراء',
    'أحمد النحوي',
    'مريم المعرية',
    'عمر بن الفارض',
    'ياسمين البلاغة',
    'زياد الفصيح',
    'نور البيان',
  ];
  const avatars = ['🦅', '🦁', '🦉', '🦋', '🎓', '🧑‍🏫'];

  const randomName = names[Math.floor(Math.random() * names.length)];
  const randomAvatar = avatars[Math.floor(Math.random() * avatars.length)];
  const winRate = Math.floor(50 + Math.random() * 35);

  return {
    name: randomName,
    avatar: randomAvatar,
    level: targetLevel,
    winRate,
    isBot: mode !== 'live_player',
  };
}

/**
 * Helper to update user achievements
 */
export function updateAchievements(
  profile: UserProfile,
  event: {
    type: 'game_win' | 'game_played' | 'match_category' | 'king_played' | 'joker_played' | 'streak_update';
    category?: GrammarCategory;
    kingCountInGame?: number;
    streak?: number;
  }
): { updatedAchievements: Achievement[]; newlyUnlocked: Achievement[]; awardedXP: number } {
  let awardedXP = 0;
  const newlyUnlocked: Achievement[] = [];

  const updatedAchievements = profile.achievements.map(ach => {
    if (ach.unlocked) return ach;

    let progress = ach.currentProgress;

    if (ach.id === 'first_win' && event.type === 'game_win') {
      progress += 1;
    } else if (ach.id === 'win_10' && event.type === 'game_win') {
      progress += 1;
    } else if (ach.id === 'play_50' && (event.type === 'game_played' || event.type === 'game_win')) {
      progress += 1;
    } else if (ach.id === 'double_king' && event.type === 'king_played' && (event.kingCountInGame || 0) >= 2) {
      progress = 2;
    } else if (ach.id === 'noun_master' && event.type === 'match_category' && event.category === 'noun') {
      progress += 1;
    } else if (ach.id === 'verb_master' && event.type === 'match_category' && event.category === 'verb') {
      progress += 1;
    } else if (ach.id === 'streak_5' && event.type === 'streak_update' && (event.streak || 0) >= 5) {
      progress = 5;
    } else if (ach.id === 'joker_master' && event.type === 'joker_played') {
      progress += 1;
    }

    const isNowUnlocked = progress >= ach.target;
    if (isNowUnlocked && !ach.unlocked) {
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

    return {
      ...ach,
      currentProgress: Math.min(ach.target, progress),
    };
  });

  return { updatedAchievements, newlyUnlocked, awardedXP };
}

/**
 * Returns today's local date key formatted as YYYY-MM-DD
 * Resets each midnight (12:00 AM) in local time
 */
export function getLocalDateKey(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Gets or initializes today's daily challenge based on local date key
 */
export function getTodayDailyChallenge(): DailyChallenge {
  const dateKey = getLocalDateKey();
  const d = new Date();
  const daySeed = (d.getFullYear() * 372 + (d.getMonth() + 1) * 31 + d.getDate());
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
 * Checks if midnight (12:00 AM) has passed since last reset,
 * and resets both achievements progress and the daily challenge!
 */
export function checkAndPerformDailyReset(profile: UserProfile): {
  profile: UserProfile;
  didReset: boolean;
} {
  const todayKey = getLocalDateKey();
  if (profile.lastDailyResetDateKey === todayKey && profile.dailyChallenge.dateKey === todayKey) {
    return { profile, didReset: false };
  }

  // Midnight reached! Reset all achievements progress and renew daily challenge
  const resetAchievements = profile.achievements.map((ach) => ({
    ...ach,
    currentProgress: 0,
    unlocked: false,
    unlockedAt: undefined,
  }));

  const newChallenge = getTodayDailyChallenge();

  const updatedProfile: UserProfile = {
    ...profile,
    lastDailyResetDateKey: todayKey,
    achievements: resetAchievements,
    dailyChallenge: newChallenge,
  };

  return { profile: updatedProfile, didReset: true };
}
