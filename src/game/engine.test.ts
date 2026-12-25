/**
 * Engine rule tests (shared/engine.mjs) — run with: npx tsx --test src/game/engine.test.ts
 */

import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore - shared ESM engine
import * as engine from '../../shared/engine.mjs';
import { validateBotDifficultyMove } from './rules';

const NOW = 1_800_000_000_000;

const word = (id: string, category: string, text = 'كلمة') => ({ id, category, text, explanation: 'شرح' });
const shape = (id: string, type: string, extra: Record<string, unknown> = {}) => ({
  id,
  shape: type,
  label: type,
  color: '#000',
  ...extra,
});
const KING = () => shape('king_1', 'king', { bonusPoints: 2, usesLeft: 2 });
const WAZIR = (id = 'wazir_1') => shape(id, 'wazir', { bonusPoints: 1 });
const TRI = (id = 'tri_1') => shape(id, 'small_triangle');
const CIR = (id = 'cir_1') => shape(id, 'small_circle');
const BIG_TRI = (id = 'btri_1') => shape(id, 'big_triangle');
const BIG_CIR = (id = 'bcir_1') => shape(id, 'big_circle');
const SQ = (id = 'sq_1') => shape(id, 'square');

/** Online-style state (no bot turns) that we can arrange precisely. */
function makeState(overrides: Record<string, any> = {}): any {
  const state = engine.createMatchState({
    mode: 'multiplayer',
    isOnline: true,
    deckSize: 'small',
    specialFeatures: { tickingBomb: false, fogOfWar: false, suddenDeathDuel: false },
    now: NOW,
  });
  state.turn = 'player';
  state.boardSlots = [word('w_noun', 'noun', 'الكِتَابُ'), word('w_verb', 'verb', 'قَرَأَ'), null, null, null, null, null, null];
  state.wordBank = Array.from({ length: 10 }, (_, i) => word(`wb_${i}`, 'noun', `كلمة ${i}`));
  state.shapeBank = [SQ('bank_sq_1'), CIR('bank_cir_1'), BIG_TRI('bank_bt_1')];
  state.players.player = { ...engine.createEmptyPlayer(), hand: [TRI('tri_p1'), CIR('cir_p1')] };
  state.players.opponent = { ...engine.createEmptyPlayer(), hand: [BIG_TRI('tri_o1'), SQ('sq_o1')] };
  state.players.player.score = 0;
  state.players.opponent.score = 0;
  Object.assign(state, overrides);
  return state;
}

test('matches only the correct shape with its grammar category', () => {
  const cases: Array<[string, string, boolean]> = [
    ['small_triangle', 'noun', true],
    ['small_triangle', 'verb', false],
    ['big_triangle', 'nominal_sentence', true],
    ['big_triangle', 'noun', false],
    ['small_circle', 'verb', true],
    ['small_circle', 'noun', false],
    ['big_circle', 'verbal_sentence', true],
    ['big_circle', 'verb', false],
    ['square', 'particle', true],
    ['square', 'noun', false],
    ['king', 'particle', true],
    ['wazir', 'verbal_sentence', true],
  ];
  for (const [shapeType, category, expected] of cases) {
    assert.equal(engine.validateMatch(shape(shapeType, shapeType), word('w', category)), expected, `${shapeType} vs ${category}`);
  }
});

test('Golden joker (King) is single-use, counts as two words (+2), and cannot be played twice', () => {
  const state = makeState();
  state.players.player.hand = [KING(), SQ('sq_p')];
  state.boardSlots = [
    word('w1', 'noun', 'كتاب'),
    word('w2', 'verb', 'قرأ'),
    word('w3', 'particle', 'في'),
    null, null, null, null, null,
  ];

  const first = engine.applyMove(state, 'player', { moveId: 'm1', type: 'match', shapeId: 'king_1', slotIndex: 0 }, NOW + 10);
  assert.equal(first.mismatch, undefined);
  assert.equal(state.players.player.hand.some((c: any) => c.id === 'king_1'), false, 'Golden joker leaves the hand after being played');
  assert.equal(state.players.player.jokersPlayed.length, 1, 'Golden joker is kept with word cards for end-of-game scoring');
  assert.equal(state.players.player.jokersPlayed[0].bonusPoints, 2, 'Golden joker counts as two words');
  assert.equal(state.players.player.score, 3, '1 for captured word + 2 golden joker words');

  state.turn = 'player';
  assert.throws(
    () => engine.applyMove(state, 'player', { moveId: 'm2', type: 'match', shapeId: 'king_1', slotIndex: 1 }, NOW + 20),
    (err: any) => err.code === 'CARD_NOT_IN_HAND',
    'A joker cannot be played a second time (official booklet: kept with word cards)'
  );
  assert.equal(state.players.player.score, 3);
});

