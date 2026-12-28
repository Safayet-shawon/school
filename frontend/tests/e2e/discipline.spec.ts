import { expect, test } from '@playwright/test';
import {
  choose,
  dialog,
  main,
  nextClass,
  openAs,
  reportIncident,
  wholeJourney,
} from './discipline-journey';
import { answerOf, openReady, ownRecords, setDemo, totalOf } from './helpers';

test('a case goes from the report of a teacher to the decision of the principal', async ({
  page,
}) => {
  test.setTimeout(150_000);
  await wholeJourney(page);
  await openAs(page, 'usr_farhana', '/en/admin/students/std_rajarbag_tahmid?tab=discipline');
  await expect(main(page).getByText('DC-2026-0011')).toBeVisible();
});

test('a report names what is missing, and is kept from being lost', async ({ page, context }) => {
  await setDemo(context, { account: 'usr_sadia' });
  await openReady(page, `/en/teacher/discipline/new`);
  await main(page).getByRole('button', { name: 'Report an incident' }).click();
  await expect(page.getByRole('combobox', { name: 'Section and subject' })).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await main(page).getByLabel('Description and reason').fill('Something I want to keep.');
  await main(page).getByRole('link', { name: 'Cancel' }).click();
  await expect(page.getByRole('alertdialog').or(dialog(page))).toBeVisible();
  await expect(page).toHaveURL(/discipline\/new/);
});

test('a lost answer is sent again without a second incident', async ({ page, context }) => {
  await setDemo(context, { account: 'usr_sadia' });
  await openReady(page, '/en/teacher/discipline/new');
  const before = await totalOf(page, '/discipline/cases');
  let lost = false;
  await page.route(/\/discipline\/incidents$/, async (route) => {
    if (lost) return route.continue();
    lost = true;
    await route.fetch();
    return route.abort('connectionreset');
  });
  await reportIncident(page, 'Sent twice, recorded once.').catch(() => null);
  await main(page).getByRole('button', { name: 'Report an incident' }).click();
  await expect(page).toHaveURL(/\/teacher\/discipline\/dcs_/);
  expect(await totalOf(page, '/discipline/cases')).toBe(before + 1);
});

test('the class page has the work of its lesson, and the keyboard is enough', async ({
  page,
  context,
}) => {
  await setDemo(context, { account: 'usr_nasrin' });
  await openReady(page, `/en/teacher/classroom/${nextClass}`);
  const open = main(page).getByRole('button', { name: 'Review the work' });
  await open.focus();
  await page.keyboard.press('Enter');
  const first = dialog(page).getByRole('radio').first();
  await first.focus();
  await page.keyboard.press('Space');
  await expect(first).toBeChecked();
  await dialog(page).getByRole('button', { name: 'Save review' }).press('Enter');
  await expect(dialog(page)).toBeHidden();
  await expect(open).toHaveCount(0);
});

test('a case that changed elsewhere is never overwritten', async ({ page, context }) => {
  await setDemo(context, { account: 'usr_nasrin' });
  await openReady(page, '/en/teacher/discipline/dcs_rajarbag_0005');
  await main(page).getByRole('button', { name: 'Record a review' }).click();
  const { body } = await answerOf<{ summary: { version: number } }>(
    page,
    '/discipline/cases/dcs_rajarbag_0005',
  );
  const other = await page.request.post('/api/v1/discipline/cases/dcs_rajarbag_0005/reviews', {
    data: {
      version: body.summary.version,
      submissionKey: 'from-another-window',
      note: 'Seen in another window.',
      reviewBy: '2026-11-18',
    },
  });
  expect(other.status()).toBe(200);
  await dialog(page).getByLabel('Assessment').fill('My own words.');
  await dialog(page).getByLabel('Look again by').fill('2026-11-18');
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await expect(dialog(page).getByRole('alert')).toBeVisible();
  await expect(dialog(page).getByLabel('Assessment')).toHaveValue('My own words.');
});

test('other people reach none of it', async ({ page, context }) => {
  await ownRecords(page);
  for (const [account, path] of [
    ['usr_tahmid', '/en/teacher/discipline'],
    ['usr_shirin', '/en/teacher/discipline/dcs_rajarbag_0005'],
    ['usr_nasrin', '/en/leadership/discipline'],
    ['usr_nurjahan', '/en/admin/discipline'],
  ]) {
    await page.goto('about:blank');
    await setDemo(context, { account });
    await page.goto(path!);
    await expect(page.getByText('Samia Karim')).toHaveCount(0);
    await expect(main(page).getByRole('button', { name: 'Record a review' })).toHaveCount(0);
  }
  // Of another shift: it does not exist for her.
  await openAs(page, 'usr_nurjahan', '/en/leadership/discipline');
  expect((await answerOf(page, '/discipline/cases/dcs_rajarbag_0010')).status).toBe(404);
});

test('the reports count what is recorded, and can be downloaded', async ({ page, context }) => {
  await setDemo(context, { account: 'usr_nurjahan' });
  await openReady(page, '/en/leadership/discipline/reports');
  const { body } = await answerOf<{ incidents: number }>(
    page,
    '/discipline/reports?from=2026-11-01&to=2026-11-30',
  );
  await expect(main(page).getByText(String(body.incidents), { exact: true }).first()).toBeVisible();
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    main(page).getByRole('button', { name: 'Download cases' }).click(),
  ]);
  expect(file.suggestedFilename()).toMatch(/\.csv$/);
});

test('clearance is a decision of a person, never a result of the level', async ({
  page,
  context,
}) => {
  await setDemo(context, { account: 'usr_mahbub' });
  await openReady(page, '/en/leadership/discipline/clearance');
  const row = main(page).getByRole('listitem').filter({ hasText: 'Farzana Majumder' });
  await expect(row.getByText('Review required')).toBeVisible();
  await row.getByRole('button', { name: 'Start review' }).click();
  await page.getByRole('alertdialog').getByRole('textbox').fill('We look at the plan first.');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Start review' }).click();
  await expect(row.getByText('Decision pending')).toBeVisible();
  // The policy is a sample, so nobody can restrict anything.
  await expect(row.getByRole('button', { name: 'Restrict' })).toHaveCount(0);
});

test('the filters of the cases stay in the address', async ({ page, context }) => {
  await setDemo(context, { account: 'usr_farhana' });
  await openReady(page, '/en/admin/discipline');
  await choose(page, 'Level', 'Level 4');
  await expect(main(page).getByText('Farzana Majumder')).toBeVisible();
  await expect(main(page).getByText('Samia Karim')).toHaveCount(0);
  await page.reload();
  await expect(main(page).getByText('Farzana Majumder')).toBeVisible();
  await expect(main(page).getByText('Samia Karim')).toHaveCount(0);
});
