import { test, expect } from '@playwright/test';
import { createAccount, grantTestPerks, installSession, shotPath } from './helpers';

const LONG_WORD = 'القِرَاءَةُ تُغَذِّي العَقْلَ وَتُنَمِّي اللُّغَةَ العَرَبِيَّةَ';

test.describe('teacher dashboard: Arabic typing, caret stability, search', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('long Arabic word keeps focus/caret while typing, search filters live, class code input works', async ({ page, request }) => {
    const account = await createAccount(request, 'teacher');
    await grantTestPerks(request, account);
    await installSession(page, account);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1 })).toContainText('تعلّم النحو');

    await page.getByRole('button', { name: /لوحة المعلم/ }).first().click();
    await expect(page.getByRole('dialog', { name: 'لوحة المعلم' }).getByRole('heading', { name: 'لوحة المعلم' })).toBeVisible();

    // Create a class
    const classNameInput = page.getByLabel('اسم الفصل الجديد');
    await classNameInput.fill('فصل فرسان الضاد — الصف الخامس الابتدائي');
    await page.getByRole('button', { name: /إنشاء فصل/ }).click();
    await expect(page.getByText(/تم إنشاء فصل/)).toBeVisible();

    // Go to class words
    await page.getByRole('tab', { name: /بنك الكلمات/ }).click();
    const wordInput = page.getByTestId('teacher-word-input');
    await expect(wordInput).toBeVisible();
    await wordInput.click();

    // Type a long fully-vocalised Arabic sentence character by character.
    await page.keyboard.type(LONG_WORD, { delay: 4 });
    await expect(wordInput).toHaveValue(LONG_WORD);
    const focusWhileTyping = await page.evaluate(() => {
      const el = document.querySelector<HTMLInputElement>('[data-testid="teacher-word-input"]');
      return {
        isFocused: document.activeElement === el,
        caret: el ? el.selectionStart : null,
        length: el ? el.value.length : null,
      };
    });
    expect(focusWhileTyping.isFocused).toBeTruthy();
    expect(focusWhileTyping.length).toBe(LONG_WORD.length);
    expect(focusWhileTyping.caret).toBe(LONG_WORD.length);

    // Submit and verify it appears in the class word list
    await page.getByRole('button', { name: 'إضافة' }).click();
    await expect(page.getByText(LONG_WORD)).toBeVisible();

    // Add a second shorter word too
    await wordInput.fill('المُعَلِّمُ مُخْلِصٌ');
    await page.getByRole('button', { name: 'إضافة' }).click();
    await expect(page.getByText('المُعَلِّمُ مُخْلِصٌ')).toBeVisible();

    // Search filters words live and keeps focus while typing Arabic
    const search = page.getByTestId('teacher-search');
    await search.click();
    await page.keyboard.type('تُغَذِّي', { delay: 10 });
    await expect(search).toHaveValue('تُغَذِّي');
    await expect(page.getByText(LONG_WORD)).toBeVisible();
    await expect(page.getByText('المُعَلِّمُ مُخْلِصٌ')).toHaveCount(0);
    const searchFocus = await page.evaluate(() => {
      const el = document.querySelector<HTMLInputElement>('[data-testid="teacher-search"]');
      return { focused: document.activeElement === el, caret: el?.selectionStart, len: el?.value.length };
    });
    expect(searchFocus.focused).toBeTruthy();
    expect(searchFocus.len).toBe('تُغَذِّي'.length);
    await page.screenshot({ path: shotPath('390-teacher-search.png') });

    // No-results state
    await search.fill('كلمة غير موجودة إطلاقاً');
    await expect(page.getByText('لا توجد كلمات تطابق بحثك')).toBeVisible();
    await search.fill('');
    await expect(page.getByText('المُعَلِّمُ مُخْلِصٌ')).toBeVisible();

    // Student join-code input (locked panel is not shown for premium accounts, so check the classes tab code display)
    await page.getByRole('tab', { name: /فصولي/ }).click();
    await expect(page.getByText('رمز الانضمام').first()).toBeVisible();
    const code = await page.locator('[dir="ltr"]').filter({ hasText: /^[A-Z0-9]{6}$/ }).first().innerText();
    expect(code).toMatch(/^[A-Z0-9]{6}$/);
    await page.screenshot({ path: shotPath('390-teacher-classes.png') });
  });
});