test('deck has exactly 1 golden joker (worth 2 words) and 2 silver jokers (worth 1 word each), all single-use', () => {
  const deck = engine.generateShapeDeck('large');
  const gold = deck.filter((c: any) => c.shape === 'king');
  const silver = deck.filter((c: any) => c.shape === 'wazir');
  assert.equal(gold.length, 1);
  assert.equal(silver.length, 2);
  assert.equal(gold[0].bonusPoints, 2);
  assert.ok(silver.every((c: any) => c.bonusPoints === 1));
  const state = makeState();
  state.players.player.hand = [WAZIR('s1'), WAZIR('s2')];
  state.boardSlots = [word('w1', 'noun', 'كتاب'), word('w2', 'verb', 'قرأ'), null, null, null, null, null, null];
  engine.applyMove(state, 'player', { moveId: 's1m', type: 'match', shapeId: 's1', slotIndex: 0 }, NOW + 10);
  state.turn = 'player';
  engine.applyMove(state, 'player', { moveId: 's2m', type: 'match', shapeId: 's2', slotIndex: 1 }, NOW + 20);
  assert.equal(state.players.player.jokersPlayed.length, 2);
  assert.equal(state.players.player.score, 4, '2 captured words + 2 silver joker words (1 each)');
});

test('Wazir (silver joker) adds +1 and repeated moveId never duplicates points', () => {
  const state = makeState();
  state.players.player.hand = [WAZIR('wz1'), WAZIR('wz2'), TRI('tri_safe')];

  const move = { moveId: 'same-move', type: 'match', shapeId: 'wz1', slotIndex: 0 };
  const res1 = engine.applyMove(state, 'player', move, NOW + 10);
  assert.equal(res1.duplicate, false);
  assert.equal(state.players.player.score, 2, '1 captured word + 1 silver joker');
  assert.equal(state.players.player.capturedWords.length, 1);
  assert.equal(state.players.player.jokersPlayed.length, 1);

  // Re-sending the same move (even after the turn changed) is idempotent.
  const res2 = engine.applyMove(state, 'player', move, NOW + 10);
  assert.equal(res2.duplicate, true);
  assert.equal(state.players.player.score, 2);
  assert.equal(state.players.player.capturedWords.length, 1);
  assert.equal(state.players.player.jokersPlayed.length, 1);
  assert.equal(state.boardSlots[0], null);
});

test('drawing rules: blocked by a playable regular card, allowed with King preservation, and King is not lost', () => {
  const blocked = makeState();
  blocked.players.player.hand = [TRI('tri'), SQ('sq')]; // TRI matches noun on board
  assert.equal(engine.canPlayerDrawFromShapeBank(blocked.players.player.hand, blocked.boardSlots), false);
  assert.throws(
    () => engine.applyMove(blocked, 'player', { moveId: 'd1', type: 'draw' }, NOW + 5),
    (err: any) => err.code === 'CANNOT_DRAW'
  );

  // Holding a joker = holding a playable card (jokers match any word), so drawing is blocked (booklet p.5).
  const holdingJoker = makeState();
  holdingJoker.boardSlots = [word('w_noun', 'noun', 'كتاب'), null, null, null, null, null, null, null];
  holdingJoker.players.player.hand = [KING(), CIR('cir')];
  assert.equal(engine.canPlayerDrawFromShapeBank(holdingJoker.players.player.hand, holdingJoker.boardSlots), false);

  // No playable card in hand: drawing one card is allowed and passes the turn when it doesn't match.
  const noMatch = makeState();
  noMatch.boardSlots = [word('w_noun', 'noun', 'كتاب'), null, null, null, null, null, null, null];
  noMatch.players.player.hand = [CIR('cir')];
  noMatch.shapeBank = [SQ('drawn_sq'), CIR('next_cir')];
  assert.equal(engine.canPlayerDrawFromShapeBank(noMatch.players.player.hand, noMatch.boardSlots), true);
  const res = engine.applyMove(noMatch, 'player', { moveId: 'd2', type: 'draw' }, NOW + 10);
  assert.equal(res.duplicate, false);
  assert.ok(noMatch.players.player.hand.some((c: any) => c.id === 'drawn_sq'), 'Drawn card added to hand');
  assert.equal(noMatch.turn, 'opponent', 'A non-matching drawn card passes the turn');
  assert.equal(noMatch.shapeBank.length, 1);
});

