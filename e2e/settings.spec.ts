import { test, expect } from '@playwright/test';
import { createAccount, grantTestPerks, installSession, shotPath } from './helpers';

test.describe('appearance settings: dark mode, color-blind mode, card themes', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('toggles apply immediately, persist after reload, and card themes are tied to the account', async ({ page, request }) => {
    const account = await createAccount(request, 'settings');
    await grantTestPerks(request, account); // unlocks skin_modern/skin_cosmic + premium for this local test account
    await installSession(page, account);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1 })).toContainText('تعلّم النحو');

    const openSettings = async () => {
      await page.getByRole('button', { name: 'الإعدادات' }).first().click();
      await expect(page.getByRole('heading', { name: 'الإعدادات' })).toBeVisible();
    };
    const closeSettings = async () => {
      await page.getByRole('button', { name: 'إغلاق' }).click();
      await expect(page.getByRole('heading', { name: 'الإعدادات' })).toBeHidden();
    };

    // --- Dark mode ---
    await openSettings();
    await page.getByRole('switch', { name: 'الوضع الداكن' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-dark-mode', 'true');
    await page.screenshot({ path: shotPath('390-settings-dark.png') });
    await closeSettings();
    const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(darkBg).not.toBe('rgb(250, 246, 239)');
    // Official cards must keep their white/paper look in dark mode.
    await page.getByRole('navigation', { name: 'التنقل الرئيسي' }).getByRole('button', { name: 'البطاقات' }).click();
    await expect(page.getByRole('heading', { name: 'بنك البطاقات' })).toBeVisible();
    await page.waitForTimeout(300);
    const darkCard = await page.evaluate(() => {
      const card = document.querySelector<HTMLElement>('.playing-card.official-card');
      const img = card?.querySelector<HTMLImageElement>('.official-card-face');
      return {
        exists: !!card,
        cardBg: card ? getComputedStyle(card).backgroundColor : null,
        imgLoaded: !!(img && img.complete && img.naturalWidth > 0),
      };
    });
    expect(darkCard.exists).toBeTruthy();
    expect(darkCard.imgLoaded).toBeTruthy();
    await page.screenshot({ path: shotPath('390-cards-dark.png'), fullPage: false });

    // Reload: dark mode persisted from localStorage.
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('html')).toHaveAttribute('data-dark-mode', 'true');

    // --- Color-blind mode ---
    await page.getByRole('button', { name: 'الإعدادات' }).first().click();
    await page.getByRole('switch', { name: 'وضع عمى الألوان' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-color-blind-mode', 'true');
    await page.getByRole('button', { name: 'إغلاق' }).click();
    await page.getByRole('navigation', { name: 'التنقل الرئيسي' }).getByRole('button', { name: 'البطاقات' }).click();
    await expect(page.getByRole('heading', { name: 'بنك البطاقات' })).toBeVisible();
    await page.getByRole('tab', { name: /بطاقات الأشكال/ }).click();
    const markers = await page.locator('.card-cb-marker').evaluateAll((els) =>
      els.map((el) => ({ text: el.textContent || '', display: getComputedStyle(el).display }))
    );
    expect(markers.length).toBeGreaterThanOrEqual(5);
    expect(markers.filter((m) => m.display !== 'none').length).toBeGreaterThanOrEqual(5);
    expect(markers.some((m) => m.text.includes('اسم'))).toBeTruthy();
    expect(markers.some((m) => m.text.includes('فعل'))).toBeTruthy();
    await page.screenshot({ path: shotPath('390-cards-dark-colorblind.png'), fullPage: false });

    // --- Card themes: previews + account persistence ---
    const nav = page.getByRole('navigation', { name: 'التنقل الرئيسي' });
    await nav.getByRole('button', { name: 'الرئيسية' }).click();
    await page.getByRole('button', { name: 'الإعدادات' }).first().click();
    await expect(page.getByRole('img', { name: 'معاينة ثيم كلاسيكي' })).toBeVisible();
    await expect(page.getByRole('img', { name: 'معاينة ثيم عصري' })).toBeVisible();
    await expect(page.getByRole('img', { name: 'معاينة ثيم مجري' })).toBeVisible();

    // modern
    await page.getByRole('button', { name: /عصري/ }).click();
    await expect(page.locator('html')).toHaveAttribute('data-card-theme', 'modern');
    await expect(page.getByText('تم تفعيل ثيم «عصري» وحفظه في حسابك.')).toBeVisible();
    await page.screenshot({ path: shotPath('390-settings-theme-modern.png') });

    // cosmic
    await page.getByRole('button', { name: /مجري/ }).click();
    await expect(page.locator('html')).toHaveAttribute('data-card-theme', 'cosmic');
    await expect(page.getByText('تم تفعيل ثيم «مجري» وحفظه في حسابك.')).toBeVisible();
    await page.screenshot({ path: shotPath('390-settings-theme-cosmic.png') });
    await closeSettings();

    // reload: theme restored from account profile.selectedCardBack (not only local storage)
    await page.evaluate(() => {
      const raw = localStorage.getItem('al3ab_nahw_settings_v4');
      if (raw) {
        const s = JSON.parse(raw);
        s.cardTheme = 'classic';
        localStorage.setItem('al3ab_nahw_settings_v4', JSON.stringify(s));
      }
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('html')).toHaveAttribute('data-card-theme', 'cosmic');

    // front faces of official cards stay unchanged across themes
    await nav.getByRole('button', { name: 'البطاقات' }).click();
    await expect(page.getByRole('heading', { name: 'بنك البطاقات' })).toBeVisible();
    const face = await page.evaluate(() => {
      const img = document.querySelector<HTMLImageElement>('.playing-card.official-card .official-card-face');
      return { src: img?.getAttribute('src'), loaded: !!(img && img.complete && img.naturalWidth > 0) };
    });
    expect(face.src).toContain('/assets/cards/official/');
    expect(face.loaded).toBeTruthy();
    await page.screenshot({ path: shotPath('390-cards-cosmic-theme.png') });

    // classic is always owned and restores the paper official back
    await nav.getByRole('button', { name: 'الرئيسية' }).click();
    await page.getByRole('button', { name: 'الإعدادات' }).first().click();
    await page.getByRole('button', { name: /كلاسيكي/ }).click();
    await expect(page.locator('html')).toHaveAttribute('data-card-theme', 'classic');
    await expect(page.getByText('تم تفعيل ثيم «كلاسيكي» وحفظه في حسابك.')).toBeVisible();
  });
});
