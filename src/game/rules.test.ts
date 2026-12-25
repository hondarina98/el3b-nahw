/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateMatch,
  calculatePlayerScore,
  calculateLevelAndXP,
  botSelectMove,
  generateShapeDeck,
  generateWordDeck,
  getTodayDailyChallenge,
  checkAndPerformDailyReset,
  canPlayerDrawFromShapeBank,
} from './rules';
import { ShapeCard, WordCard, UserProfile } from './types';

test('validateMatch correctly matches shapes to grammar categories', () => {
  const nounWord: WordCard = {
    id: 'w1',
    category: 'noun',
    text: 'الكِتَابُ',
    explanation: 'اسم',
  };

  const verbWord: WordCard = {
    id: 'w2',
    category: 'verb',
    text: 'يَرْكُضُ',
    explanation: 'فعل',
  };

  const particleWord: WordCard = {
    id: 'w3',
    category: 'particle',
    text: 'فِي',
    explanation: 'حرف',
  };

  const nominalWord: WordCard = {
    id: 'w4',
    category: 'nominal_sentence',
    text: 'العِلْمُ نُورٌ',
    explanation: 'جملة اسمية',
  };

  const verbalWord: WordCard = {
    id: 'w5',
    category: 'verbal_sentence',
    text: 'تَقْرَأُ مَرْيَمُ القُرْآنَ',
    explanation: 'جملة فعلية',
  };

  const smallTriangle: ShapeCard = { id: 's1', shape: 'small_triangle', label: 'اسم', color: '#f00' };
  const bigTriangle: ShapeCard = { id: 's2', shape: 'big_triangle', label: 'جملة اسمية', color: '#f00' };
  const smallCircle: ShapeCard = { id: 's3', shape: 'small_circle', label: 'فعل', color: '#ff0' };
  const bigCircle: ShapeCard = { id: 's4', shape: 'big_circle', label: 'جملة فعلية', color: '#ff0' };
  const square: ShapeCard = { id: 's5', shape: 'square', label: 'حرف', color: '#00f' };
  const king: ShapeCard = { id: 's6', shape: 'king', label: 'الملك', color: '#fa0', bonusPoints: 2 };
  const wazir: ShapeCard = { id: 's7', shape: 'wazir', label: 'الوزير', color: '#a0f', bonusPoints: 1 };

  // Small triangle matches noun only
  assert.equal(validateMatch(smallTriangle, nounWord), true);
  assert.equal(validateMatch(smallTriangle, verbWord), false);

  // Big triangle matches nominal sentence only
  assert.equal(validateMatch(bigTriangle, nominalWord), true);
  assert.equal(validateMatch(bigTriangle, verbalWord), false);

  // Small circle matches verb only
  assert.equal(validateMatch(smallCircle, verbWord), true);
  assert.equal(validateMatch(smallCircle, nounWord), false);

  // Big circle matches verbal sentence only
  assert.equal(validateMatch(bigCircle, verbalWord), true);
  assert.equal(validateMatch(bigCircle, nominalWord), false);

  // Square matches particle only
  assert.equal(validateMatch(square, particleWord), true);
  assert.equal(validateMatch(square, verbWord), false);

  // King & Wazir jokers match ALL cards
  assert.equal(validateMatch(king, nounWord), true);
  assert.equal(validateMatch(king, verbalWord), true);
  assert.equal(validateMatch(wazir, particleWord), true);
});

test('calculatePlayerScore accounts for word count and joker values', () => {
  const dummyWord: WordCard = { id: 'w1', category: 'noun', text: 'شجرة', explanation: '' };
  const king: ShapeCard = { id: 'k1', shape: 'king', label: 'الملك', color: '', bonusPoints: 2 };
  const wazir: ShapeCard = { id: 'wz1', shape: 'wazir', label: 'الوزير', color: '', bonusPoints: 1 };

  // 3 captured words + 1 king (2pts) + 1 wazir (1pt) = 6 points
  const score = calculatePlayerScore({
    capturedWords: [dummyWord, dummyWord, dummyWord],
    jokersPlayed: [king, wazir],
  });

  assert.equal(score, 6);
});

test('calculateLevelAndXP handles progressive thresholds', () => {
  // 0 XP -> level 1
  const lvl0 = calculateLevelAndXP(0);
  assert.equal(lvl0.level, 1);
  assert.equal(lvl0.currentLevelXP, 0);

  // 150 XP -> reaches level 2
  const lvl150 = calculateLevelAndXP(150);
  assert.equal(lvl150.level, 2);
  assert.equal(lvl150.currentLevelXP, 0);

  // 200 XP -> level 2 with 50 XP
  const lvl200 = calculateLevelAndXP(200);
  assert.equal(lvl200.level, 2);
  assert.equal(lvl200.currentLevelXP, 50);
});