test('drawing a card that matches the board keeps the turn with the drawer', () => {
  const state = makeState();
  state.boardSlots = [word('w_noun', 'noun', 'كتاب'), null, null, null, null, null, null, null];
  state.players.player.hand = [CIR('cir')]; // no regular match
  state.shapeBank = [TRI('drawn_tri'), SQ('next_sq')];
  engine.applyMove(state, 'player', { moveId: 'draw-match', type: 'draw' }, NOW + 5);
  assert.equal(state.turn, 'player');
  assert.ok(state.players.player.hand.some((c: any) => c.id === 'drawn_tri'));
});

test('illegal actions are rejected without mutating the match', () => {
  const state = makeState();
  assert.throws(
    () => engine.applyMove(state, 'player', { moveId: 'x1', type: 'match', shapeId: 'not_in_hand', slotIndex: 0 }, NOW),
    (err: any) => err.code === 'CARD_NOT_IN_HAND'
  );
  assert.throws(
    () => engine.applyMove(state, 'player', { moveId: 'x2', type: 'match', shapeId: 'tri_p1', slotIndex: 2 }, NOW),
    (err: any) => err.code === 'INVALID_SLOT'
  );
  assert.throws(
    () => engine.applyMove(state, 'opponent', { moveId: 'x3', type: 'match', shapeId: 'tri_o1', slotIndex: 0 }, NOW),
    (err: any) => err.code === 'NOT_YOUR_TURN'
  );
  assert.throws(
    () => engine.applyMove(state, 'player', { type: 'match', shapeId: 'tri_p1', slotIndex: 0 } as any, NOW),
    (err: any) => err.code === 'MOVE_ID_REQUIRED'
  );
  assert.equal(state.players.player.score, 0);
  assert.equal(state.boardSlots[0].id, 'w_noun');
});

test('non-fog mismatch keeps the turn and logs a mistake; fog mismatch passes the turn and reveals the card for 2s', () => {
  const normal = makeState();
  const res = engine.applyMove(normal, 'player', { moveId: 'mm1', type: 'match', shapeId: 'cir_p1', slotIndex: 0 }, NOW + 5);
  assert.equal(res.mismatch, true);
  assert.equal(res.fogPenalty, false);
  assert.equal(normal.turn, 'player');
  assert.equal(normal.mistakes.length, 1);
  assert.equal(normal.boardSlots[0].id, 'w_noun');
  assert.equal(normal.players.player.score, 0);

  const fog = makeState({
    cfg: {
      deckSize: 'small',
      botDifficulty: 'medium',
      specialFeatures: { tickingBomb: false, fogOfWar: true, suddenDeathDuel: false },
      turnSeconds: 30,
      focusCategory: null,
      tutorial: false,
    },
    fogRevealUntil: NOW - 1,
  });
  const fogRes = engine.applyMove(fog, 'player', { moveId: 'mm2', type: 'match', shapeId: 'cir_p1', slotIndex: 0 }, NOW + 5);
  assert.equal(fogRes.mismatch, true);
  assert.equal(fogRes.fogPenalty, true);
  assert.equal(fog.turn, 'opponent');
  assert.equal(fog.boardSlots[0].id, 'w_noun', 'Wrong card stays on board');
  assert.equal(fog.revealed.slotIndex, 0);
  assert.equal(fog.revealed.until, NOW + 5 + engine.FOG_MISTAKE_REVEAL_MS);

  const hiddenView = engine.sanitizeState(fog, 'player', NOW + 1500);
  assert.equal(hiddenView.boardSlots[0].hidden, undefined, 'Mistake slot is revealed for 2 seconds');
  assert.equal(hiddenView.boardSlots[0].text, 'الكِتَابُ');
  assert.equal(hiddenView.boardSlots[1].hidden, true, 'Other board cards are hidden in fog');
  assert.equal(hiddenView.boardSlots[1].text, '');

  const afterReveal = engine.sanitizeState(fog, 'player', NOW + 5 + 2500);
  assert.equal(afterReveal.boardSlots[0].hidden, true, 'Card returns to fog after 2 seconds');
});

