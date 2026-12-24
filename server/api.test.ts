/**
 * API integration tests — run with: NODE_ENV=test npx tsx --test server/api.test.ts
 * These tests run against the real Express app with the in-memory store.
 */

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret-please-change';
process.env.OTP_PEPPER = 'test-otp-pepper';
process.env.EXPOSE_DEV_OTP = 'true';
process.env.DISABLE_RATE_LIMIT = 'true';
process.env.ENABLE_DEV_PAYMENT_SIMULATION = 'true';
process.env.KASHIER_WEBHOOK_SECRET = 'webhook-secret-test';
process.env.KASHIER_SECRET_KEY = '';
process.env.KASHIER_ACCOUNT_KEY = '';
process.env.KASHIER_MODE = 'test';
process.env.ADMIN_EMAILS = '';
process.env.ADS_VERIFICATION_SECRET = '';
delete process.env.MONGODB_URI;
delete process.env.MONGO_URI;

import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { once } from 'node:events';

const { app } = await import('../server.js');
const store = await import('./store.js');
// @ts-ignore
const engine = await import('../shared/engine.mjs');

let server: any;
let base = '';
let seq = 0;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const addr = server.address();
  base = `http://127.0.0.1:${addr.port}`;
});

after(() => {
  server?.close();
});

beforeEach(() => {
  store.__resetMemoryStore();
});

async function api(
  method: string,
  path: string,
  opts: { token?: string; body?: any; headers?: Record<string, string>; raw?: string } = {}
) {
  const headers: Record<string, string> = { ...(opts.headers || {}) };
  let body: string | undefined;
  if (opts.raw !== undefined) {
    body = opts.raw;
    headers['Content-Type'] = 'application/json';
  } else if (opts.body !== undefined) {
    body = JSON.stringify(opts.body);
    headers['Content-Type'] = 'application/json';
  }
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  const res = await fetch(base + path, { method, headers, body });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json, text };
}

async function register(prefix = 'player', extra: Record<string, any> = {}) {
  seq += 1;
  const email = `${prefix}_${seq}_${Date.now()}@example.com`;
  const username = `${prefix}_${seq}_${Math.floor(Math.random() * 1e5)}`.slice(0, 22);
  const res = await api('POST', '/api/auth/register', {
    body: { name: `لاعب ${seq}`, username, email, password: 'secret123', ...extra },
  });
  assert.equal(res.status, 201, `register failed: ${res.text}`);
  return { token: res.json.token as string, user: res.json.user, email, username, password: 'secret123' };
}

async function boostUser(userId: string, patch: Record<string, any>) {
  const doc = await store.getUser(userId);
  const saved = await store.saveUser({ ...doc, ...patch, updatedAt: Date.now() });
  return saved;
}

/* ------------------------------------------------------------------ */

