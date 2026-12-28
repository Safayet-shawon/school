import { expect, test } from '@playwright/test';
import { choose, dialog, main, openAs } from './discipline-journey';
import { marksJourney, step } from './examinations-journey';
import { answerOf, openReady, ownRecords, setDemo, signInAs } from './helpers';

const bangla = 'ses_sub_annual_c9_bangla_2026-11-29';

test('marks go from the teacher to the controller to the principal', async ({ page }) => {
  test.setTimeout(150_000);
  await marksJourney(page);
});

test('marks can be entered with the keyboard alone', async ({ page, context }) => {
  await setDemo(context, { account: 'usr_nasrin' });
  await openReady(
    page,
    '/en/teacher/examinations/marks/mrk_exm_model_sub_model_c9_mathematics_c9-b',
  );
  const box = (row: number) => page.locator(`[data-cell="${row}-0"]`);
  await box(0).focus();
  await page.keyboard.type('12');
  await page.keyboard.press('Enter');
  await expect(box(1)).toBeFocused();
  await page.keyboard.type('a');
  await page.keyboard.press('ArrowDown');
  await expect(box(2)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(box(1)).toBeFocused();
  await expect(box(1)).toHaveValue(/^a$/i);
  // Leaving with unsaved marks asks first.
  await page.getByRole('link', { name: 'Back to the list' }).click();
  await expect(dialog(page).or(page.getByRole('alertdialog'))).toBeVisible();
});

test('an examination is set up and its schedule is published', async ({ page, context }) => {
  test.setTimeout(120_000);
  await setDemo(context, { account: 'usr_rafiq' });
  await openReady(page, '/en/examinations/exams/new');
  const form = main(page);
  await form.getByRole('button', { name: 'Save and make the schedule' }).click();
  await expect(form.locator('[aria-invalid=true]').first()).toBeVisible();
  await form.getByLabel('English').fill('Class test, winter');
  await form.getByLabel('Bangla').fill('শীতের শ্রেণি পরীক্ষা');
  await choose(page, 'Type', 'Class test');
  await form.getByLabel('First day').fill('2026-12-21');
  await form.getByLabel('Last day').fill('2026-12-23');
  await form.getByRole('checkbox', { name: 'Class 10, Section A' }).click();
  await form.getByLabel('Marks entry opens').fill('2026-12-21');
  await form.getByLabel('Marks entry ends').fill('2026-12-28');
  await form.getByRole('button', { name: 'Save and make the schedule' }).click();
  await expect(page).toHaveURL(/\/examinations\/exams\/exm_[^/]+\?tab=schedule/);

  await form.getByRole('button', { name: 'Add a sitting' }).click();
  await dialog(page).getByLabel('Starts at').fill('09:00');
  await dialog(page).getByLabel('Ends at').fill('10:00');
  await dialog(page)
    .getByRole('checkbox', { name: /Room 412/ })
    .click();
  await dialog(page).getByRole('button', { name: 'Put in the schedule' }).click();
  await expect(dialog(page)).toBeHidden();
  await form.getByRole('button', { name: 'Save draft' }).click();
  await expect(form.getByText('Not saved yet')).toHaveCount(0);
  await expect(form.getByText(/subjects have no sitting yet/)).toBeVisible();
});

test('a sitting on a holiday stops the schedule until it is moved', async ({ page, context }) => {
  await setDemo(context, { account: 'usr_rafiq' });
  await openReady(page, '/en/examinations/exams/exm_dec?tab=schedule');
  const publish = main(page).getByRole('button', { name: 'Publish schedule' });
  await expect(main(page).getByText(/closed on this day/)).toBeVisible();
  await expect(publish).toBeDisabled();
  await main(page)
    .getByRole('button', { name: /^Change ?: Bangla, Class 9/ })
    .click();
  await dialog(page).getByLabel('Day').fill('2026-12-15');
  await dialog(page).getByRole('button', { name: 'Put in the schedule' }).click();
  await expect(main(page).getByText(/closed on this day/)).toHaveCount(0);
  await main(page).getByRole('button', { name: 'Save draft' }).click();
  await expect(publish).toBeEnabled();
  await step(page, 'Publish schedule', 'Publish schedule');
  await expect(main(page).getByText('Scheduled', { exact: true })).toBeVisible();
});

test('the next step does not wait until a slow connection has read everything again', async ({
  page,
  context,
}) => {
  await setDemo(context, { account: 'usr_rafiq' });
  await openReady(page, '/en/examinations/exams/exm_dec?tab=schedule');
  let saved = false;
  await page.route('**/api/v1/examinations/**', async (route) => {
    if (route.request().method() === 'PUT') saved = true;
    if (route.request().method() === 'GET' && saved) {
      await new Promise((resolve) => setTimeout(resolve, 10_000));
    }
    await route.continue().catch(() => undefined);
  });
  await main(page)
    .getByRole('button', { name: /^Change ?: Bangla, Class 9/ })
    .click();
  await dialog(page).getByLabel('Day').fill('2026-12-15');
  await dialog(page).getByRole('button', { name: 'Put in the schedule' }).click();
  await main(page).getByRole('button', { name: 'Save draft' }).click();
  await step(page, 'Publish schedule', 'Publish schedule');
  await expect(main(page).getByText('Scheduled', { exact: true })).toBeVisible({ timeout: 5_000 });
});

test('results are published, corrected as a new version, and seen by the family', async ({
  page,
  context,
}) => {
  test.setTimeout(120_000);
  await ownRecords(page);
  await signInAs(context, 'usr_shirin');
  const seen = async () =>
    (
      await answerOf<{ examId: string; version: number }[]>(
        page,
        '/me/children/std_rajarbag_tahmid/results',
      )
    ).body.find(({ examId }) => examId === 'exm_oct')?.version;
  expect(await seen()).toBe(2);

  await openAs(page, 'usr_rafiq', '/en/examinations/results/exm_phy');
  await step(page, 'Publish results', 'Publish results');
  await expect(main(page).getByText(/^Version 1, published/)).toBeVisible();

  await openAs(page, 'usr_mahbub', '/en/leadership/examinations/corrections');
  await step(page, /^Approve/, 'Approve');
  await expect(main(page).getByText('Became version 3')).toBeVisible();
  await openReady(page, '/en/leadership/examinations/results/exm_oct?version=1');
  await expect(main(page).getByText('You are looking at an older version')).toBeVisible();

  await signInAs(context, 'usr_shirin');
  expect(await seen()).toBe(3);
  // A family reads its own results and nothing of the school's side.
  const school = await answerOf(page, '/examinations/results/exm_oct');
  expect(school.status).toBe(404);
  expect(JSON.stringify(school.body)).not.toContain('students');
});

test('a seat is changed with the keyboard and the plan is published again', async ({
  page,
  context,
}) => {
  await setDemo(context, { account: 'usr_rafiq' });
  await openReady(page, `/en/examinations/seating?examId=exm_annual&sessionId=${bangla}`);
  const seat = (row: number, column: number) =>
    page.locator(`[role=grid] [data-place="${row}-${column}"]`).first();
  // Who sits there. Before the colon, every place says where it is.
  const first = (await seat(1, 1).textContent())!.split(': ')[1]!;
  await seat(1, 1).focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowRight');
  await expect(seat(1, 2)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(seat(1, 2)).toContainText(first);
  await main(page).getByRole('button', { name: 'Save draft' }).click();
  await expect(main(page).getByText('Changed, not published')).toBeVisible();
  await step(page, 'Publish plan', 'Publish plan', 'Two students changed places');
  await expect(main(page).getByText('Published', { exact: true })).toBeVisible();
  await main(page).getByRole('button', { name: 'Print', exact: true }).click();
  await main(page).getByRole('button', { name: 'Attendance list' }).click();
  await expect(main(page).getByRole('columnheader', { name: 'Signature' }).first()).toBeVisible();
});

test('places are suggested for a sitting without a plan', async ({ page, context }) => {
  await setDemo(context, { account: 'usr_rafiq' });
  await openReady(
    page,
    '/en/examinations/seating?examId=exm_annual&sessionId=ses_sub_annual_c9_physics_2026-12-02',
  );
  await expect(main(page).getByText('21 students without a place')).toBeVisible();
  await main(page).getByRole('button', { name: 'Suggest places' }).click();
  await expect(main(page).getByText('21 of 21 students have a place')).toBeVisible();
});

test('a duty is assigned, published and seen by that teacher alone', async ({ page, context }) => {
  await setDemo(context, { account: 'usr_rafiq' });
  await openReady(page, '/en/examinations/invigilators?examId=exm_annual');
  await main(page)
    .getByRole('button', { name: /^Assign ?: Bangla, Room 412/ })
    .click();
  await dialog(page).getByRole('radio', { disabled: false }).first().click();
  await dialog(page).getByRole('button', { name: 'Assign', exact: true }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(main(page).getByText('13 places are still open')).toBeVisible();
  await step(page, 'Publish duties', 'Publish duties');
  await expect(main(page).getByText('All duties are published.')).toBeVisible();
  await openAs(page, 'usr_golam', '/en/teacher/examinations/duties');
  await expect(main(page).getByText('Room 307')).toBeVisible();
  await expect(main(page).getByText('Room 308')).toHaveCount(0);
});

test('admit cards are issued although a clearance review is open', async ({ page, context }) => {
  await setDemo(context, { account: 'usr_rafiq' });
  await openReady(page, '/en/examinations/admit-cards?examId=exm_annual');
  await step(page, 'Issue all that are missing', 'Issue all that are missing');
  await expect(main(page).getByRole('button', { name: 'Issue all that are missing' })).toHaveCount(
    0,
  );
  await openReady(page, '/en/examinations/admit-cards?examId=exm_annual&state=review');
  await expect(
    main(page).getByText('An open review does not stop the card.').first(),
  ).toBeVisible();
  await expect(main(page).getByText('Not issued yet')).toHaveCount(0);
  await main(page).getByRole('button', { name: 'Preview and print all' }).click();
  await expect(main(page).getByText('Admit card', { exact: true }).first()).toBeVisible();
  // What leaves the printer says nothing about clearance.
  await page.emulateMedia({ media: 'print' });
  await expect(main(page).getByText(/clearance/i)).toBeHidden();
});

test('question papers stay with their authors and reviewers', async ({ page, context }) => {
  await setDemo(context, { account: 'usr_nasrin' });
  await openReady(page, '/en/teacher/examinations/question-papers/qpr_1');
  await main(page).getByRole('button', { name: 'Preview and print' }).click();
  await expect(main(page).getByText('This opening was written down')).toBeVisible();
  for (const account of ['usr_golam', 'usr_tahmid', 'usr_shirin']) {
    await signInAs(context, account);
    const { status, body } = await answerOf(page, '/examinations/papers/qpr_1');
    expect([403, 404]).toContain(status);
    expect(JSON.stringify(body)).not.toContain('elements');
  }
});
