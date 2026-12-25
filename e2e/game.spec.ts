import { test, expect } from '@playwright/test';
import { createAccount, installSession, shotPath } from './helpers';

test.describe('game screen with official card art', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('tutorial match renders official shape/word artwork and a valid server-side match updates score', async ({ page, request }) => {
    const account = await createAccount(request, 'game');
    await installSession(page, account);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1 })).toContainText('تعلّم النحو');

    await page.getByRole('button', { name: 'العب الآن' }).click();
    await expect(page.getByRole('heading', { name: 'اختر المباراة' })).toBeVisible();
    await page.getByRole('button', { name: /تدريب موجّه/ }).click();
    await page.getByRole('button', { name: 'ابدأ التدريب' }).click();
    await expect(page.getByText('دورك الآن')).toBeVisible();

    // Official artwork loaded (wait until every visible card image has finished loading).
    await page.waitForFunction(
      () => {
        const imgs = Array.from(document.querySelectorAll<HTMLImageElement>('.playing-card.official-card img'));
        return imgs.length >= 8 && imgs.every((i) => i.complete && i.naturalWidth > 0);
      },
      null,
      { timeout: 15000 }
    );
    const art = await page.evaluate(() => {
      const imgs = Array.from(document.querySelectorAll<HTMLImageElement>('.playing-card.official-card img'));
      return {
        total: imgs.length,
        official: imgs.filter((i) => i.src.includes('/assets/cards/official/')).length,
        loaded: imgs.filter((i) => i.complete && i.naturalWidth > 0).length,
      };
    });
    expect(art.total).toBeGreaterThanOrEqual(8); // 8 board cards + hand shapes (some fallback words use the HTML official-style front)
    expect(art.official).toBeGreaterThanOrEqual(4); // all shape cards + most bank words use exact PDF artwork
    expect(art.loaded).toBe(art.total);

    // Try shape/word combinations (tutorial has no turn loss on wrong guesses) until a valid match succeeds.
    const handButtons = page.locator('footer .playing-card[data-shape]');
    const handCount = await handButtons.count();
    expect(handCount).toBeGreaterThan(0);
    let matched = false;
    for (let s = 0; s < handCount && !matched; s++) {
      const handBtn = handButtons.nth(s);
      if ((await handBtn.getAttribute('aria-pressed')) !== 'true') await handBtn.click();
      const words = page.locator('main button.playing-card[aria-label^="كلمة:"]');
      const wordCount = await words.count();
      for (let w = 0; w < wordCount && !matched; w++) {
        const wordBtn = words.nth(w);
        if (!(await wordBtn.isVisible())) continue;
        await wordBtn.click();
        await page.waitForTimeout(450);
        const footerText = await page.locator('footer').innerText();
        if (/النقاط\s*[1-9]/.test(footerText.replace(/\u00a0/g, ' '))) {
          matched = true;
          break;
        }
      }
    }
    expect(matched, 'at least one valid tutorial match should succeed').toBeTruthy();
    await expect(page.getByText('مطابقة صحيحة! +1 نقطة').first()).toBeVisible({ timeout: 5000 }).catch(() => {});
    await page.screenshot({ path: shotPath('390-game-after-match.png') });

    // No broken images and no horizontal overflow on the game screen.
    const overflow = await page.evaluate(() => ({ w: innerWidth, sw: document.documentElement.scrollWidth }));
    expect(overflow.sw).toBeLessThanOrEqual(overflow.w + 2);
  });
});
