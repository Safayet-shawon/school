import { expect, test } from '@playwright/test';
import { draftLabel, openDraft, planPaper } from './ai-journey';
import { main, openAs } from './discipline-journey';
import { horizontalOverflow, openReady, tablesTooWide } from './helpers';

test.describe.configure({ timeout: 120_000 });

test('a paper is planned and corrected on a phone', async ({ page }) => {
  page.setDefaultTimeout(20_000);
  await openAs(page, 'usr_nasrin', '/en/teacher/ai/questions');
  await planPaper(page, { official: false });
  await main(page).getByRole('button', { name: 'Write the draft' }).tap();
  const id = await openDraft(page);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  await main(page)
    .getByRole('button', { name: /^Edit ?: / })
    .first()
    .tap();
  await main(page).getByLabel('Question text').fill('Which number is even?');
  await main(page).getByRole('button', { name: 'Close this question' }).tap();
  await main(page).getByRole('button', { name: 'Save changes' }).tap();
  await expect(main(page).getByText('Edited by you')).toBeVisible();

  // The print preview and the Bangla page fit the narrowest phone too.
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of [
    `/en/teacher/ai/questions/${id}`,
    `/bn/teacher/ai/questions/${id}`,
    `/en/teacher/ai/questions/${id}/print`,
  ]) {
    await openReady(page, path);
    expect(await horizontalOverflow(page), path).toBeLessThanOrEqual(0);
  }
  await expect(main(page).getByText(draftLabel).first()).toBeVisible();
});

test('the pages fit a phone in both languages', async ({ page }) => {
  for (const [account, paths] of [
    ['usr_nasrin', ['', '/questions', '/lesson-plans', '/insights', '/support', '/reports']],
    ['usr_mahbub', ['', '/assistant', '/usage', '/drafts', '/history']],
  ] as const) {
    const area = account === 'usr_nasrin' ? 'teacher' : 'leadership';
    for (const path of paths) {
      for (const locale of ['en', 'bn']) {
        await openAs(page, account, `/${locale}/${area}/ai${path}`);
        expect(await horizontalOverflow(page), `${locale} ${path}`).toBeLessThanOrEqual(0);
        expect(await tablesTooWide(page)).toEqual([]);
      }
    }
  }
});

test('the assistant is used on a phone with less motion', async ({ page }) => {
  page.setDefaultTimeout(20_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openAs(page, 'usr_mahbub', '/en/leadership/ai/assistant');
  await main(page).getByRole('button', { name: 'Show academic performance by class' }).tap();
  await expect(page).toHaveURL(/assistant\/aic_/);
  await expect(main(page).getByText(/^Based on$/)).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});