test('health and unknown API routes never fall through to the SPA', async () => {
  const health = await api('GET', '/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.json.status, 'ok');
  assert.equal(health.json.store, 'memory-dev');
  const missing = await api('GET', '/api/does-not-exist');
  assert.equal(missing.status, 404);
  assert.equal(missing.json.success, false);
});

test('registration hashes passwords, rejects duplicates and never grants admin by username', async () => {
  const a = await register('alpha');
  assert.equal(a.user.coins, 500);
  assert.equal(a.user.xp, 0);
  assert.equal(a.user.level, 1);
  assert.equal(a.user.isAdmin, false);
  assert.equal(a.user.passwordHash, undefined);
  const doc = await store.getUser(a.user.id);
  assert.ok(doc.passwordHash.startsWith('$2'), 'bcrypt hash stored');
  assert.notEqual(doc.passwordHash, a.password);

  const dupEmail = await api('POST', '/api/auth/register', {
    body: { name: 'آخر', username: 'unique_name_x', email: a.email, password: 'secret123' },
  });
  assert.equal(dupEmail.status, 409);

  const dupUser = await api('POST', '/api/auth/register', {
    body: { name: 'آخر', username: a.username, email: `other_${Date.now()}@example.com`, password: 'secret123' },
  });
  assert.equal(dupUser.status, 409);

  // Registering with the owner's old username must NOT grant admin when ADMIN_EMAILS is empty.
  const sneaky = await register('sneaky', { username: 'hondarina', email: `sneaky_${Date.now()}@example.com` });
  assert.equal(sneaky.user.isAdmin, false);
  assert.equal(sneaky.user.isPremium, false);
});

test('login rejects wrong passwords with a generic error, and logout invalidates the token', async () => {
  const a = await register('login');
  const wrong = await api('POST', '/api/auth/login', { body: { email: a.email, password: 'wrong-password' } });
  assert.equal(wrong.status, 401);
  const unknown = await api('POST', '/api/auth/login', { body: { email: `nobody_${Date.now()}@example.com`, password: 'secret123' } });
  assert.equal(unknown.status, 401);
  assert.equal(wrong.json.error, unknown.json.error, 'no account enumeration in error messages');

  const ok = await api('POST', '/api/auth/login', { body: { email: a.email, password: a.password } });
  assert.equal(ok.status, 200);
  const me = await api('GET', '/api/auth/me', { token: ok.json.token });
  assert.equal(me.status, 200);
  assert.equal(me.json.user.id, a.user.id);

  const logout = await api('POST', '/api/auth/logout', { token: ok.json.token });
  assert.equal(logout.status, 200);
  const afterLogout = await api('GET', '/api/auth/me', { token: ok.json.token });
  assert.equal(afterLogout.status, 401, 'token version bump invalidates old JWT');
});

test('client cannot grant itself XP, coins, level, admin or edit another user', async () => {
  const a = await register('tamper');
  const before = await store.getUser(a.user.id);

  const tamper = await api('POST', '/api/auth/update-profile', {
    token: a.token,
    body: { coins: 999999, xp: 999999, level: 99, isAdmin: true, isPremium: true, seasonPassPremium: true },
  });
  assert.equal(tamper.status, 200);
  const after = await store.getUser(a.user.id);
  assert.equal(after.coins, before.coins);
  assert.equal(after.xp, before.xp);
  assert.equal(after.level, before.level);
  assert.equal(after.isAdmin, false);
  assert.equal(after.isPremium, false);

  // Legacy write endpoints are gone.
  for (const path of ['/api/game/save-progress', '/api/user/progress', '/api/user/daily-streak']) {
    const res = await api('POST', path, { token: a.token, body: { userId: a.user.id, level: 99, xp: 99999, coins: 99999 } });
    assert.equal(res.status, 404, `${path} must not exist`);
  }

  // Profile endpoint only edits own display fields.
  const b = await register('other');
  const editOther = await api('POST', '/api/auth/update-profile', { token: a.token, body: { name: 'اسم جديد' } });
  assert.equal(editOther.status, 200);
  assert.equal((await store.getUser(b.user.id)).name.startsWith('لاعب'), true);
  assert.equal((await store.getUser(a.user.id)).name, 'اسم جديد');

  // unauthenticated access is rejected
  const noAuth = await api('GET', '/api/auth/me');
  assert.equal(noAuth.status, 401);
});

test('OTP reset flow: hashed codes, single use, attempt limit and generic responses', async () => {
  const a = await register('otp');
  const unknownEmail = `unknown_${Date.now()}@example.com`;
  const unknownRes = await api('POST', '/api/auth/send-otp', { body: { email: unknownEmail } });
  assert.equal(unknownRes.status, 200);
  assert.equal(unknownRes.json.devCode, undefined, 'no code for unknown accounts');

  const send1 = await api('POST', '/api/auth/send-otp', { body: { email: a.email } });
  assert.equal(send1.status, 200);
  const devCode = send1.json.devCode;
  assert.match(devCode, /^\d{6}$/);

  // OTP is not stored in plain text.
  const record = await store.getOtpRecord(crypto.createHmac('sha256', process.env.OTP_PEPPER!).update(`otp-id:${a.email}`).digest('hex'));
  assert.ok(record);
  assert.notEqual(record.codeHash, devCode);

  const wrong = await api('POST', '/api/auth/reset-password', { body: { email: a.email, otp: '000000', newPassword: 'newpass123' } });
  assert.equal(wrong.status, 400);

  const reset = await api('POST', '/api/auth/reset-password', { body: { email: a.email, otp: devCode, newPassword: 'newpass123' } });
  assert.equal(reset.status, 200);
  const reuse = await api('POST', '/api/auth/reset-password', { body: { email: a.email, otp: devCode, newPassword: 'another123' } });
  assert.equal(reuse.status, 400, 'OTP cannot be reused');

  const oldLogin = await api('POST', '/api/auth/login', { body: { email: a.email, password: a.password } });
  assert.equal(oldLogin.status, 401);
  const newLogin = await api('POST', '/api/auth/login', { body: { email: a.email, password: 'newpass123' } });
  assert.equal(newLogin.status, 200);

  // Five wrong attempts invalidate the code.
  const send2 = await api('POST', '/api/auth/send-otp', { body: { email: a.email } });
  for (let i = 0; i < 5; i++) {
    await api('POST', '/api/auth/reset-password', { body: { email: a.email, otp: '111111', newPassword: 'x123456' } });
  }
  const locked = await api('POST', '/api/auth/reset-password', { body: { email: a.email, otp: send2.json.devCode, newPassword: 'x123456' } });
  assert.equal(locked.status, 429, 'after 5 wrong attempts the OTP record is locked and deleted');
});

test('daily streak claim uses the infinite formula, blocks duplicates and is concurrency-safe', async () => {
  const a = await register('streak');
  const r1 = await api('POST', '/api/game/claim-reward', { token: a.token, body: { userId: 'someone_else', coinsReward: 99999 } });
  assert.equal(r1.status, 200);
  assert.equal(r1.json.streak, 1);
  assert.equal(r1.json.coinsReward, 50);
  assert.equal(r1.json.xpReward, 80);
  assert.equal(r1.json.totalCoins, 550);
  assert.equal(r1.json.totalXP, 80);

  const again = await api('POST', '/api/game/claim-reward', { token: a.token, body: {} });
  assert.equal(again.status, 409);
  assert.equal(again.json.code, 'ALREADY_CLAIMED');

  // Day 7 continuation from server-side data (loginStreak 6, last claim yesterday)
  const b = await register('streak7');
  const todayKey = engine.dateKeyInCairo(new Date());
  const yesterdayKey = engine.previousDateKey(todayKey);
  await boostUser(b.user.id, { loginStreak: 6, lastRewardClaimedKey: yesterdayKey, lastRewardClaimedAt: Date.now() - 86400000 });
  const day7 = await api('POST', '/api/game/claim-reward', { token: b.token, body: {} });
  assert.equal(day7.status, 200);
  assert.equal(day7.json.streak, 7);
  assert.equal(day7.json.coinsReward, 750);
  assert.equal(day7.json.xpReward, 260);

  // Missing a day resets the streak to 1.
  const c = await register('streakmiss');
  await boostUser(c.user.id, { loginStreak: 9, lastRewardClaimedKey: '2020-01-01' });
  const resetClaim = await api('POST', '/api/game/claim-reward', { token: c.token, body: {} });
  assert.equal(resetClaim.json.streak, 1);

  // Concurrency: 5 parallel claims -> exactly one succeeds.
  const d = await register('race');
  const results = await Promise.all(Array.from({ length: 5 }, () => api('POST', '/api/game/claim-reward', { token: d.token, body: {} })));
  assert.equal(results.filter((r) => r.status === 200).length, 1);
  const doc = await store.getUser(d.user.id);
  assert.equal(doc.coins, 550, 'coins credited exactly once');
});

test('daily challenge claim is server-validated and single-use', async () => {
  const a = await register('daily');
  const todayKey = engine.dateKeyInCairo(new Date());
  await boostUser(a.user.id, { daily: { dateKey: todayKey, count: 0, claimed: false } });
  const early = await api('POST', '/api/game/claim-daily-challenge', { token: a.token, body: {} });
  assert.equal(early.status, 400);
  await boostUser(a.user.id, { daily: { dateKey: todayKey, count: 99, claimed: false } });
  const me = await api('GET', '/api/auth/me', { token: a.token });
  assert.equal(me.json.user.dailyChallenge.readyToClaim, true);
  const xpBefore = me.json.user.xp;
  const claim = await api('POST', '/api/game/claim-daily-challenge', { token: a.token, body: {} });
  assert.equal(claim.status, 200);
  assert.equal(claim.json.xpReward, me.json.user.dailyChallenge.xpReward);
  assert.equal(claim.json.user.xp, xpBefore + claim.json.xpReward);
  assert.ok(claim.json.user.unlockedFrames.includes(me.json.user.dailyChallenge.frameReward));
  const again = await api('POST', '/api/game/claim-daily-challenge', { token: a.token, body: {} });
  assert.equal(again.status, 409);
});

test('online gate is enforced by the server at level 7 and resists client tampering', async () => {
  const low = await register('lowlevel');
  const createLocked = await api('POST', '/api/online/rooms', { token: low.token, body: {} });
  assert.equal(createLocked.status, 403);
  assert.equal(createLocked.json.code, 'LEVEL_LOCKED');
  const queueLocked = await api('POST', '/api/online/queue', { token: low.token, body: {} });
  assert.equal(queueLocked.status, 403);
  const joinLocked = await api('POST', '/api/online/rooms/1234/join', { token: low.token, body: {} });
  assert.equal(joinLocked.status, 403);

  // Level 6 still locked; tampering via profile endpoint does nothing.
  await boostUser(low.user.id, { xp: 1400, level: 6 });
  await api('POST', '/api/auth/update-profile', { token: low.token, body: { level: 7, xp: 2000, isAdmin: true } });
  const stillLocked = await api('POST', '/api/online/rooms', { token: low.token, body: {} });
  assert.equal(stillLocked.status, 403, 'tampering through update-profile does not unlock online');

  // Level 7 (xp 1700 -> level 7) unlocks it server-side.
  await boostUser(low.user.id, { xp: 1700, level: 7 });
  const unlocked = await api('POST', '/api/online/rooms', { token: low.token, body: {} });
  assert.equal(unlocked.status, 201);
  assert.match(unlocked.json.roomCode, /^\d{4}$/);
  const afterCreate = await store.getUser(low.user.id);
  assert.equal(afterCreate.energy.current, 4, 'creating an online room spends one energy');
});

test('online room flow: join, sanitized views, authoritative idempotent moves, forfeit rewards', async () => {
  const host = await register('host');
  const guest = await register('guest');
  await boostUser(host.user.id, { xp: 1700 });
  await boostUser(guest.user.id, { xp: 1700 });

  const created = await api('POST', '/api/online/rooms', { token: host.token, body: {} });
  assert.equal(created.status, 201);
  const code = created.json.roomCode;

  const waiting = await api('GET', `/api/online/rooms/${code}/state`, { token: host.token });
  assert.equal(waiting.json.status, 'waiting');

  const joined = await api('POST', `/api/online/rooms/${code}/join`, { token: guest.token, body: {} });
  assert.equal(joined.status, 200);
  assert.equal(joined.json.role, 'guest');
  assert.equal(joined.json.state.turn, 'opponent', 'guest sees host turn as opponent');
  assert.equal(joined.json.state.me.hand.length, 4);
  assert.equal(joined.json.state.opponent.hand, undefined, 'opponent hand cards are not leaked');
  assert.equal(Array.isArray(joined.json.state.opponent.hand), false);

  const hostState = await api('GET', `/api/online/rooms/${code}/state`, { token: host.token });
  assert.equal(hostState.json.status, 'playing');
  assert.equal(hostState.json.role, 'host');
  assert.equal(hostState.json.state.turn, 'me');

  // Arrange a deterministic board for the host and play a valid move.
  const internal = await store.getMatch(hostState.json.state.id);
  internal.boardSlots = [
    { id: 'w_fixed', category: 'noun', text: 'الكِتَابُ', explanation: 'اسم' },
    internal.boardSlots.find(Boolean),
    null, null, null, null, null, null,
  ];
  internal.wordBank = Array.from({ length: 8 }, (_, i) => ({ id: `wb_${i}`, category: 'noun', text: `كلمة ${i}`, explanation: '' }));
  internal.players.player.hand = [{ id: 'h_tri', shape: 'small_triangle', label: 'اسم', color: '#E23D3D' }];
  internal.players.opponent.hand = [{ id: 'g_tri', shape: 'small_triangle', label: 'اسم', color: '#E23D3D' }];
  await store.saveMatch(internal);

  const moveBody = { moveId: 'online-fixed-1', type: 'match', shapeId: 'h_tri', slotIndex: 0 };
  const move1 = await api('POST', `/api/game/match/${internal.id}/move`, { token: host.token, body: moveBody });
  assert.equal(move1.status, 200, move1.text);
  assert.equal(move1.json.state.me.score, 1);
  assert.equal(move1.json.state.turn, 'opponent');

  // Replaying the same moveId does not double-score or switch anything.
  const moveDup = await api('POST', `/api/game/match/${internal.id}/move`, { token: host.token, body: moveBody });
  assert.equal(moveDup.status, 200);
  assert.equal(moveDup.json.duplicate, true);
  const internalAfter = await store.getMatch(internal.id);
  assert.equal(internalAfter.players.player.score, 1);
  assert.equal(internalAfter.players.player.capturedWords.length, 1);

  // Out-of-turn move by the host (it is the guest's turn now) is rejected.
  const outOfTurn = await api('POST', `/api/game/match/${internal.id}/move`, {
    token: host.token,
    body: { moveId: 'host-out-of-turn', type: 'timeout' },
  });
  assert.equal(outOfTurn.status, 400);
  assert.equal(outOfTurn.json.code, 'NOT_YOUR_TURN');

  // A random third player cannot read the match.
  const stranger = await register('stranger');
  const peek = await api('GET', `/api/game/match/${internal.id}`, { token: stranger.token });
  assert.equal(peek.status, 403);

  // Guest forfeits: host wins and both users get finalised stats.
  const xpBeforeHost = (await store.getUser(host.user.id)).xp;
  const forfeit = await api('POST', `/api/online/rooms/${code}/forfeit`, { token: guest.token, body: {} });
  assert.equal(forfeit.status, 200);
  assert.equal(forfeit.json.status, 'forfeited');
  assert.equal(forfeit.json.rewards.won, false);
  const hostAfter = await store.getUser(host.user.id);
  const guestAfter = await store.getUser(guest.user.id);
  assert.equal(hostAfter.stats.gamesWon, 1);
  assert.equal(guestAfter.stats.gamesLost, 1);
  assert.ok(hostAfter.xp > xpBeforeHost);
  const hostFinal = await api('GET', `/api/online/rooms/${code}/state`, { token: host.token });
  assert.equal(hostFinal.json.rewards.won, true);
  assert.equal(hostFinal.json.state.winner, 'me');
});

test('single-player match modes: tutorial is free, expert has no jokers, blitz is 15s/small, energy enforced', async () => {
  const a = await register('modes');
  const tutorial = await api('POST', '/api/game/match', { token: a.token, body: { mode: 'tutorial', focusCategory: 'noun' } });
  assert.equal(tutorial.status, 201, tutorial.text);
  assert.equal(tutorial.json.state.cfg.tutorial, true);
  assert.equal(tutorial.json.state.cfg.turnSeconds, 0);
  assert.equal(tutorial.json.state.cfg.botDifficulty, 'easy');
  assert.equal((await store.getUser(a.user.id)).energy.current, 5, 'tutorial does not consume energy');
  const tutorialState = await store.getMatch(tutorial.json.state.id);
  assert.ok(tutorialState.boardSlots.filter(Boolean).length === 8);

  const expert = await api('POST', '/api/game/match', { token: a.token, body: { mode: 'expert', deckSize: 'medium' } });
  assert.equal(expert.status, 201, expert.text);
  const expertState = await store.getMatch(expert.json.state.id);
  const allExpertCards = [...expertState.players.player.hand, ...expertState.players.opponent.hand, ...expertState.shapeBank];
  assert.equal(allExpertCards.some((c: any) => c.shape === 'king' || c.shape === 'wazir'), false, 'expert mode removes jokers');
  assert.equal((await store.getUser(a.user.id)).energy.current, 4);

  const blitz = await api('POST', '/api/game/match', { token: a.token, body: { mode: 'blitz', deckSize: 'large', turnSeconds: 90 } });
  assert.equal(blitz.status, 201, blitz.text);
  assert.equal(blitz.json.state.cfg.turnSeconds, 15);
  assert.equal(blitz.json.state.cfg.deckSize, 'small');
  assert.equal((await store.getUser(a.user.id)).energy.current, 3);

  const bot = await api('POST', '/api/game/match', { token: a.token, body: { mode: 'bot', botDifficulty: 'legendary', deckSize: 'small', turnSeconds: 30 } });
  assert.equal(bot.status, 201);
  assert.equal(bot.json.state.cfg.botDifficulty, 'legendary');
  assert.equal((await store.getUser(a.user.id)).energy.current, 2);

  // A client cannot forge energy: zero energy blocks non-tutorial matches.
  await boostUser(a.user.id, { energy: { current: 0, max: 5, lastRechargeTime: Date.now() } });
  const blocked = await api('POST', '/api/game/match', { token: a.token, body: { mode: 'bot' } });
  assert.equal(blocked.status, 402);
  assert.equal(blocked.json.code, 'NO_ENERGY');
  const tutorialAgain = await api('POST', '/api/game/match', { token: a.token, body: { mode: 'tutorial' } });
  assert.equal(tutorialAgain.status, 201, 'tutorial still works with zero energy');
});

test('bot mode executes server-side bot turns through the same validated move pipeline', async () => {
  const a = await register('botgame');
  const created = await api('POST', '/api/game/match', { token: a.token, body: { mode: 'bot', botDifficulty: 'legendary', deckSize: 'small', turnSeconds: 0 } });
  assert.equal(created.status, 201);
  const id = created.json.state.id;
  const internal = await store.getMatch(id);
  internal.boardSlots = [
    { id: 'w_fixed', category: 'noun', text: 'الكِتَابُ', explanation: 'اسم' },
    { id: 'w_fixed2', category: 'noun', text: 'القَلَمُ', explanation: 'اسم' },
    null, null, null, null, null, null,
  ];
  internal.wordBank = Array.from({ length: 8 }, (_, i) => ({ id: `wb_${i}`, category: 'noun', text: `كلمة ${i}`, explanation: '' }));
  internal.players.player.hand = [{ id: 'p_tri', shape: 'small_triangle', label: 'اسم', color: '#E23D3D' }];
  internal.players.opponent.hand = [{ id: 'b_tri', shape: 'small_triangle', label: 'اسم', color: '#E23D3D' }];
  // Enough shapes in the bank so both hands refill after playing their last card.
  internal.shapeBank = Array.from({ length: 10 }, (_, i) => ({ id: `s_keep_${i}`, shape: 'square', label: 'حرف', color: '#4F7DE0' }));
  await store.saveMatch(internal);

  const move = await api('POST', `/api/game/match/${id}/move`, { token: a.token, body: { moveId: 'bot-m1', type: 'match', shapeId: 'p_tri', slotIndex: 0 } });
  assert.equal(move.status, 200, move.text);
  const after = await store.getMatch(id);
  assert.equal(after.players.player.score, 1);
  assert.equal(after.players.opponent.capturedWords.length, 1, 'legendary bot replied immediately with a legal match');
  assert.equal(after.players.opponent.score, 1);
  assert.equal(after.turn, 'player', 'turn returns to the human after the bot moves');
});

test('shop & payment: server prices, strict webhook signature, idempotent grants, no spoofing', async () => {
  const buyer = await register('buyer');
  const attacker = await register('attacker');

  const catalog = await api('GET', '/api/shop/catalog');
  assert.equal(catalog.status, 200);
  assert.equal(catalog.json.paymentMode, 'test');
  const coinsItem = catalog.json.items.find((i: any) => i.id === 'coins_500');
  assert.equal(coinsItem.priceEGP, 60);

  // Client-sent amount is ignored: price always comes from the server catalog.
  const checkout = await api('POST', '/api/payments/checkout', { token: buyer.token, body: { itemId: 'coins_500', amount: 1, amountEgp: 1 } });
  assert.equal(checkout.status, 200, checkout.text);
  assert.equal(checkout.json.amount, 60);
  assert.equal(checkout.json.simulated, true);
  const orderId = checkout.json.orderId;

  const noAuth = await api('POST', '/api/payments/checkout', { body: { itemId: 'coins_500' } });
  assert.equal(noAuth.status, 401);

  const pending = await api('GET', `/api/payments/check-status/${orderId}`, { token: buyer.token });
  assert.equal(pending.json.status, 'pending');
  assert.equal(pending.json.user.coins, 500, 'nothing is granted before confirmation');
  const otherStatus = await api('GET', `/api/payments/check-status/${orderId}`, { token: attacker.token });
  assert.equal(otherStatus.status, 403);

  // Webhook without signature / wrong signature / wrong amount are rejected.
  const payloadBase = { orderId, status: 'SUCCESS', amount: 60 };
  const noSig = await api('POST', '/api/payments/kashier-webhook', { token: buyer.token, body: payloadBase });
  assert.equal(noSig.status, 400);
  assert.equal(noSig.json.code, 'missing');
  const badSig = await api('POST', '/api/payments/kashier-webhook', { body: payloadBase, headers: { 'x-kashier-signature': 'deadbeef' } });
  assert.equal(badSig.status, 400);
  assert.equal(badSig.json.code, 'mismatch');

  const sign = (raw: string) => crypto.createHmac('sha256', process.env.KASHIER_WEBHOOK_SECRET!).update(raw).digest('hex');
  const wrongAmountRaw = JSON.stringify({ ...payloadBase, amount: 1 });
  const wrongAmount = await api('POST', '/api/payments/kashier-webhook', { raw: wrongAmountRaw, headers: { 'x-kashier-signature': sign(wrongAmountRaw) } });
  assert.equal(wrongAmount.status, 400);

  // Valid webhook with spoofed userId/itemType: only the stored order data is used.
  const spoofPayload = JSON.stringify({ orderId, status: 'SUCCESS', amount: 60, userId: attacker.user.id, itemType: 'season_pass', coinsToAdd: 99999 });
  const spoofHeaders = { 'x-kashier-signature': sign(spoofPayload) };
  const ok = await api('POST', '/api/payments/kashier-webhook', { raw: spoofPayload, headers: spoofHeaders });
  assert.equal(ok.status, 200, ok.text);
  assert.equal(ok.json.duplicate, false);
  let buyerDoc = await store.getUser(buyer.user.id);
  const attackerDoc = await store.getUser(attacker.user.id);
  assert.equal(buyerDoc.coins, 1000);
  assert.equal(buyerDoc.seasonPassPremium, false, 'spoofed season pass was not granted');
  assert.equal(attackerDoc.coins, 500, 'spoofed userId was not credited');

  // Duplicate webhook is idempotent.
  const dup = await api('POST', '/api/payments/kashier-webhook', { raw: spoofPayload, headers: spoofHeaders });
  assert.equal(dup.status, 200);
  assert.equal(dup.json.duplicate, true);
  buyerDoc = await store.getUser(buyer.user.id);
  assert.equal(buyerDoc.coins, 1000, 'no double credit');

  // Simulated confirmation path also grants exactly once.
  const checkout2 = await api('POST', '/api/payments/checkout', { token: buyer.token, body: { itemId: 'coins_1500' } });
  const sim1 = await api('POST', '/api/payments/simulate/confirm', { body: { orderId: checkout2.json.orderId, action: 'pay' } });
  assert.equal(sim1.status, 200);
  const sim2 = await api('POST', '/api/payments/simulate/confirm', { body: { orderId: checkout2.json.orderId, action: 'pay' } });
  assert.equal(sim2.json.duplicate, true);
  buyerDoc = await store.getUser(buyer.user.id);
  assert.equal(buyerDoc.coins, 2500);

  // Failed payment grants nothing.
  const checkout3 = await api('POST', '/api/payments/checkout', { token: buyer.token, body: { itemId: 'coins_500' } });
  const failRaw = JSON.stringify({ orderId: checkout3.json.orderId, status: 'FAILED' });
  const fail = await api('POST', '/api/payments/kashier-webhook', { raw: failRaw, headers: { 'x-kashier-signature': sign(failRaw) } });
  assert.equal(fail.status, 200);
  assert.equal((await store.getUser(buyer.user.id)).coins, 2500);

  // Reversed payment revokes the coins of that order.
  const revRaw = JSON.stringify({ orderId: checkout2.json.orderId, status: 'REVERSED' });
  const rev = await api('POST', '/api/payments/kashier-webhook', { raw: revRaw, headers: { 'x-kashier-signature': sign(revRaw) } });
  assert.equal(rev.status, 200);
  assert.equal((await store.getUser(buyer.user.id)).coins, 1000, '1500 coins revoked after reversal');
});

test('coin purchases and season pass claims are atomic, server-priced and single-use', async () => {
  const a = await register('economy');
  const buy = await api('POST', '/api/shop/buy-with-coins', { token: a.token, body: { itemId: 'energy_refill_coins' } });
  assert.equal(buy.status, 200, buy.text);
  assert.equal(buy.json.user.coins, 300);
  assert.equal(buy.json.user.energy.current, 5);

  const tooExpensive = await api('POST', '/api/shop/buy-with-coins', { token: a.token, body: { itemId: 'skin_phoenix' } });
  assert.equal(tooExpensive.status, 400);
  assert.equal(tooExpensive.json.code, 'INSUFFICIENT_COINS');

  // Season tier 1 needs 150 XP.
  await boostUser(a.user.id, { xp: 200, level: 2 });
  const lockedPremium = await api('POST', '/api/season/claim', { token: a.token, body: { tier: 1, track: 'premium' } });
  assert.equal(lockedPremium.status, 403);
  assert.equal(lockedPremium.json.code, 'PREMIUM_REQUIRED');

  const free = await api('POST', '/api/season/claim', { token: a.token, body: { tier: 1, track: 'free' } });
  assert.equal(free.status, 200, free.text);
  assert.equal(free.json.user.coins, 400);
  const dup = await api('POST', '/api/season/claim', { token: a.token, body: { tier: 1, track: 'free' } });
  assert.equal(dup.status, 409);

  const lockedTier = await api('POST', '/api/season/claim', { token: a.token, body: { tier: 7, track: 'free' } });
  assert.equal(lockedTier.status, 403);

  await boostUser(a.user.id, { seasonPassPremium: true });
  const premium = await api('POST', '/api/season/claim', { token: a.token, body: { tier: 1, track: 'premium' } });
  assert.equal(premium.status, 200);
  assert.equal(premium.json.user.coins, 700);

  // Ads cannot be claimed without a configured verification provider.
  const ad = await api('POST', '/api/ads/reward', { token: a.token, body: { userId: a.user.id, rewardType: 'coins' } });
  assert.equal(ad.status, 503);
  assert.equal(ad.json.code, 'ADS_UNAVAILABLE');
});

test('teacher classes: premium gate, expiring join codes, real reports and custom words inside student matches', async () => {
  const teacher = await register('teacher');
  const student = await register('student');

  const locked = await api('GET', '/api/teacher/classes', { token: teacher.token });
  assert.equal(locked.status, 403);

  await boostUser(teacher.user.id, { isPremium: true });
  const createdClass = await api('POST', '/api/teacher/classes', { token: teacher.token, body: { name: 'فصل فرسان الضاد' } });
  assert.equal(createdClass.status, 201, createdClass.text);
  const cls = createdClass.json.class;
  assert.match(cls.joinCode, /^[A-Z0-9]{6}$/);
  const sevenDays = 7 * 24 * 60 * 60 * 1000;
  assert.ok(cls.joinCodeExpiresAt - Date.now() > sevenDays - 60_000);

  const badCode = await api('POST', '/api/classes/join', { token: student.token, body: { code: 'ZZZZZZ' } });
  assert.equal(badCode.status, 404);
  const joined = await api('POST', '/api/classes/join', { token: student.token, body: { code: cls.joinCode } });
  assert.equal(joined.status, 200, joined.text);
  assert.equal(joined.json.user.classId, cls.id);

  // Teacher adds a custom word.
  const wordRes = await api('POST', `/api/teacher/classes/${cls.id}/words`, {
    token: teacher.token,
    body: { text: 'التَّلَامِيذُ مُجْتَهِدُونَ', category: 'nominal_sentence' },
  });
  assert.equal(wordRes.status, 201, wordRes.text);

  // Student's next match contains the classroom word.
  const match = await api('POST', '/api/game/match', { token: student.token, body: { mode: 'tutorial', deckSize: 'small' } });
  assert.equal(match.status, 201);
  const internal = await store.getMatch(match.json.state.id);
  const allWordTexts = [...internal.boardSlots.filter(Boolean).map((w: any) => w.text), ...internal.wordBank.map((w: any) => w.text)];
  assert.ok(allWordTexts.includes('التَّلَامِيذُ مُجْتَهِدُونَ'), 'classroom word appears in the student word deck');

  // Report reflects the student's actual stored stats.
  await boostUser(student.user.id, {
    xp: 400,
    stats: { gamesPlayed: 3, gamesWon: 2, gamesLost: 1, totalMatches: 10, totalScore: 20, nounsMatched: 6, verbsMatched: 3, particlesMatched: 2, sentencesMatched: 1, kingsPlayed: 1, currentStreak: 1, maxStreak: 2, accuracyRate: 85 },
  });
  const report = await api('GET', `/api/teacher/classes/${cls.id}/report`, { token: teacher.token });
  assert.equal(report.status, 200);
  assert.equal(report.json.students.length, 1);
  assert.equal(report.json.students[0].gamesWon, 2);
  assert.equal(report.json.summary.averageAccuracy, 85);
  assert.equal(report.json.summary.categoryMatches.noun, 6);

  // Another teacher cannot read this class report.
  const otherTeacher = await register('teacher2');
  await boostUser(otherTeacher.user.id, { isPremium: true });
  const forbidden = await api('GET', `/api/teacher/classes/${cls.id}/report`, { token: otherTeacher.token });
  assert.equal(forbidden.status, 403);

  // Expired codes are rejected; regenerating produces a fresh working code.
  const classDoc = await store.getClass(cls.id);
  await store.saveClass({ ...classDoc, joinCodeExpiresAt: Date.now() - 1000 });
  const student2 = await register('student2');
  const expired = await api('POST', '/api/classes/join', { token: student2.token, body: { code: cls.joinCode } });
  assert.equal(expired.status, 410);
  const regen = await api('POST', `/api/teacher/classes/${cls.id}/regenerate-code`, { token: teacher.token, body: {} });
  assert.equal(regen.status, 200);
  assert.notEqual(regen.json.class.joinCode, cls.joinCode);
  const joined2 = await api('POST', '/api/classes/join', { token: student2.token, body: { code: regen.json.class.joinCode } });
  assert.equal(joined2.status, 200);
});

test('leaderboard exposes display names only (no email or username) and is sorted by XP', async () => {
  const low = await register('lb_low');
  const high = await register('lb_high');
  await boostUser(high.user.id, { xp: 2000, name: 'البطل' });
  const res = await api('GET', '/api/leaderboard');
  assert.equal(res.status, 200);
  assert.equal(res.json.players[0].displayName, 'البطل');
  assert.equal(res.json.players[0].xp, 2000);
  const raw = JSON.stringify(res.json);
  assert.equal(raw.includes('@example.com'), false, 'no emails in leaderboard payload');
  assert.equal(raw.includes(low.username), false, 'no usernames/account ids in leaderboard payload');
  assert.equal(raw.includes('"email"'), false);
});

test('Google sign-in refuses invalid tokens (no fake fallback)', async () => {
  const res = await api('POST', '/api/auth/google', { body: { idToken: 'not-a-real-token' } });
  assert.ok([401, 503].includes(res.status), `unexpected status ${res.status}`);
  assert.equal(res.json.success, false);
});
