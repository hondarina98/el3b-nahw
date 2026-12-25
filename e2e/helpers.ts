import { APIRequestContext, Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

export interface TestAccount {
  token: string;
  user: any;
  email: string;
  username: string;
}

let seq = 0;

export async function createAccount(request: APIRequestContext, prefix = 'e2e'): Promise<TestAccount> {
  seq += 1;
  const email = `${prefix}_${Date.now()}_${seq}@example.com`;
  const username = `${prefix}_${Date.now() % 100000}_${seq}`;
  const res = await request.post('/api/auth/register', {
    data: { name: `اختبار ${seq}`, username, email, password: 'secret123' },
  });
  if (!res.ok()) throw new Error(`register failed: ${res.status()} ${await res.text()}`);
  const json = await res.json();
  return { token: json.token, user: json.user, email, username };
}

export async function grantTestPerks(request: APIRequestContext, account: TestAccount) {
  const res = await request.post('/api/test/fixtures/grant', {
    headers: { Authorization: `Bearer ${account.token}` },
    data: {},
  });
  if (!res.ok()) throw new Error(`fixture grant failed: ${res.status()} ${await res.text()}`);
  const json = await res.json();
  account.user = json.user;
  return json.user;
}

export async function installSession(page: Page, account: TestAccount) {
  await page.addInitScript(
    ({ token, user }) => {
      try {
        localStorage.setItem('al3ab_nahw_auth_token_v2', token);
        localStorage.setItem('al3ab_nahw_user_session_v3', JSON.stringify({ token, user }));
      } catch {
        // ignore
      }
    },
    { token: account.token, user: account.user }
  );
}

export const SHOTS_DIR = path.resolve('docs/e2e-screenshots');
export function ensureShotsDir() {
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
}
export function shotPath(name: string) {
  ensureShotsDir();
  return path.join(SHOTS_DIR, name);
}

export async function assertNoHorizontalOverflow(page: Page, label: string) {
  const metrics = await page.evaluate(() => ({
    innerWidth: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
  }));
  if (metrics.scrollWidth > metrics.innerWidth + 2 || metrics.bodyScrollWidth > metrics.innerWidth + 2) {
    throw new Error(`Horizontal overflow at ${label}: ${JSON.stringify(metrics)}`);
  }
  return metrics;
}

export const VIEWPORTS = [
  { name: '320', width: 320, height: 640 },
  { name: '360', width: 360, height: 740 },
  { name: '390', width: 390, height: 844 },
  { name: '430', width: 430, height: 932 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1366, height: 900 },
];