test('generate decks returns valid arrays with proper lengths and size options', () => {
  const smallWordDeck = generateWordDeck('small');
  assert.equal(smallWordDeck.length, 20);

  const mediumWordDeck = generateWordDeck('medium');
  assert.equal(mediumWordDeck.length, 40);

  const largeWordDeck = generateWordDeck('large');
  assert.equal(largeWordDeck.length, 60);

  const shapeDeck = generateShapeDeck('large');
  assert.ok(shapeDeck.length >= 50, 'Shape deck has sufficient cards');

  // Verify exactly 1 King card and exactly 2 Wazir cards
  const kingCards = shapeDeck.filter((c) => c.shape === 'king');
  assert.equal(kingCards.length, 1, 'Shape bank has exactly 1 King card');
  assert.equal(kingCards[0].usesLeft, 1, 'Golden joker is single-use and then kept with word cards');
  assert.equal(kingCards[0].bonusPoints, 2, 'Golden joker counts as two words at end of match');

  const wazirCards = shapeDeck.filter((c) => c.shape === 'wazir');
  assert.equal(wazirCards.length, 2, 'Shape bank has exactly 2 Wazir (silver joker) cards');
  assert.equal(wazirCards[0].bonusPoints, 1, 'Wazir (silver joker) has 1 word value at end of match');
});

test('canPlayerDrawFromShapeBank: draw only when no card in hand matches (jokers count as matches)', () => {
  const board: WordCard[] = [
    { id: 'w1', category: 'noun', text: 'كتاب', explanation: '' },
    { id: 'w2', category: 'particle', text: 'في', explanation: '' },
  ];

  // Case 1: Player has a regular playable card (e.g., small_triangle matches noun)
  // Player CANNOT draw from bank (must play the card!)
  const handWithMatchingRegular: ShapeCard[] = [
    { id: 's1', shape: 'small_triangle', label: 'اسم', color: '#f00' },
    { id: 's2', shape: 'small_circle', label: 'فعل', color: '#ff0' },
  ];
  assert.equal(canPlayerDrawFromShapeBank(handWithMatchingRegular, board), false);

  // Case 2: Player has no regular match but holds a joker (matches any card) -> CANNOT draw.
  const handWithOnlyJokerMatching: ShapeCard[] = [
    { id: 's1', shape: 'small_circle', label: 'فعل', color: '#ff0' },
    { id: 'k1', shape: 'king', label: 'جوكر ذهبي', color: '#fa0', usesLeft: 1, bonusPoints: 2 },
  ];
  assert.equal(canPlayerDrawFromShapeBank(handWithOnlyJokerMatching, board), false);

  // Case 3: Player has NO playable card at all
  // Player CAN draw from bank
  const handWithNoMatch: ShapeCard[] = [
    { id: 's1', shape: 'small_circle', label: 'فعل', color: '#ff0' },
    { id: 's2', shape: 'big_circle', label: 'جملة فعلية', color: '#ff0' },
  ];
  assert.equal(canPlayerDrawFromShapeBank(handWithNoMatch, board), true);
});

test('WORD_BANK_MASTER contains mandatory custom sentences', () => {
  const smallDeck = generateWordDeck('large');
  const hasMohannad = smallDeck.some(w => w.text.includes('مُهَنَّدٌ لَاعِبٌ أُسْطُورِيٌّ'));
  const hasMoatasem = smallDeck.some(w => w.text.includes('مُعْتَصِمٌ يَلْعَبُ بِالكُرَةِ'));
  assert.ok(hasMohannad, 'Contains Mohannad sentence');
  assert.ok(hasMoatasem, 'Contains Moatasem sentence');
});

test('botSelectMove identifies valid matches across difficulties', () => {
  const hand: ShapeCard[] = [
    { id: 's1', shape: 'square', label: 'حرف', color: '#00f' },
  ];
  const board: WordCard[] = [
    { id: 'w1', category: 'noun', text: 'كتاب', explanation: '' },
    { id: 'w2', category: 'particle', text: 'في', explanation: '' },
  ];

  const moveLegendary = botSelectMove(hand, board, 'legendary');
  assert.ok(moveLegendary !== null);
  assert.equal(moveLegendary?.shapeCard.shape, 'square');
  assert.equal(moveLegendary?.wordCard.category, 'particle');
});

test('getTodayDailyChallenge returns valid challenge object', () => {
  const challenge = getTodayDailyChallenge();
  assert.ok(challenge.id.startsWith('daily_'));
  assert.ok(challenge.targetCount > 0);
  assert.equal(challenge.completed, false);
});

test('checkAndPerformDailyReset renews the daily challenge and preserves achievements', () => {
  const dummyProfile = {
    id: 'test_user',
    name: 'اختبار',
    username: 'tester',
    email: 'test@example.com',
    avatar: '🦁',
    level: 3,
    xp: 350,
    xpForNextLevel: 234,
    lastDailyResetDateKey: '2020-01-01',
    dailyChallenge: {
      id: 'daily_2020-01-01',
      dateKey: '2020-01-01',
      title: 'قديم',
      description: 'قديم',
      targetCount: 5,
      currentCount: 5,
      completed: true,
      xpReward: 100,
    },
    achievements: [
      { id: 'ach_1', title: 'إنجاز 1', currentProgress: 10, target: 10, unlocked: true },
    ],
  };

  const { profile: updated, didReset } = checkAndPerformDailyReset(dummyProfile as unknown as UserProfile);
  assert.equal(didReset, true);
  assert.equal(updated.dailyChallenge.completed, false);
  assert.equal(updated.dailyChallenge.currentCount, 0);
  // Achievements are long-term goals and must survive the daily reset.
  assert.equal(updated.achievements[0].currentProgress, 10);
  assert.equal(updated.achievements[0].unlocked, true);
  // A second call on the same day is a no-op.
  const second = checkAndPerformDailyReset(updated);
  assert.equal(second.didReset, false);
});