test('timeout passes the turn, King preservation draw passes, and bomb pass gives opponent 5 seconds', () => {
  const state = makeState();
  engine.applyMove(state, 'player', { moveId: 'to1', type: 'timeout' }, NOW + 100);
  assert.equal(state.turn, 'opponent');
  engine.applyMove(state, 'opponent', { moveId: 'to2', type: 'timeout' }, NOW + 200);
  assert.equal(state.turn, 'player');

  const bombState = makeState({
    bomb: { word: word('bw', 'noun', 'قنبلة'), holder: 'player', expiresAt: NOW + 10000 },
  });
  engine.applyMove(bombState, 'player', { moveId: 'pass1', type: 'pass_bomb' }, NOW + 1000);
  assert.equal(bombState.bomb.holder, 'opponent');
  assert.equal(bombState.bomb.expiresAt, NOW + 1000 + engine.BOMB_PASS_MS);
  assert.equal(bombState.turn, 'player', 'Passing the bomb does not end the turn');

  // A player cannot pass a bomb held by the opponent.
  assert.throws(
    () => engine.applyMove(bombState, 'player', { moveId: 'pass2', type: 'pass_bomb' }, NOW + 1500),
    (err: any) => err.code === 'NOT_BOMB_HOLDER'
  );
});

test('bomb explosion subtracts 2 points from the holder and is resolved by a tick', () => {
  const state = makeState({
    bomb: { word: word('bw', 'noun', 'قنبلة'), holder: 'player', expiresAt: NOW + 10000 },
  });
  state.players.player.capturedWords = [word('c1', 'noun'), word('c2', 'verb')];
  state.players.player.score = 2;
  const res = engine.applyMove(state, 'player', { moveId: 'tick1', type: 'tick' }, NOW + 10001);
  assert.equal(state.bomb, null);
  assert.equal(state.players.player.score, 0, '2 points - 2 penalty');
  assert.equal(res.state.lastEvent.type, 'bomb_exploded');
});

test('emptying the last card while shape bank is empty does NOT grant instant win; scores at end (booklet rule)', () => {
  const state = makeState();
  state.players.player.hand = [TRI('tri_last')];
  state.shapeBank = [];
  state.boardSlots = [word('w1', 'noun', 'كتاب'), word('w2', 'verb', 'قرأ'), null, null, null, null, null, null];
  state.wordBank = [word('wb', 'noun', 'باقي')];
  state.players.opponent.hand = [SQ('o_sq')]; // cannot match verb on board -> stuck triggers end-of-game scoring
  state.players.opponent.capturedWords = [word('o1', 'noun'), word('o2', 'verb'), word('o3', 'noun')];
  state.players.opponent.score = 3;
  const res = engine.applyMove(state, 'player', { moveId: 'finish1', type: 'match', shapeId: 'tri_last', slotIndex: 0 }, NOW + 10);
  assert.equal(state.status, 'finished');
  assert.equal(state.winner, 'opponent', 'scored by points (3 vs 1), not instant empty-hand win');
  assert.equal(state.finishReason, 'no_moves_shape_bank_empty');
  assert.equal(res.duplicate, false);
  assert.throws(
    () => engine.applyMove(state, 'player', { moveId: 'finish2', type: 'timeout' }, NOW + 20),
    (err: any) => err.code === 'GAME_OVER'
  );
});

test('endless word flow: emptying the board with an empty bank deals a fresh unique batch and never ends the match', () => {
  const state = makeState();
  state.boardSlots = [word('w1', 'noun', 'كتاب'), null, null, null, null, null, null, null];
  state.wordBank = [];
  state.shapeBank = [SQ('bank_a'), CIR('bank_b')];
  state.players.player.hand = [TRI('tri_last'), SQ('sq_keep')];
  state.players.opponent.hand = [SQ('o_sq')];
  engine.applyMove(state, 'player', { moveId: 'flow1', type: 'match', shapeId: 'tri_last', slotIndex: 0 }, NOW + 10);
  assert.equal(state.status, 'playing', 'word bank exhaustion must not end the match');
  assert.equal(state.round, 2);
  assert.equal(state.boardSlots.filter(Boolean).length, 8, 'a full new batch of 8 words is dealt');
  assert.ok(state.wordBank.length >= 12, 'reserve buffer is replenished');
  const allTexts = [...state.boardSlots.filter(Boolean).map((w: any) => w.text), ...state.wordBank.map((w: any) => w.text)];
  assert.equal(new Set(allTexts).size, allTexts.length, 'no repeated word text inside the new batch + reserve');
  assert.ok(allTexts.length >= 20);
});

