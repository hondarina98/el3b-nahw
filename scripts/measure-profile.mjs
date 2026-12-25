/**
 * Measures real React Profiler commits for the GameBoard while the turn timer is
 * counting down and the player is idle. Usage:
 *   node scripts/measure-profile.mjs [url] [label]
 * Outputs JSON to scripts/profile-<label>.json and prints a summary.
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const url = process.argv[2] || 'http://localhost:3000';
const label = process.argv[3] || 'run';

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await context.newPage();

await page.goto(url, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('text=تسجيل الدخول', { timeout: 30000 });

const email = `perf_${Date.now()}@example.com`;
const reg = await page.evaluate(async (email) => {
  const r = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'قياس الأداء', username: 'perf_' + Math.floor(Math.random() * 99999), email, password: 'secret123' }),
  });
  const j = await r.json();
  if (!j.success) return j;
  localStorage.setItem('al3ab_nahw_auth_token_v2', j.token);
  localStorage.setItem('al3ab_nahw_user_session_v3', JSON.stringify({ token: j.token, user: j.user }));
  return { ok: true };
}, email);
if (!reg.ok) throw new Error('register failed: ' + JSON.stringify(reg));

await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForSelector('text=تعلّم النحو…', { timeout: 30000 });

// Go to matches screen and start default bot match (30s turn timer).
const playButtons = page.getByRole('button', { name: 'العب الآن' });
await playButtons.first().click();
await page.waitForSelector('text=اختر المباراة', { timeout: 10000 });
await page.getByRole('button', { name: 'ابدأ المباراة' }).click();
await page.waitForSelector('text=دورك الآن', { timeout: 15000 });
await page.waitForTimeout(700);

// Reset profiler and observe ~3.2 seconds of idle countdown.
await page.evaluate(() => {
  window.__EL3AB_PROFILE__ = { commits: [], totalActual: 0 };
  window.__EL3AB_BOARD_PROFILE__ = { commits: [] };
});
await page.waitForTimeout(3200);
const profile = await page.evaluate(() => window.__EL3AB_PROFILE__ || { commits: [], totalActual: 0 });
const boardProfile = await page.evaluate(() => window.__EL3AB_BOARD_PROFILE__ || { commits: [] });
const commits = profile.commits.filter((c) => c.id === 'GameBoard');
const boardCommits = boardProfile.commits.filter((c) => c.id === 'BoardBody');
const durations = commits.map((c) => c.actualDuration);
const result = {
  label,
  url,
  measuredAt: new Date().toISOString(),
  windowMs: 3200,
  gameBoardCommits: commits.length,
  boardBodyCommits: boardCommits.length,
  avgActualDurationMs: durations.length ? +(durations.reduce((a, b) => a + b, 0) / durations.length).toFixed(3) : 0,
  maxActualDurationMs: durations.length ? +Math.max(...durations).toFixed(3) : 0,
  totalActualDurationMs: +profile.totalActual.toFixed(3),
  phases: commits.reduce((acc, c) => ((acc[c.phase] = (acc[c.phase] || 0) + 1), acc), {}),
};

fs.mkdirSync(path.resolve('scripts'), { recursive: true });
fs.writeFileSync(path.resolve('scripts', `profile-${label}.json`), JSON.stringify({ result, commits, boardCommits }, null, 2));
console.log(JSON.stringify(result, null, 2));

await browser.close();
