/**
 * العب نحو — Shared game engine (server + client + tests).
 * Pure JavaScript ESM so the Express server, the React client and node:test
 * all execute the exact same rules. No DOM / Node specific APIs here.
 */

import {
  WORD_BANK_MASTER,
  SHAPE_CARDS_DEFINITIONS,
  DAILY_CHALLENGES_POOL,
  INITIAL_ACHIEVEMENTS,
} from './content.mjs';

export const BOARD_SIZE = 8;
export const HAND_SIZE = 4;
export const KING_USES = 1;
export const KING_BONUS = 2;
export const WAZIR_BONUS = 1;
export const ONLINE_UNLOCK_LEVEL = 7;
export const ENERGY_MAX = 5;
export const ENERGY_REFILL_MS = 15 * 60 * 1000;
export const ONLINE_ROOM_TTL_MS = 5 * 60 * 1000;
export const BOMB_DURATION_MS = 10000;
export const BOMB_PASS_MS = 5000;
export const FOG_REVEAL_MS = 5000;
export const FOG_MISTAKE_REVEAL_MS = 2000;
export const DUEL_OWNER_MUST_ANSWER = true;

const BOT_DUEL_ACCURACY = { easy: 0.45, medium: 0.7, hard: 0.88, legendary: 1 };

export function otherSide(side) {
  return side === 'player' ? 'opponent' : 'player';
}

export function dateKeyInCairo(date = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Cairo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function previousDateKey(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - 1);
  return dt.toISOString().slice(0, 10);
}

/* ------------------------------------------------------------------ */
/* Core rules                                                          */
/* ------------------------------------------------------------------ */

