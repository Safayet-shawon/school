import { expect, type Page } from '@playwright/test';
import { dialog, main, openAs } from './discipline-journey';
import { answerOf } from './helpers';

/** Mathematics of Class 9, Section B, in the model test. Its teacher has not begun yet. */
export const openRegister = 'mrk_exm_model_sub_model_c9_mathematics_c9-b';

/** Presses a step, gives a reason where one is wanted, and waits until the step is done. */
export async function step(page: Page, name: string | RegExp, confirm: string, reason?: string) {
  const question = dialog(page).or(page.getByRole('alertdialog'));
  await main(page).getByRole('button', { name }).first().click();
  await expect(question).toBeVisible();
  if (reason) await question.getByRole('textbox').fill(reason);
  await question.getByRole('button', { name: confirm, exact: true }).click();
  await expect(question).toBeHidden();
}

const stateOf = async (page: Page) =>
  (await answerOf<{ summary: { state: string } }>(page, `/examinations/marks/${openRegister}`)).body
    .summary.state;

/** The marks of one class from the first number to the approval, each step by whose turn it is. */
export async function marksJourney(page: Page) {
  page.setDefaultTimeout(20_000);
  await openAs(page, 'usr_nasrin', `/en/teacher/examinations/marks/${openRegister}`);
  const boxes = main(page).locator('input[data-cell]');
  const count = await boxes.count();
  expect(count).toBeGreaterThan(10);

  // Too much is pointed out beside the box, and nothing is saved until it is right.
  await boxes.first().fill('999');
  await expect(boxes.first()).toHaveAttribute('aria-invalid', 'true');
  await expect(main(page).getByRole('button', { name: 'Save draft' })).toBeDisabled();
  await boxes.first().fill('20');

  // A draft may be unfinished. An empty box stays empty and never becomes a zero.
  await main(page).getByRole('button', { name: 'Save draft' }).click();
  await expect(main(page).getByText('Everything is saved')).toBeVisible();
  await page.reload();
  await expect(boxes.first()).toHaveValue('20');
  await expect(boxes.last()).toHaveValue('');

  // Handing in is only possible once every student is complete.
  await main(page).getByRole('button', { name: 'Review and hand in' }).click();
  await expect(main(page).getByText('Not ready to hand in')).toBeVisible();
  await expect(dialog(page)).toBeHidden();
  for (let index = 0; index < count; index += 1) await boxes.nth(index).fill('15');
  await main(page)
    .getByRole('button', { name: /^Absent ?: / })
    .last()
    .click();
  await main(page).getByRole('button', { name: 'Review and hand in' }).click();
  await dialog(page).getByRole('button', { name: 'Hand in', exact: true }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(main(page).getByText('Handed in', { exact: true })).toBeVisible();
  await expect(boxes).toHaveCount(0);
  expect(await stateOf(page)).toBe('submitted');

  // The controller checks. Whoever entered the marks cannot, although that is their role too.
  await openAs(page, 'usr_nasrin', `/en/examinations/marks/${openRegister}`);
  await expect(main(page).getByRole('button', { name: 'Confirm the check' })).toHaveCount(0);
  await openAs(page, 'usr_rafiq', `/en/examinations/marks/${openRegister}`);
  await step(page, 'Confirm the check', 'Confirm the check');
  expect(await stateOf(page)).toBe('verified');
  await expect(main(page).getByRole('button', { name: 'Approve marks' })).toHaveCount(0);

  // The principal approves on the list of what waits for them.
  await openAs(page, 'usr_mahbub', '/en/leadership/examinations/approvals');
  await openAs(page, 'usr_mahbub', `/en/leadership/examinations/marks/${openRegister}`);
  await step(page, 'Approve marks', 'Approve marks');
  expect(await stateOf(page)).toBe('approved');
}