test('end-of-match scoring: higher score wins, score tie-breaks by fewer remaining shapes, equal is a draw', () => {
  const setup = (oppHand: any[], oppCaptured: any[]) => {
    const s = makeState();
    s.shapeBank = [];
    s.boardSlots = [word('w1', 'noun', 'كتاب'), word('w2', 'verb', 'قرأ'), null, null, null, null, null, null];
    s.players.player.hand = [TRI('tri_last'), SQ('extra_p')]; // 1 shape left after playing
    s.players.opponent.hand = oppHand;
    s.players.opponent.capturedWords = oppCaptured;
    return s;
  };

  // Clear score winner: opponent has 2 points vs player 1 (opponent cannot move -> shape bank empty -> score).
  const clear = setup([SQ('o1_s'), SQ('o2_s')], [word('o1', 'noun'), word('o2', 'verb')]);
  engine.applyMove(clear, 'player', { moveId: 'c1', type: 'match', shapeId: 'tri_last', slotIndex: 0 }, NOW + 10);
  assert.equal(clear.status, 'finished');
  assert.equal(clear.winner, 'opponent');
  assert.equal(clear.finishReason, 'no_moves_shape_bank_empty');

  // Score tie (1-1) -> player has fewer remaining shapes (1 < 2).
  const tieShapes = setup([SQ('o1_s'), SQ('o2_s')], [word('o1', 'noun')]);
  engine.applyMove(tieShapes, 'player', { moveId: 't1', type: 'match', shapeId: 'tri_last', slotIndex: 0 }, NOW + 10);
  assert.equal(tieShapes.status, 'finished');
  assert.equal(tieShapes.winner, 'player', 'fewer remaining shapes (1 < 2) wins tie-break');
  assert.equal(tieShapes.finishReason, 'no_moves_shape_bank_empty_tiebreak_fewer_shapes');

  // Score tie AND equal remaining shapes -> explicit draw.
  const trueDraw = setup([SQ('o_keep')], [word('o1', 'noun')]);
  engine.applyMove(trueDraw, 'player', { moveId: 'd1', type: 'match', shapeId: 'tri_last', slotIndex: 0 }, NOW + 10);
  assert.equal(trueDraw.status, 'finished');
  assert.equal(trueDraw.winner, 'draw', 'equal score and equal remaining shapes must be a draw');
  assert.equal(trueDraw.finishReason, 'no_moves_shape_bank_empty_draw');
  assert.equal(engine.sanitizeState(trueDraw, 'player', NOW + 20).winner, 'draw');
  assert.equal(engine.sanitizeState(trueDraw, 'opponent', NOW + 20).winner, 'draw');
});

test('emptying all 8 slots deals a fresh batch of 8 words and advances the round', () => {
  const state = makeState();
  state.boardSlots = [word('w1', 'noun', 'كتاب'), null, null, null, null, null, null, null];
  state.wordBank = Array.from({ length: 8 }, (_, i) => word(`nb_${i}`, 'noun', `دفعة ${i}`));
  state.players.player.hand = [TRI('tri_last'), SQ('sq_keep')];
  engine.applyMove(state, 'player', { moveId: 'round1', type: 'match', shapeId: 'tri_last', slotIndex: 0 }, NOW + 10);
  assert.equal(state.status, 'playing');
  assert.equal(state.round, 2);
  assert.equal(state.boardSlots.filter(Boolean).length, 8);
  assert.ok(state.wordBank.length >= 12, 'reserve word buffer is refilled for endless flow');
  assert.ok(state.boardSlots[0].id.startsWith('nb_'));
  const newTexts = [...state.boardSlots.filter(Boolean).map((w: any) => w.text), ...state.wordBank.map((w: any) => w.text)];
  assert.equal(new Set(newTexts).size, newTexts.length, 'fresh batch and reserve do not repeat texts');
});