export function validateMatch(shapeCard, wordCard) {
  if (!shapeCard || !wordCard) return false;
  if (shapeCard.shape === 'king' || shapeCard.shape === 'wazir') return true;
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

export function calculatePlayerScore(player) {
  const wordsScore = player.capturedWords ? player.capturedWords.length : 0;
  const jokersScore = (player.jokersPlayed || []).reduce(
    (sum, j) => sum + (j.bonusPoints !== undefined ? j.bonusPoints : 2),
    0
  );
  return wordsScore + jokersScore;
}

export function computeScore(player) {
  return Math.max(0, calculatePlayerScore(player) + (player.modifier || 0));
}

export function shuffleArray(array, rng = Math.random) {
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function calculateLevelAndXP(totalXP) {
  let level = 1;
  let remainingXP = Math.max(0, Number(totalXP) || 0);
  let requiredXP = 150;
  while (remainingXP >= requiredXP) {
    remainingXP -= requiredXP;
    level++;
    requiredXP = Math.floor(requiredXP * 1.25);
  }
  const progressPercent = Math.min(100, Math.floor((remainingXP / requiredXP) * 100));
  return { level, currentLevelXP: remainingXP, xpForNextLevel: requiredXP, progressPercent };
}

export function streakReward(streak) {
  const safeStreak = Math.max(1, Number(streak) || 1);
  return {
    coins: safeStreak * 50 + (safeStreak % 7 === 0 ? 400 : 0),
    xp: safeStreak * 30 + 50,
  };
}

export function getTodayDailyChallenge(date = new Date()) {
  const dateKey = dateKeyInCairo(date);
  const [y, m, d] = dateKey.split('-').map(Number);
  const daySeed = y * 372 + m * 31 + d;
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
    claimed: false,
  };
}

/* ------------------------------------------------------------------ */
/* Decks                                                               */
/* ------------------------------------------------------------------ */

export function normalizeWordKey(text) {
  return String(text || '')
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const PRIORITY_MARKERS = ['مهند لاعب اسطوري', 'معتصم يلعب بالكره'];

/**
 * Builds a de-duplicated pool of word cards. Custom classroom words and the two
 * mandatory custom sentences come first; when a focus category is selected its
 * words come before the remaining categories.
 */
export function buildWordPool(options = {}) {
  const extraWords = Array.isArray(options.extraWords) ? options.extraWords.filter((w) => w && w.text && w.category) : [];
  const seen = new Set();
  const pool = [];
  const add = (item, priority = false) => {
    const key = `${item.category}:${normalizeWordKey(item.text)}`;
    if (seen.has(key)) return;
    seen.add(key);
    pool.push({ ...item, _priority: priority });
  };
  for (const extra of extraWords) add(extra, true);
  for (const item of WORD_BANK_MASTER) {
    const key = normalizeWordKey(item.text);
    if (PRIORITY_MARKERS.some((m) => key.includes(m))) add(item, true);
  }
  const focus = options.focusCategory;
  if (focus) {
    for (const item of WORD_BANK_MASTER) if (item.category === focus) add(item, false);
  }
  for (const item of WORD_BANK_MASTER) add(item, false);
  return pool;
}

function makeWordCard(item, state) {
  state.wordCounter = (state.wordCounter || 0) + 1;
  return {
    category: item.category,
    text: item.text,
    ...(item.subText ? { subText: item.subText } : {}),
    explanation: item.explanation || '',
    id: `word_${state.wordCounter}_${item.category}_${Math.random().toString(36).slice(2, 7)}`,
  };
}

/**
 * Draws `count` word cards from the pool without repeating any text until the
 * whole pool has been consumed; only then does it start a new non-repeating cycle.
 * Priority items (classroom words + mandatory custom sentences) are drawn first
 * whenever they have not appeared yet in the match.
 */
export function drawUniqueWordBatch(state, count) {
  const pool = buildWordPool({ focusCategory: state.cfg?.focusCategory, extraWords: state.cfg?.extraWords || [] });
  if (!state.wordUsedKeys) state.wordUsedKeys = {};
  const result = [];
  let guard = 0;
  while (result.length < count && guard < count * 8 + 10) {
    guard++;
    let available = pool.filter((it) => !state.wordUsedKeys[`${it.category}:${normalizeWordKey(it.text)}`]);
    if (available.length === 0) {
      state.wordUsedKeys = {};
      state.wordCycles = (state.wordCycles || 0) + 1;
      available = [...pool];
    }
    // Focused training: ~75% of drawn words belong to the chosen category, with some mixed distractors.
    const focus = state.cfg?.focusCategory;
    let poolForDraw = available;
    if (focus && Math.random() < 0.75) {
      const focused = available.filter((it) => it.category === focus);
      if (focused.length > 0) poolForDraw = focused;
    }
    const priority = poolForDraw.filter((it) => it._priority);
    const source = priority.length > 0 ? priority : poolForDraw;
    const item = source[Math.floor(Math.random() * source.length)];
    state.wordUsedKeys[`${item.category}:${normalizeWordKey(item.text)}`] = true;
    result.push(makeWordCard(item, state));
  }
  return result;
}

/**
 * Generates a unique-first deck. If `targetCount` exceeds the whole pool, a new
 * cycle starts only after every card has appeared (no immediate repetition).
 */
export function generateWordDeck(sizeOrMultiplier = 'large', options = {}) {
  let targetCount = 60;
  if (typeof sizeOrMultiplier === 'number') {
    targetCount = Math.max(8, sizeOrMultiplier * WORD_BANK_MASTER.length);
  } else if (sizeOrMultiplier === 'small') targetCount = 20;
  else if (sizeOrMultiplier === 'medium') targetCount = 40;

  const pool = buildWordPool(options);
  const priority = pool.filter((it) => it._priority);
  const rest = pool.filter((it) => !it._priority);
  const deck = [];
  let cycle = 0;
  while (deck.length < targetCount) {
    const ordered = cycle === 0 ? [...priority, ...shuffleArray(rest)] : shuffleArray(pool);
    for (const item of ordered) {
      if (deck.length >= targetCount) break;
      deck.push({
        category: item.category,
        text: item.text,
        ...(item.subText ? { subText: item.subText } : {}),
        explanation: item.explanation || '',
        id: `word_${deck.length + 1}_${item.category}_c${cycle}_${Math.random().toString(36).slice(2, 7)}`,
      });
    }
    cycle++;
  }
  // Shuffle board order but keep every required priority card in the deck.
  return shuffleArray(deck);
}

export function generateShapeDeck(sizeOption = 'large', options = {}) {
  const deck = [];
  let counter = 1;
  const regularShapes = SHAPE_CARDS_DEFINITIONS.filter((s) => s.shape !== 'king' && s.shape !== 'wazir');
  const kingDef = SHAPE_CARDS_DEFINITIONS.find((s) => s.shape === 'king');
  const wazirDef = SHAPE_CARDS_DEFINITIONS.find((s) => s.shape === 'wazir');
  const copiesPerShape = sizeOption === 'small' ? 4 : sizeOption === 'medium' ? 7 : 10;

  for (let i = 0; i < copiesPerShape; i++) {
    for (const def of regularShapes) {
      deck.push({ id: `shape_${counter++}_${def.shape}`, shape: def.shape, label: def.label, color: def.color });
    }
  }
  if (!options.noJokers) {
    deck.push({ id: `shape_${counter++}_king`, shape: 'king', label: kingDef.label, color: kingDef.color, bonusPoints: KING_BONUS, usesLeft: KING_USES });
    for (let i = 0; i < 2; i++) {
      deck.push({ id: `shape_${counter++}_wazir`, shape: 'wazir', label: wazirDef.label, color: wazirDef.color, bonusPoints: WAZIR_BONUS });
    }
  }
  return shuffleArray(deck);
}

export function canPlayerDrawFromShapeBank(hand, boardWords) {
  const activeWords = (boardWords || []).filter(Boolean);
  if (activeWords.length === 0) return true;
  // Official booklet: a player may draw only when no card in hand matches any board card.
  // Jokers match any shape, so holding a joker means you have a playable card.
  return !(hand || []).some((shape) => activeWords.some((word) => validateMatch(shape, word)));
}

/* ------------------------------------------------------------------ */
/* Bot AI                                                              */
/* ------------------------------------------------------------------ */

export function getBotReactionDelay(difficulty = 'medium') {
  switch (difficulty) {
    case 'easy': return 2600 + Math.random() * 1500;
    case 'medium': return 1800 + Math.random() * 1000;
    case 'hard': return 1200 + Math.random() * 800;
    case 'legendary': return 700 + Math.random() * 600;
    default: return 1800;
  }
}

function pickRandom(list, rng = Math.random) {
  return list[Math.floor(rng() * list.length)];
}

function pickIntentionalMistake(botHand, boardWords, rng = Math.random) {
  const candidates = [];
  for (const shape of botHand) {
    if (shape.shape === 'king' || shape.shape === 'wazir') continue;
    for (const word of boardWords) {
      if (!validateMatch(shape, word)) candidates.push({ shapeCard: shape, wordCard: word });
    }
  }
  if (candidates.length === 0) return null;
  return { ...pickRandom(candidates, rng), isIntentionalMistake: true };
}

/**
 * Chooses a move for the bot according to its difficulty.
 * The "intentional mistake" branch does NOT execute an illegal move: it is a
 * failed attempt that simply ends the bot's turn.
 */
export function botSelectMove(botHand, boardWords, difficulty = 'medium', rng = Math.random) {
  if (!botHand || botHand.length === 0 || !boardWords || boardWords.length === 0) return null;

  const validPairs = [];
  for (const shape of botHand) {
    const isJoker = shape.shape === 'king' || shape.shape === 'wazir';
    for (const word of boardWords) {
      if (validateMatch(shape, word)) validPairs.push({ shapeCard: shape, wordCard: word, isJoker });
    }
  }
  const nonJokerMatches = validPairs.filter((p) => !p.isJoker);

  if (difficulty === 'easy') {
    if (rng() < 0.35) return null; // hesitation / missed move
    if (rng() < 0.2) {
      const mistake = pickIntentionalMistake(botHand, boardWords, rng);
      if (mistake) return mistake;
    }
    if (validPairs.length === 0) return null;
    return pickRandom(validPairs, rng);
  }

  if (difficulty === 'medium') {
    if (rng() < 0.12) return null;
    if (rng() < 0.08) {
      const mistake = pickIntentionalMistake(botHand, boardWords, rng);
      if (mistake) return mistake;
    }
    if (validPairs.length === 0) return null;
    if (nonJokerMatches.length > 0) {
      // Prefer the category the bot has the fewest duplicate shapes for.
      const scored = nonJokerMatches.map((p) => ({
        p,
        score: -botHand.filter((s) => s.shape === p.shapeCard.shape).length,
      }));
      scored.sort((a, b) => b.score - a.score);
      return pickRandom(scored.filter((s) => s.score === scored[0].score), rng).p;
    }
    return pickRandom(validPairs, rng);
  }

  if (difficulty === 'hard') {
    if (rng() < 0.03) return null;
    if (validPairs.length === 0) return null;
    const scored = validPairs.map((p) => {
      // King counts as two words (+2), silver Wazir as one extra word (+1).
      const immediate = p.shapeCard.shape === 'king' ? 3 : p.isJoker ? 2 : 1;
      const duplicates = botHand.filter((s) => s.shape === p.shapeCard.shape).length;
      return { p, score: immediate * 10 - duplicates };
    });
    scored.sort((a, b) => b.score - a.score);
    return scored[0].p;
  }

  // Legendary: deterministic, score-maximising, no illegal moves and no cheating.
  if (validPairs.length === 0) return null;
  const scored = validPairs.map((p) => {
    const immediate = p.shapeCard.shape === 'king' ? 3 : p.isJoker ? 2 : 1;
    const duplicates = botHand.filter((s) => s.shape === p.shapeCard.shape).length;
    const kingValue = p.shapeCard.shape === 'king' && (p.shapeCard.usesLeft ?? KING_USES) > 1 ? 0.2 : 0;
    return { p, score: immediate * 100 - duplicates + kingValue };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored[0].p;
}

/* ------------------------------------------------------------------ */
/* Match state                                                         */
/* ------------------------------------------------------------------ */

export function createEmptyPlayer() {
  return { hand: [], capturedWords: [], jokersPlayed: [], modifier: 0, score: 0 };
}

export function activeFeaturesList(specialFeatures = {}) {
  const list = [];
  if (specialFeatures.tickingBomb) list.push('bomb');
  if (specialFeatures.fogOfWar) list.push('fog');
  if (specialFeatures.suddenDeathDuel) list.push('duel');
  return list;
}

export function featureForRound(specialFeatures, round) {
  const list = activeFeaturesList(specialFeatures);
  if (list.length === 0) return null;
  return list[(Math.max(1, round) - 1) % list.length];
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

export function createMatchState(options = {}) {
  const now = options.now || Date.now();
  const mode = options.mode || 'bot';
  const deckSize = options.deckSize || 'large';
  const specialFeatures = {
    tickingBomb: !!options.specialFeatures?.tickingBomb,
    fogOfWar: !!options.specialFeatures?.fogOfWar,
    suddenDeathDuel: !!options.specialFeatures?.suddenDeathDuel,
  };
  const noJokers = mode === 'expert' || !!options.noJokers;
  const tutorial = mode === 'tutorial';
  const botDifficulty = tutorial ? 'easy' : options.botDifficulty || 'medium';

  let rawShapeDeck = generateShapeDeck(deckSize, { noJokers });
  if (rawShapeDeck.length < BOARD_SIZE) rawShapeDeck = generateShapeDeck('large', { noJokers });

  // Endless word flow: start with 8 board cards + a 12-card reserve drawn uniquely.
  const seed = {
    cfg: { focusCategory: options.focusCategory || null, extraWords: options.extraWords || [] },
    wordUsedKeys: {},
    wordCounter: 0,
    wordCycles: 0,
  };
  const rawWordDeck = shuffleArray(drawUniqueWordBatch(seed, BOARD_SIZE + 12));
  const boardSlots = rawWordDeck.slice(0, BOARD_SIZE);
  const wordBank = rawWordDeck.slice(BOARD_SIZE);
  const playerHand = rawShapeDeck.slice(0, HAND_SIZE);
  const opponentHand = rawShapeDeck.slice(HAND_SIZE, HAND_SIZE * 2);
  const shapeBank = rawShapeDeck.slice(HAND_SIZE * 2);

  const state = {
    id: options.id || `match_${now}_${Math.random().toString(36).slice(2, 8)}`,
    mode,
    roomCode: options.roomCode || null,
    isOnline: mode === 'multiplayer' || !!options.isOnline,
    cfg: {
      deckSize,
      botDifficulty,
      specialFeatures,
      turnSeconds: Math.max(0, Number(options.turnSeconds ?? 30)),
      focusCategory: options.focusCategory || null,
      extraWords: options.extraWords || [],
      tutorial,
    },
    wordUsedKeys: seed.wordUsedKeys,
    wordCounter: seed.wordCounter,
    wordCycles: seed.wordCycles,
    status: 'playing',
    winner: null,
    finishReason: null,
    boardSlots,
    wordBank,
    shapeBank,
    players: {
      player: { ...createEmptyPlayer(), hand: playerHand },
      opponent: { ...createEmptyPlayer(), hand: opponentHand },
    },
    turn: 'player',
    round: 1,
    roundMatchCount: 0,
    fogRevealUntil: 0,
    revealed: null,
    bomb: null,
    duel: null,
    duelTriggeredForRound: false,
    lastMove: null,
    lastMoves: { player: null, opponent: null },
    mistakes: [],
    processedMoves: {},
    moveSeq: 0,
    createdAt: now,
    updatedAt: now,
    roundStartedAt: now,
    finalized: false,
    finalResult: null,
  };

  const feature = featureForRound(specialFeatures, 1);
  if (feature === 'fog') state.fogRevealUntil = now + FOG_REVEAL_MS;
  return state;
}

export function currentFeature(state) {
  return featureForRound(state.cfg.specialFeatures, state.round);
}

export function isFogActive(state, now = Date.now()) {
  return currentFeature(state) === 'fog' && state.fogRevealUntil > 0 && now >= state.fogRevealUntil;
}

export function resolveTimers(state, now = Date.now()) {
  if (state.status !== 'playing') return { exploded: false };
  let exploded = false;
  if (state.bomb && now >= state.bomb.expiresAt) {
    const victim = state.bomb.holder;
    const p = state.players[victim];
    p.modifier = (p.modifier || 0) - 2;
    p.score = computeScore(p);
    state.bomb = null;
    exploded = true;
    state.lastEvent = { type: 'bomb_exploded', side: victim, at: now };
    state.updatedAt = now;
  }
  if (state.revealed && now >= state.revealed.until) state.revealed = null;
  return { exploded };
}

function finishMatch(state, winner, reason, now = Date.now()) {
  if (state.status === 'finished') return;
  state.status = 'finished';
  state.winner = winner;
  state.finishReason = reason;
  state.updatedAt = now;
  // Reset temporary effects when the match ends.
  state.bomb = null;
  state.duel = null;
  state.revealed = null;

  const p = state.players.player;
  const o = state.players.opponent;
  const isDraw = winner === 'draw';
  const won = winner === 'player';
  const earnedXP = (won ? 200 : isDraw ? 120 : 80) + p.score * 15 + p.capturedWords.length * 15;
  const coinsEarned = p.score * 10;
  state.finalResult = {
    winner,
    won,
    isDraw,
    reason,
    playerScore: p.score,
    opponentScore: o.score,
    playerRemainingShapes: (p.hand || []).length,
    opponentRemainingShapes: (o.hand || []).length,
    earnedXP,
    coinsEarned,
    correctCount: p.capturedWords.length,
    wrongCount: state.mistakes.length,
  };
}

function finishByScore(state, reason, now) {
  const pScore = computeScore(state.players.player);
  const oScore = computeScore(state.players.opponent);
  if (pScore > oScore) {
    finishMatch(state, 'player', reason, now);
    return;
  }
  if (oScore > pScore) {
    finishMatch(state, 'opponent', reason, now);
    return;
  }
  // Official booklet tie-breaker: fewer remaining shape cards wins.
  const pShapes = (state.players.player.hand || []).length;
  const oShapes = (state.players.opponent.hand || []).length;
  if (pShapes < oShapes) {
    finishMatch(state, 'player', `${reason}_tiebreak_fewer_shapes`, now);
    return;
  }
  if (oShapes < pShapes) {
    finishMatch(state, 'opponent', `${reason}_tiebreak_fewer_shapes`, now);
    return;
  }
  // Still tied on both score and remaining shape cards: unresolved draw.
  finishMatch(state, 'draw', `${reason}_draw`, now);
}

function refreshScores(state) {
  for (const side of ['player', 'opponent']) {
    state.players[side].score = computeScore(state.players[side]);
  }
}

function checkStuck(state, now) {
  if (state.status !== 'playing') return;
  if (state.shapeBank.length > 0) return;
  const actor = state.turn;
  const hand = state.players[actor].hand;
  const activeWords = state.boardSlots.filter(Boolean);
  if (activeWords.length === 0) return; // handled by checkRoundComplete
  if (hand.length === 0) {
    finishByScore(state, 'no_moves_shape_bank_empty', now);
    return;
  }
  const hasMove = hand.some((shape) => activeWords.some((word) => validateMatch(shape, word)));
  if (!hasMove) finishByScore(state, 'no_moves_shape_bank_empty', now);
}

function checkRoundComplete(state, now) {
  if (state.boardSlots.some((w) => w !== null)) return;
  // Endless, non-repeating word flow: always deal a fresh batch of 8 unique words
  // and keep a reserve buffer topped up. The word bank never ends the match.
  let batch = state.wordBank.slice(0, BOARD_SIZE);
  state.wordBank = state.wordBank.slice(batch.length);
  if (batch.length < BOARD_SIZE) {
    batch = [...batch, ...drawUniqueWordBatch(state, BOARD_SIZE - batch.length)];
  }
  if (state.wordBank.length < 12) {
    state.wordBank = [...state.wordBank, ...drawUniqueWordBatch(state, 12 - state.wordBank.length)];
  }
  state.boardSlots = [...batch, ...Array(BOARD_SIZE - batch.length).fill(null)];
  state.round += 1;
  state.roundMatchCount = 0;
  state.roundStartedAt = now;
  state.bomb = null;
  state.duel = null;
  state.duelTriggeredForRound = false;
  state.revealed = null;
  state.fogRevealUntil = currentFeature(state) === 'fog' ? now + FOG_REVEAL_MS : 0;
  state.lastEvent = { type: 'new_round', round: state.round, at: now };
}

function removeOrKeepShape(state, actor, shapeCard) {
  const p = state.players[actor];
  const isKing = shapeCard.shape === 'king';
  const isWazir = shapeCard.shape === 'wazir';
  const isJoker = isKing || isWazir;

  // Official booklet: any joker (golden King / silver Wazir) matches any shape once,
  // is then removed from hand and kept with the captured word cards to be scored at the end.
  p.hand = p.hand.filter((c) => c.id !== shapeCard.id);
  if (isJoker) {
    const bonus = isKing ? KING_BONUS : isWazir ? WAZIR_BONUS : 0;
    p.jokersPlayed = [...p.jokersPlayed, { ...shapeCard, usesLeft: undefined, bonusPoints: bonus }];
  }
  return { isKing, isWazir, isJoker };
}

function maybeRefillHand(state, actor) {
  const p = state.players[actor];
  if (p.hand.length > 0) return false;
  if (state.shapeBank.length === 0) return false; // official booklet scores at end of match, no instant win
  const dealCount = Math.min(HAND_SIZE, state.shapeBank.length);
  p.hand = state.shapeBank.slice(0, dealCount);
  state.shapeBank = state.shapeBank.slice(dealCount);
  state.lastEvent = { type: 'hand_refilled', side: actor, count: dealCount };
  return false;
}

function performMatch(state, actor, shapeCard, wordCard, slotIndex, now) {
  const p = state.players[actor];
  const feature = currentFeature(state);
  const { isKing, isWazir, isJoker } = removeOrKeepShape(state, actor, shapeCard);

  p.capturedWords.push(wordCard);
  state.boardSlots[slotIndex] = null;
  state.roundMatchCount += 1;
  const nextRoundMatches = state.roundMatchCount;

  refreshScores(state);
  state.lastMove = {
    by: actor,
    shapeLabel: shapeCard.label,
    shape: shapeCard.shape,
    matchedWordText: wordCard.text,
    category: wordCard.category,
    isJoker,
    bonusPoints: isKing ? KING_BONUS : isWazir ? (shapeCard.bonusPoints ?? WAZIR_BONUS) : 0,
    slotIndex,
    timestamp: now,
  };
  state.lastMoves = state.lastMoves || { player: null, opponent: null };
  state.lastMoves[actor] = state.lastMove;

  // Feature triggers
  if (feature === 'bomb' && nextRoundMatches % 3 === 0 && !state.bomb) {
    const holder = otherSide(actor);
    state.bomb = { word: wordCard, holder, expiresAt: now + BOMB_DURATION_MS };
    state.lastEvent = { type: 'bomb_spawned', holder, at: now };
  }
  if (feature === 'duel' && !state.duelTriggeredForRound && nextRoundMatches >= 2) {
    state.duelTriggeredForRound = true;
    const owner = otherSide(actor);
    state.duel = { word: wordCard, owner, active: true };
    state.lastEvent = { type: 'duel_started', owner, at: now };
    // Bot resolves its own duel immediately according to difficulty.
    if (!state.isOnline && owner === 'opponent') {
      const accuracy = BOT_DUEL_ACCURACY[state.cfg.botDifficulty] ?? 0.7;
      const botCorrect = Math.random() < accuracy;
      const playerModifierDelta = botCorrect ? -2 : 2;
      state.players.player.modifier = (state.players.player.modifier || 0) + playerModifierDelta;
      state.players.opponent.modifier = (state.players.opponent.modifier || 0) - playerModifierDelta;
      state.duel = null;
      state.lastEvent = { type: 'duel_resolved', owner: 'opponent', correct: botCorrect, at: now };
      refreshScores(state);
    }
  }

  // End-of-turn bookkeeping (official booklet scores at end of match, not instant win on empty hand).
  maybeRefillHand(state, actor);

  // Board exhausted: either new batch/round or game over.
  if (state.boardSlots.every((s) => s === null)) {
    checkRoundComplete(state, now);
    if (state.status !== 'playing') return;
  }

  // Turn passes to the other player.
  state.turn = otherSide(actor);
  state.updatedAt = now;
  refreshScores(state);
  checkStuck(state, now);
}

function applyDuelAnswer(state, actor, category, now) {
  if (!state.duel || !state.duel.active) throw new MoveError('NO_ACTIVE_DUEL', 'لا توجد مبارزة خاطفة نشطة.');
  if (state.duel.owner !== actor) throw new MoveError('NOT_DUEL_OWNER', 'هذه المبارزة موجهة للاعب آخر.');
  const correct = state.duel.word.category === category;
  const delta = correct ? 2 : -2;
  state.players[actor].modifier = (state.players[actor].modifier || 0) + delta;
  state.players[otherSide(actor)].modifier = (state.players[otherSide(actor)].modifier || 0) - delta;
  state.duel = null;
  state.duelTriggeredForRound = true;
  state.lastEvent = { type: 'duel_resolved', owner: actor, correct, at: now };
  refreshScores(state);
  state.updatedAt = now;
}

export class MoveError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = 'MoveError';
    this.code = code;
    this.status = status;
  }
}

function snapshotMistake(state, shapeCard, wordCard, now) {
  const labelMap = {
    noun: 'اسم (مثلث أحمر صغير)',
    nominal_sentence: 'جملة اسمية (مثلث أحمر كبير)',
    verb: 'فعل (دائرة صفراء صغيرة)',
    verbal_sentence: 'جملة فعلية (دائرة صفراء كبيرة)',
    particle: 'حرف (مربع أزرق)',
  };
  state.mistakes.push({
    word: { id: wordCard.id, category: wordCard.category, text: wordCard.text, subText: wordCard.subText, explanation: wordCard.explanation },
    attemptedShape: { id: shapeCard.id, shape: shapeCard.shape, label: shapeCard.label, color: shapeCard.color },
    correctCategory: wordCard.category,
    correctShapeName: labelMap[wordCard.category] || 'شكل صحيح',
    explanation: wordCard.explanation,
    timestamp: now,
  });
}

/**
 * Applies a player/online move. Returns { state, duplicate }.
 * Throws MoveError for invalid/illegal moves without mutating the state.
 */
export function applyMove(originalState, actor, move, now = Date.now()) {
  const state = originalState;
  if (!move || typeof move !== 'object') throw new MoveError('BAD_MOVE', 'طلب حركة غير صالح.');
  const moveId = typeof move.moveId === 'string' ? move.moveId.trim() : '';
  if (!moveId) throw new MoveError('MOVE_ID_REQUIRED', 'معرّف الحركة الفريد مطلوب.');
  if (state.processedMoves[moveId]) return { state, duplicate: true };

  state.lastEvent = null;
  resolveTimers(state, now);

  if (state.status !== 'playing' && move.type !== 'tick') {
    throw new MoveError('GAME_OVER', 'انتهت المباراة بالفعل.');
  }

  if (move.type === 'tick') {
    state.processedMoves[moveId] = true;
    state.updatedAt = now;
    return { state, duplicate: false };
  }

  if (state.duel && state.duel.active) {
    if (move.type !== 'duel') throw new MoveError('DUEL_PENDING', 'يجب حسم المبارزة الخاطفة أولاً.');
    if (actor !== state.duel.owner) throw new MoveError('NOT_DUEL_OWNER', 'هذه المبارزة موجهة للاعب آخر.');
    applyDuelAnswer(state, actor, move.category, now);
    state.processedMoves[moveId] = true;
    state.moveSeq += 1;
    // The duel owner may have been waiting on the opponent's turn (bot); allow bot to continue.
    runBotTurns(state, now);
    return { state, duplicate: false };
  }

  if (move.type === 'pass_bomb') {
    if (!state.bomb) throw new MoveError('NO_BOMB', 'لا توجد قنبلة نشطة.');
    if (state.bomb.holder !== actor) throw new MoveError('NOT_BOMB_HOLDER', 'القنبلة ليست في يدك.');
    state.bomb = { ...state.bomb, holder: otherSide(actor), expiresAt: now + BOMB_PASS_MS };
    state.lastEvent = { type: 'bomb_passed', from: actor, to: otherSide(actor), at: now };
    state.processedMoves[moveId] = true;
    state.moveSeq += 1;
    state.updatedAt = now;
    return { state, duplicate: false };
  }

  if (actor !== state.turn) throw new MoveError('NOT_YOUR_TURN', 'ليس دورك الآن.');

  if (move.type === 'timeout') {
    state.turn = otherSide(actor);
    state.lastEvent = { type: 'timeout', side: actor, at: now };
    state.processedMoves[moveId] = true;
    state.moveSeq += 1;
    state.updatedAt = now;
    checkStuck(state, now);
    runBotTurns(state, now);
    return { state, duplicate: false };
  }

  if (move.type === 'draw') {
    const p = state.players[actor];
    const activeWords = state.boardSlots.filter(Boolean);
    if (!canPlayerDrawFromShapeBank(p.hand, activeWords)) {
      throw new MoveError('CANNOT_DRAW', 'لديك بطاقة مطابقة على الأرض؛ يجب أن تلعب بها أولاً.');
    }
    if (state.shapeBank.length === 0) {
      checkStuck(state, now);
      throw new MoveError('BANK_EMPTY', 'بنك الأشكال فارغ.');
    }
    const [drawn, ...rest] = state.shapeBank;
    state.shapeBank = rest;
    state.lastEvent = { type: 'drawn', side: actor, card: drawn, at: now };

    const matchWord = state.boardSlots.find((w) => w && validateMatch(drawn, w));
    if (matchWord) {
      // Existing rule: if the drawn card matches, it is added to hand and can be played now.
      p.hand.push(drawn);
      state.lastMove = { by: actor, drawOnly: true, shapeLabel: drawn.label, shape: drawn.shape, matchedWordText: null, timestamp: now };
      state.lastMoves = state.lastMoves || { player: null, opponent: null };
      state.lastMoves[actor] = state.lastMove;
      state.processedMoves[moveId] = true;
      state.moveSeq += 1;
      state.updatedAt = now;
      return { state, duplicate: false };
    }
    p.hand.push(drawn);
    state.turn = otherSide(actor);
    state.lastMove = { by: actor, drawOnly: true, shapeLabel: drawn.label, shape: drawn.shape, matchedWordText: null, timestamp: now };
    state.lastMoves = state.lastMoves || { player: null, opponent: null };
    state.lastMoves[actor] = state.lastMove;
    state.processedMoves[moveId] = true;
    state.moveSeq += 1;
    state.updatedAt = now;
    checkStuck(state, now);
    runBotTurns(state, now);
    return { state, duplicate: false };
  }

  if (move.type === 'match') {
    const p = state.players[actor];
    const shapeCard = p.hand.find((c) => c.id === move.shapeId);
    if (!shapeCard) throw new MoveError('CARD_NOT_IN_HAND', 'البطاقة غير موجودة في يدك.');
    if (shapeCard.shape === 'king' && (shapeCard.usesLeft ?? KING_USES) <= 0) {
      throw new MoveError('CARD_CONSUMED', 'استنفدت بطاقة الملك استخداميها.');
    }
    let slotIndex = Number.isInteger(move.slotIndex) ? move.slotIndex : state.boardSlots.findIndex((w) => w && w.id === move.wordId);
    if (slotIndex < 0 || slotIndex >= state.boardSlots.length || !state.boardSlots[slotIndex]) {
      throw new MoveError('INVALID_SLOT', 'الخانة المختارة فارغة أو غير صالحة.');
    }
    const wordCard = state.boardSlots[slotIndex];
    const valid = validateMatch(shapeCard, wordCard);

    if (!valid) {
      const fog = isFogActive(state, now);
      snapshotMistake(state, shapeCard, wordCard, now);
      state.processedMoves[moveId] = true;
      state.moveSeq += 1;
      state.updatedAt = now;
      if (fog) {
        state.revealed = { slotIndex, wordId: wordCard.id, until: now + FOG_MISTAKE_REVEAL_MS };
        state.turn = otherSide(actor);
        state.lastEvent = { type: 'fog_mistake', side: actor, slotIndex, until: state.revealed.until, at: now };
        checkStuck(state, now);
        runBotTurns(state, now);
        return { state, mismatch: true, fogPenalty: true, duplicate: false };
      }
      state.lastEvent = { type: 'mismatch', side: actor, slotIndex, at: now };
      return { state, mismatch: true, fogPenalty: false, duplicate: false };
    }

    performMatch(state, actor, shapeCard, wordCard, slotIndex, now);
    state.processedMoves[moveId] = true;
    state.moveSeq += 1;
    state.updatedAt = now;
    runBotTurns(state, now);
    return { state, duplicate: false };
  }

  throw new MoveError('UNKNOWN_MOVE', 'نوع الحركة غير معروف.');
}

/**
 * Runs consecutive bot turns (server side only) until it is the human's turn
 * or the match ends. Bots obey exactly the same move validations.
 */
export function runBotTurns(state, now = Date.now()) {
  if (state.isOnline || state.mode === 'multiplayer') return;
  let guard = 0;
  while (state.status === 'playing' && state.turn === 'opponent' && guard < 12) {
    guard += 1;
    resolveTimers(state, now);
    if (state.status !== 'playing') return;
    if (state.duel && state.duel.active) return; // waiting for human duel answer

    const bot = state.players.opponent;
    const activeWords = state.boardSlots.filter(Boolean);
    if (activeWords.length === 0) {
      checkRoundComplete(state, now);
      continue;
    }
    const decision = botSelectMove(bot.hand, activeWords, state.cfg.botDifficulty);

    if (!decision) {
      if (state.shapeBank.length > 0) {
        const [drawn, ...rest] = state.shapeBank;
        state.shapeBank = rest;
        bot.hand.push(drawn);
        const matchWord = state.boardSlots.find((w) => w && validateMatch(drawn, w));
        state.lastEvent = { type: 'bot_draw', card: drawn, at: now };
        if (matchWord) {
          const slotIndex = state.boardSlots.findIndex((w) => w && w.id === matchWord.id);
          performMatch(state, 'opponent', drawn, matchWord, slotIndex, now);
        } else {
          state.turn = 'player';
          state.updatedAt = now;
          checkStuck(state, now);
        }
      } else {
        state.turn = 'player';
        state.updatedAt = now;
        checkStuck(state, now);
      }
      if (state.turn !== 'opponent') break;
      continue;
    }

    if (decision.isIntentionalMistake) {
      // A missed guess: no state mutation, no card consumed, turn passes.
      state.lastEvent = { type: 'bot_mistake', at: now };
      state.turn = 'player';
      state.updatedAt = now;
      break;
    }

    const slotIndex = state.boardSlots.findIndex((w) => w && w.id === decision.wordCard.id);
    if (slotIndex === -1) {
      state.turn = 'player';
      state.updatedAt = now;
      break;
    }
    performMatch(state, 'opponent', decision.shapeCard, decision.wordCard, slotIndex, now);
    if (state.turn !== 'opponent') break;
  }
}

/**
 * Applies a move without idempotency (used by tests / internal flows).
 */
export function applyMoveUnchecked(state, actor, move, now = Date.now()) {
  return applyMove(state, actor, move, now);
}

/**
 * Returns a viewer-centric, cheat-resistant snapshot of the match.
 * viewer is the internal side ('player' = host in online rooms, 'opponent' = guest).
 */
export function sanitizeState(state, viewer = 'player', now = Date.now()) {
  resolveTimers(state, now);
  const me = state.players[viewer];
  const opp = state.players[otherSide(viewer)];
  const fogActive = isFogActive(state, now);
  const revealSlot = state.revealed && now < state.revealed.until ? state.revealed.slotIndex : null;

  const boardSlots = state.boardSlots.map((word, idx) => {
    if (!word) return null;
    if (fogActive && revealSlot !== idx) {
      return { id: word.id, category: 'noun', text: '', explanation: '', hidden: true };
    }
    return word;
  });

  const duel =
    state.duel && state.duel.active && state.duel.owner === viewer
      ? { word: state.duel.word, active: true }
      : null;

  const activeWords = state.boardSlots.filter(Boolean);
  return {
    id: state.id,
    mode: state.mode,
    status: state.status,
    roomCode: state.roomCode,
    turn: state.turn === viewer ? 'me' : 'opponent',
    round: state.round,
    feature: currentFeature(state),
    cfg: state.cfg,
    boardSlots,
    wordBankCount: state.wordBank.length,
    shapeBankCount: state.shapeBank.length,
    me: {
      hand: me.hand,
      capturedCount: me.capturedWords.length,
      jokersCount: me.jokersPlayed.length,
      capturedWords: me.capturedWords,
      score: me.score,
      modifier: me.modifier || 0,
    },
    opponent: {
      handCount: opp.hand.length,
      capturedCount: opp.capturedWords.length,
      jokersCount: opp.jokersPlayed.length,
      score: opp.score,
    },
    winner: state.winner === null ? null : state.winner === 'draw' ? 'draw' : state.winner === viewer ? 'me' : 'opponent',
    finishReason: state.finishReason,
    bomb: state.bomb ? { holder: state.bomb.holder === viewer ? 'me' : 'opponent', expiresAt: state.bomb.expiresAt, word: state.bomb.word } : null,
    duel,
    fogActive,
    fogRevealUntil: state.fogRevealUntil,
    revealed: state.revealed && now < state.revealed.until ? { slotIndex: state.revealed.slotIndex, until: state.revealed.until } : null,
    lastMove: state.lastMove,
    myLastMove: state.lastMoves?.[viewer] || null,
    opponentLastMove: state.lastMoves?.[otherSide(viewer)] || null,
    lastEvent: state.lastEvent || null,
    mistakes: state.mistakes,
    canDraw: state.turn === viewer && state.status === 'playing' && canPlayerDrawFromShapeBank(me.hand, activeWords),
    serverNow: now,
    version: state.moveSeq,
  };
}

/* ------------------------------------------------------------------ */
/* Progression helpers                                                 */
/* ------------------------------------------------------------------ */

export function challengeMatchesCategory(challenge, category) {
  if (!challenge) return false;
  if (!challenge.categoryTarget) return true;
  return challenge.categoryTarget === category;
}

export function forfeitMatch(state, forfeiterSide, now = Date.now()) {
  if (state.status !== 'playing') return state;
  finishMatch(state, otherSide(forfeiterSide), 'forfeit', now);
  return state;
}

export function applyMatchToUser(user, state, now = Date.now(), side = 'player') {
  // Mutates a copy of the user document with match rewards and stats.
  const meSide = state.players[side] || state.players.player;
  const oppSide = state.players[otherSide(side)] || state.players.opponent;
  const isDraw = state.winner === 'draw';
  const won = state.winner === side;
  const xpEarned = (won ? 200 : isDraw ? 120 : 80) + meSide.score * 15 + (meSide.capturedWords ? meSide.capturedWords.length : 0) * 15;
  const coinsEarned = meSide.score * 10;
  const correctCount = meSide.capturedWords ? meSide.capturedWords.length : 0;
  const result = {
    winner: state.winner === 'draw' ? 'draw' : won ? 'me' : 'opponent',
    won,
    isDraw,
    playerScore: meSide.score,
    opponentScore: oppSide.score,
    playerRemainingShapes: (meSide.hand || []).length,
    opponentRemainingShapes: (oppSide.hand || []).length,
    earnedXP: xpEarned,
    coinsEarned,
    correctCount,
    wrongCount: side === 'player' ? state.mistakes.length : 0,
  };
  const next = clone(user);
  next.xp = (next.xp || 0) + xpEarned;
  next.coins = (next.coins || 0) + coinsEarned;
  const lvl = calculateLevelAndXP(next.xp);
  next.level = lvl.level;
  next.xpForNextLevel = lvl.xpForNextLevel;

  const stats = { ...(next.stats || {}) };
  stats.gamesPlayed = (stats.gamesPlayed || 0) + 1;
  stats.gamesWon = (stats.gamesWon || 0) + (won ? 1 : 0);
  stats.gamesLost = (stats.gamesLost || 0) + (won || isDraw ? 0 : 1);
  stats.totalMatches = stats.totalMatches || 0;
  stats.totalScore = (stats.totalScore || 0) + meSide.score;
  stats.nounsMatched = stats.nounsMatched || 0;
  stats.verbsMatched = stats.verbsMatched || 0;
  stats.particlesMatched = stats.particlesMatched || 0;
  stats.sentencesMatched = stats.sentencesMatched || 0;
  stats.kingsPlayed = stats.kingsPlayed || 0;
  for (const word of meSide.capturedWords || []) {
    if (word.category === 'noun') stats.nounsMatched += 1;
    if (word.category === 'verb') stats.verbsMatched += 1;
    if (word.category === 'particle') stats.particlesMatched += 1;
    if (word.category === 'nominal_sentence' || word.category === 'verbal_sentence') stats.sentencesMatched += 1;
  }
  stats.kingsPlayed += (meSide.jokersPlayed || []).filter((j) => j.shape === 'king').length;
  stats.currentStreak = won ? (stats.currentStreak || 0) + 1 : isDraw ? (stats.currentStreak || 0) : 0;
  stats.maxStreak = Math.max(stats.maxStreak || 0, stats.currentStreak);
  const wrong = result.wrongCount;
  stats.accuracyRate = correctCount + wrong > 0 ? Math.round((correctCount / (correctCount + wrong)) * 100) : stats.accuracyRate || 100;
  next.stats = stats;

  // Achievements (persistent; not reset daily)
  const achievements = Array.isArray(next.achievements) && next.achievements.length > 0 ? next.achievements : INITIAL_ACHIEVEMENTS.map((a) => ({ ...a, currentProgress: 0, unlocked: false }));
  const beforeUnlocked = new Set(achievements.filter((a) => a.unlocked).map((a) => a.id));
  let achievementXP = 0;
  next.achievements = achievements.map((ach) => {
    if (ach.unlocked) return ach;
    let progress = ach.currentProgress || 0;
    const jokersUsed = (meSide.jokersPlayed || []).length;
    if (ach.id === 'first_win' && won) progress += 1;
    else if (ach.id === 'win_10' && won) progress += 1;
    else if (ach.id === 'play_50') progress += 1;
    else if (ach.id === 'double_king' && jokersUsed >= 2) progress = Math.max(progress, 2);
    else if (ach.id === 'noun_master') progress += (meSide.capturedWords || []).filter((w) => w.category === 'noun').length;
    else if (ach.id === 'verb_master') progress += (meSide.capturedWords || []).filter((w) => w.category === 'verb').length;
    else if (ach.id === 'streak_5' && (stats.currentStreak || 0) >= 5) progress = 5;
    else if (ach.id === 'joker_master') progress += (meSide.jokersPlayed || []).length;
    const unlocked = progress >= ach.target;
    if (unlocked) achievementXP += ach.xpReward || 0;
    return {
      ...ach,
      currentProgress: Math.min(ach.target, progress),
      unlocked,
      unlockedAt: unlocked ? new Date(now).toLocaleDateString('ar-EG') : ach.unlockedAt,
    };
  });
  if (achievementXP > 0) {
    next.xp += achievementXP;
    const lvl2 = calculateLevelAndXP(next.xp);
    next.level = lvl2.level;
    next.xpForNextLevel = lvl2.xpForNextLevel;
  }

  // Daily challenge progress (persistent per Cairo date)
  const todayKey = dateKeyInCairo(new Date(now));
  const challenge = getTodayDailyChallenge(new Date(now));
  const daily = next.daily && next.daily.dateKey === todayKey ? { ...next.daily } : { dateKey: todayKey, count: 0, claimed: false };
  for (const word of meSide.capturedWords || []) {
    if (challengeMatchesCategory(challenge, word.category)) daily.count += 1;
  }
  daily.completed = daily.count >= challenge.targetCount;
  next.daily = daily;

  // Recent match history (kept server-side, last 20 entries)
  const historyEntry = {
    id: state.id,
    date: new Date(now).toISOString(),
    mode: state.mode,
    playerScore: meSide.score,
    opponentScore: oppSide.score,
    won,
    mistakesCount: result.wrongCount,
  };
  next.matchHistory = [historyEntry, ...(Array.isArray(next.matchHistory) ? next.matchHistory : [])].slice(0, 20);

  next.updatedAt = now;
  return {
    user: next,
    xpEarned,
    coinsEarned,
    achievementXP,
    totalXpEarned: xpEarned + achievementXP,
    newLevel: next.level,
    unlockedAchievements: next.achievements.filter((a) => a.unlocked && !beforeUnlocked.has(a.id)).map((a) => a.id),
  };
}

export function computePublicDaily(user, now = Date.now()) {
  const challenge = getTodayDailyChallenge(new Date(now));
  const todayKey = challenge.dateKey;
  const daily = user && user.daily && user.daily.dateKey === todayKey ? user.daily : { dateKey: todayKey, count: 0, claimed: false };
  return {
    ...challenge,
    currentCount: Math.min(challenge.targetCount, daily.count || 0),
    completed: !!daily.claimed,
    claimed: !!daily.claimed,
    readyToClaim: !daily.claimed && (daily.count || 0) >= challenge.targetCount,
  };
}

export function applyEnergyRefill(user, now = Date.now()) {
  const energy = { ...(user.energy || { current: ENERGY_MAX, max: ENERGY_MAX, lastRechargeTime: now }) };
  const max = energy.max || ENERGY_MAX;
  if ((energy.current ?? max) >= max) {
    energy.current = max;
    energy.lastRechargeTime = now;
    return { ...user, energy };
  }
  const last = energy.lastRechargeTime || now;
  const elapsed = Math.max(0, now - last);
  const gained = Math.floor(elapsed / ENERGY_REFILL_MS);
  if (gained > 0) {
    energy.current = Math.min(max, (energy.current || 0) + gained);
    energy.lastRechargeTime = energy.current >= max ? now : last + gained * ENERGY_REFILL_MS;
  }
  return { ...user, energy };
}

export { clone };
