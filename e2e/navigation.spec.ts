import { test, expect } from '@playwright/test';
import { createAccount, installSession, assertNoHorizontalOverflow, shotPath, VIEWPORTS } from './helpers';

for (const vp of VIEWPORTS) {
  test.describe(`viewport ${vp.name} (${vp.width}x${vp.height})`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test('home, matches, rules, cards, shop render in RTL with no horizontal overflow', async ({ page, request }) => {
      const account = await createAccount(request, `nav_${vp.name}`);
      await installSession(page, account);
      await page.goto('/', { waitUntil: 'domcontentloaded' });

      await expect(page.getByRole('heading', { level: 1 })).toContainText('تعلّم النحو');
      await assertNoHorizontalOverflow(page, `${vp.name} home`);
      await page.screenshot({ path: shotPath(`${vp.name}-home.png`), fullPage: false });

      const nav = page.getByRole('navigation', { name: 'التنقل الرئيسي' });
      await expect(nav).toBeVisible();

      // Matches screen
      await nav.getByRole('button', { name: 'المباريات' }).click();
      await expect(page.getByRole('heading', { name: 'اختر المباراة' })).toBeVisible();
      await assertNoHorizontalOverflow(page, `${vp.name} matches`);
      await page.screenshot({ path: shotPath(`${vp.name}-matches.png`), fullPage: false });

      // Rules / learning screen
      await nav.getByRole('button', { name: 'القواعد' }).click();
      await expect(page.getByText('دليل اللعب ومسار التعلّم')).toBeVisible();
      await assertNoHorizontalOverflow(page, `${vp.name} learn`);
      await page.screenshot({ path: shotPath(`${vp.name}-learn.png`), fullPage: false });

      // Cards screen: official artwork must load and no image may be broken
      await nav.getByRole('button', { name: 'البطاقات' }).click();
      await expect(page.getByRole('heading', { name: 'بنك البطاقات' })).toBeVisible();
      await page.waitForTimeout(300);
      const cardStats = await page.evaluate(() => {
        const imgs = Array.from(document.querySelectorAll<HTMLImageElement>('.playing-card img'));
        return {
          total: imgs.length,
          official: imgs.filter((i) => i.src.includes('/assets/cards/official/')).length,
          broken: imgs.filter((i) => i.complete && i.naturalWidth === 0).length,
          loadedOfficial: imgs.filter((i) => i.src.includes('/assets/cards/official/') && i.complete && i.naturalWidth > 0).length,
        };
      });
      expect(cardStats.total).toBeGreaterThanOrEqual(5);
      expect(cardStats.official).toBeGreaterThanOrEqual(5);
      expect(cardStats.broken).toBe(0);
      expect(cardStats.loadedOfficial).toBeGreaterThanOrEqual(5);
      await assertNoHorizontalOverflow(page, `${vp.name} cards`);
      await page.screenshot({ path: shotPath(`${vp.name}-cards.png`), fullPage: false });

      // Special jokers tab
      await page.getByRole('tab', { name: /الملك والوزير/ }).click();
      await expect(page.getByText('الجوكر الذهبي (الملك)')).toBeVisible();
      await expect(page.getByText('الجوكران الفضيان (الوزير)')).toBeVisible();
      await page.waitForFunction(() => {
        const imgs = Array.from(document.querySelectorAll<HTMLImageElement>('.playing-card.official-card img'));
        return imgs.length >= 2 && imgs.every((i) => i.complete && i.naturalWidth > 0);
      }, null, { timeout: 10000 }).catch(() => {});
      const jokerImages = await page.evaluate(() => {
        const imgs = Array.from(document.querySelectorAll<HTMLImageElement>('.playing-card.official-card img'));
        return imgs.map((i) => ({ src: i.getAttribute('src'), loaded: i.complete && i.naturalWidth > 0 }));
      });
      expect(jokerImages.some((i) => i.src?.includes('p2-r4c3') && i.loaded)).toBeTruthy();
      expect(jokerImages.some((i) => i.src?.includes('p2-r4c4') && i.loaded)).toBeTruthy();
      await page.screenshot({ path: shotPath(`${vp.name}-cards-special.png`), fullPage: false });

      // Shop screen
      await nav.getByRole('button', { name: 'المتجر' }).click();
      await expect(page.getByRole('heading', { name: 'متجر العب نحو' })).toBeVisible();
      await expect(page.getByText('الوضع التجريبي').first()).toBeVisible();
      await assertNoHorizontalOverflow(page, `${vp.name} shop`);
      await page.screenshot({ path: shotPath(`${vp.name}-shop.png`), fullPage: false });

      // Back home
      await nav.getByRole('button', { name: 'الرئيسية' }).click();
      await expect(page.getByRole('heading', { level: 1 })).toContainText('تعلّم النحو');
    });
  });
}
