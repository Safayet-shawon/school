import { expect, test } from '@playwright/test';
import { marksJourney, openRegister } from './examinations-journey';
import { horizontalOverflow, openReady, setDemo } from './helpers';

test('marks are entered, checked and approved on a phone', async ({ page }) => {
  test.setTimeout(150_000);
  await marksJourney(page);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});

test('a mark and an absence are entered with one thumb, in Bangla', async ({ page, context }) => {
  await setDemo(context, { account: 'usr_nasrin' });
  await openReady(page, `/bn/teacher/examinations/marks/${openRegister}`);
  const boxes = page.locator('input[data-cell]');
  // Bangla digits count as well as Latin ones.
  await boxes.first().fill('১৮');
  await expect(boxes.first()).not.toHaveAttribute('aria-invalid', 'true');
  await page.getByRole('button', { name: 'অনুপস্থিত', exact: true }).nth(1).tap();
  await page.getByRole('button', { name: 'খসড়া সংরক্ষণ' }).tap();
  await expect(page.getByText('সব সংরক্ষণ হয়েছে')).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});

for (const [path, account] of [
  ['/examinations', 'usr_rafiq'],
  ['/examinations/exams/new', 'usr_rafiq'],
  ['/examinations/exams/exm_dec?tab=schedule', 'usr_rafiq'],
  ['/examinations/seating?examId=exm_annual', 'usr_rafiq'],
  ['/examinations/invigilators?examId=exm_annual', 'usr_rafiq'],
  ['/examinations/admit-cards?examId=exm_annual', 'usr_rafiq'],
  ['/examinations/results/exm_oct', 'usr_rafiq'],
  [`/teacher/examinations/marks/${openRegister}`, 'usr_nasrin'],
  ['/teacher/examinations/question-papers/qpr_1', 'usr_nasrin'],
  ['/teacher/examinations/questions', 'usr_nasrin'],
  ['/leadership/examinations/corrections', 'usr_mahbub'],
]) {
  test(`every control on ${path} is at least 44px tall`, async ({ page, context }) => {
    await setDemo(context, { account });
    await openReady(page, `/en${path}`);
    const small = await page
      // The whole line of a checkbox can be pressed, so its box may be smaller.
      .locator('header button, main button:not([role=checkbox]), nav a, nav button')
      .evaluateAll((nodes) =>
        nodes
          .map((node) => ({ height: node.getBoundingClientRect().height, name: node.textContent }))
          .filter(({ height }) => height > 0 && height < 43.99)
          .map(({ height, name }) => `${name}: ${height}`),
      );
    expect(small).toEqual([]);
  });
}