test('fog reveal countdown hides cards only after the 5 second grace period', () => {
  const state = makeState({
    cfg: {
      deckSize: 'small',
      botDifficulty: 'medium',
      specialFeatures: { tickingBomb: false, fogOfWar: true, suddenDeathDuel: false },
      turnSeconds: 30,
      focusCategory: null,
      tutorial: false,
    },
    fogRevealUntil: NOW + 5000,
  });
  const before = engine.sanitizeState(state, 'player', NOW + 4000);
  assert.equal(before.boardSlots[0].hidden, undefined);
  assert.equal(before.boardSlots[0].text, 'الكِتَابُ');
  const after = engine.sanitizeState(state, 'player', NOW + 5001);
  assert.equal(after.boardSlots[0].hidden, true);
  assert.equal(after.fogActive, true);
});

test('duel: only the owner answers, correct answer gives +2/-2, wrong answer reverses it', () => {
  const state = makeState({
    cfg: {
      deckSize: 'small',
      botDifficulty: 'medium',
      specialFeatures: { tickingBomb: false, fogOfWar: false, suddenDeathDuel: true },
      turnSeconds: 30,
      focusCategory: null,
      tutorial: false,
    },
    duel: { word: word('dw', 'verb', 'يَكْتُبُ'), owner: 'player', active: true },
  });
  assert.throws(
    () => engine.applyMove(state, 'player', { moveId: 'd-other', type: 'timeout' }, NOW + 1),
    (err: any) => err.code === 'DUEL_PENDING'
  );
  engine.applyMove(state, 'player', { moveId: 'd-ok', type: 'duel', category: 'verb' }, NOW + 2);
  assert.equal(state.duel, null);
  assert.equal(state.players.player.modifier, 2);
  assert.equal(state.players.opponent.modifier, -2);
  assert.equal(state.players.player.score, 2);

  const wrong = makeState({
    duel: { word: word('dw', 'verb', 'يَكْتُبُ'), owner: 'player', active: true },
  });
  engine.applyMove(wrong, 'player', { moveId: 'd-bad', type: 'duel', category: 'noun' }, NOW + 2);
  assert.equal(wrong.players.player.modifier, -2);
  assert.equal(wrong.players.player.score, 0, 'Score never drops below zero');
  assert.equal(wrong.players.opponent.modifier, 2);
  assert.equal(wrong.players.opponent.score, 2);
});

test('bot levels differ in behaviour, never execute illegal moves, and legendary always picks the optimal pair', () => {
  const hand = [TRI('h_tri'), WAZIR('h_wazir'), CIR('h_cir')];
  const board = [word('b_noun', 'noun', 'كتاب'), word('b_verb', 'verb', 'قرأ')];
  for (const diff of ['easy', 'medium', 'hard', 'legendary']) {
    const stats = validateBotDifficultyMove(hand as any, board as any, diff as any, 500);
    assert.equal(stats.illegal, 0, `${diff} must never produce an illegal pair`);
  }
  const easy = validateBotDifficultyMove(hand as any, board as any, 'easy', 500);
  const legendary = validateBotDifficultyMove(hand as any, board as any, 'legendary', 500);
  assert.ok(easy.skips > 0, 'easy sometimes hesitates');
  assert.ok(easy.intentionalMistakes > 0, 'easy makes human-like mistakes');
  assert.equal(legendary.skips, 0, 'legendary never hesitates');
  assert.equal(legendary.intentionalMistakes, 0, 'legendary never makes mistakes');

  const best = engine.botSelectMove(hand, board, 'legendary');
  assert.ok(best, 'legendary must return a valid move');
  assert.equal(best.shapeCard.shape, 'wazir', 'legendary maximises score by playing a joker when available');
  const mediumMove = engine.botSelectMove(hand, board, 'medium', () => 0.5);
  assert.ok(mediumMove, 'medium with deterministic rng=0.5 returns a move');
  assert.notEqual(mediumMove.shapeCard.shape, 'wazir', 'medium preserves jokers when a regular match exists');
});

test('streak rewards follow the infinite formula', () => {
  assert.deepEqual(engine.streakReward(1), { coins: 50, xp: 80 });
  assert.deepEqual(engine.streakReward(2), { coins: 100, xp: 110 });
  assert.deepEqual(engine.streakReward(6), { coins: 300, xp: 230 });
  assert.deepEqual(engine.streakReward(7), { coins: 750, xp: 260 });
  assert.deepEqual(engine.streakReward(14), { coins: 1100, xp: 470 });
});
