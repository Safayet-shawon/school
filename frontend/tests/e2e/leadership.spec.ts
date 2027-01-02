import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { confirm } from './ai-journey';
import { choose, dialog, main, openAs } from './discipline-journey';
import { answerOf, openReady, tablesTooWide } from './helpers';

test.describe.configure({ timeout: 120_000 });
test.beforeEach(({ page }) => page.setDefaultTimeout(20_000));

/** A question with consequences is an alert dialog, other ones are a plain one. */
const asked = (page: Page) => dialog(page).or(page.getByRole('alertdialog'));
const list = (path: string) => `/en/leadership/${path}`;

test('the principal goes from the overview to the records behind a figure', async ({ page }) => {
  await openAs(page, 'usr_mahbub', '/en/leadership');
  const attention = page.getByRole('region', { name: 'Needs attention' });
  await expect(attention.getByText('Overdue now')).toBeVisible();
  await expect(main(page).getByRole('img', { name: /^Chart of Attendance/ })).toBeVisible();

  await main(page)
    .getByRole('radio', { name: 'Week' })
    .or(main(page).getByRole('button', { name: 'Week' }))
    .first()
    .click();
  await expect(page).toHaveURL(/period=week/);
  await main(page)
    .getByRole('link', { name: /^Full report ?: Finance/ })
    .click();
  // The report opens with the same week.
  await expect(page).toHaveURL(/analytics\?.*(?=.*area=finance)(?=.*period=week).*/);
  await expect(main(page).getByRole('tab', { name: 'Finance' })).toHaveAttribute(
    'aria-selected',
    'true',
  );

  await openReady(page, '/en/leadership');
  await attention.getByRole('link', { name: /Mark registers not approved/ }).click();
  await expect(page).toHaveURL(/examinations\/approvals/);
});

test('a report is read as a table, for days of ones own, and saved', async ({ page }) => {
  await openAs(page, 'usr_mahbub', list('analytics?area=attendance'));
  await main(page).getByRole('button', { name: 'Show as table' }).click();
  await expect(main(page).getByRole('table', { name: 'Attendance over time' })).toBeVisible();
  await openReady(
    page,
    list('analytics?area=attendance&period=custom&from=2026-11-08&to=2026-11-12'),
  );
  await expect(main(page).getByText('95', { exact: false }).first()).toBeVisible();
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    main(page).getByRole('button', { name: 'Save as CSV' }).click(),
  ]);
  expect(file.suggestedFilename()).toBe('attendance-2026-11-08-2026-11-12.csv');
  expect(await readFile(await file.path(), 'utf8')).toContain('Attendance');

  // Days that cannot be counted are explained, not asked for.
  await openReady(
    page,
    list('analytics?area=attendance&period=custom&from=2026-11-12&to=2026-11-08'),
  );
  await expect(main(page).getByText(/Choose a first and a last day/)).toBeVisible();
  for (const area of ['academic', 'discipline', 'finance', 'inventory', 'staff']) {
    await openReady(page, list(`analytics?area=${area}`));
    expect(await tablesTooWide(page), area).toEqual([]);
  }
});

test('a decision in the approval centre reaches the record itself', async ({ page }) => {
  await openAs(page, 'usr_mahbub', list('approval-centre?domain=finance'));
  const request = main(page).getByRole('article').filter({ hasText: 'Refund' }).first();
  const name = (await request.getByRole('heading').textContent())!;
  await request.getByRole('button', { name: /^Details and history/ }).click();
  await expect(dialog(page).getByRole('heading', { name: 'History' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();

  await request.getByRole('button', { name: /^Reject ?:/ }).click();
  const send = asked(page).getByRole('button', { name: 'Reject', exact: true });
  await send.click();
  // Nobody is turned down without a reason.
  await expect(asked(page)).toBeVisible();
  await asked(page).getByRole('textbox').fill('The receipt is missing.');
  await send.click();
  await expect(asked(page)).toBeHidden();
  await expect(main(page).getByRole('article').filter({ hasText: 'Refund' })).toHaveCount(0);

  await openReady(page, list('approval-centre?domain=finance&state=rejected'));
  const decided = main(page).getByRole('article').filter({ hasText: name });
  await expect(decided.getByText(/The receipt is missing\./)).toBeVisible();
  const { body } = await answerOf<{ refunds: { status: string; decision?: object }[] }>(
    page,
    '/finance/approvals',
  );
  expect(JSON.stringify(body)).not.toContain('The receipt is missing.');
});

test('a request that was decided elsewhere says so', async ({ page }) => {
  await openAs(page, 'usr_mahbub', list('approval-centre?domain=attendance'));
  await main(page)
    .getByRole('button', { name: /^Approve ?:/ })
    .click();
  const { body } = await answerOf<{ items: { id: string; version: number }[] }>(
    page,
    '/approval-centre?state=pending&domain=attendance',
  );
  const { id, version } = body.items[0]!;
  const other = await page.request.post(`/api/v1/attendance/corrections/${id}/decision`, {
    data: { version, decision: 'approved', note: '' },
  });
  expect(other.status()).toBe(200);
  await asked(page).getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(asked(page).getByRole('alert')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(main(page).getByRole('article')).toHaveCount(0);
});

test('a notice is written by an assistant head and released by the principal', async ({ page }) => {
  await openAs(page, 'usr_nurjahan', list('communications/new'));
  const form = main(page);
  const title = form.getByRole('group', { name: 'Title' });
  await expect(
    form.getByText('You can write to the classes and sections you look after.'),
  ).toBeVisible();
  await form.getByRole('button', { name: 'Save draft' }).click();
  await expect(form.getByText('Choose at least one class or section')).toBeVisible();
  await choose(page, 'Start from a template', 'Guardian meeting');
  await form
    .getByRole('group', { name: 'Class 9', exact: true })
    .getByRole('checkbox', { name: /B/ })
    .click();
  await title.getByLabel('English').fill('Guardian meeting on Thursday');
  await title.getByLabel('Bangla').fill('বৃহস্পতিবার অভিভাবক সভা');
  await expect(form.getByText('Reaches 1 person')).toBeVisible();
  await form.getByRole('button', { name: 'Save draft' }).click();
  await expect(page).toHaveURL(/communications\/ntc_/);
  await expect(form.getByRole('button', { name: /Publish/ })).toHaveCount(0);
  await confirm(page, 'Send for approval');
  const path = new URL(page.url()).pathname;

  await openAs(page, 'usr_shirin', '/en/guardian/notices');
  await expect(main(page).getByText('Guardian meeting on Thursday')).toHaveCount(0);

  await openAs(page, 'usr_mahbub', path);
  await confirm(page, 'Approve and publish');
  await main(page).getByRole('link', { name: 'See every message' }).click();
  await expect(main(page).getByText('Simulated messages')).toBeVisible();
  await expect(main(page).getByRole('row', { name: /Guardian meeting on Thursday/ })).toHaveCount(
    1,
  );

  await openAs(page, 'usr_shirin', '/en/guardian/notices');
  await expect(main(page).getByText('Guardian meeting on Thursday')).toBeVisible();
  await openAs(page, 'usr_tahmid', '/en/student/notices');
  await expect(main(page).getByText('Guardian meeting on Thursday')).toHaveCount(0);
});

test('a failed message is tried again, and everybody sets the own messages', async ({ page }) => {
  await openAs(page, 'usr_mahbub', list('communications/history?status=failed'));
  await main(page)
    .getByRole('button', { name: /^Try again/ })
    .click();
  await expect(
    main(page)
      .getByText('No messages yet')
      .or(main(page).getByText('2 attempts'))
      .or(main(page).getByText(/Nothing matches|No results/))
      .first(),
  ).toBeVisible();

  await openAs(page, 'usr_shirin', '/en/guardian/notices');
  await main(page).getByRole('button', { name: 'Message settings' }).click();
  await dialog(page).getByRole('switch', { name: 'Phone notification' }).click();
  await dialog(page).getByRole('button', { name: 'Save settings' }).click();
  await expect(dialog(page)).toBeHidden();
  const { body } = await answerOf<{ push: boolean }>(page, '/me/communication-preferences');
  expect(body.push).toBe(false);
});

test('an assistant head stays in the own shift, and others outside', async ({ page }) => {
  await openAs(page, 'usr_nurjahan', '/en/leadership');
  await expect(main(page).getByText(/in the part of the school you look after/)).toBeVisible();
  await expect(main(page).getByRole('heading', { name: 'Finance' })).toHaveCount(0);
  await openReady(page, list('analytics?area=finance'));
  await expect(main(page).getByRole('tab', { name: 'Finance' })).toHaveCount(0);
  await openAs(page, 'usr_lutfor', list('approval-centre'));
  await expect(main(page).getByText('Nothing is waiting')).toBeVisible();
  await openAs(page, 'usr_nasrin', '/en/teacher');
  for (const path of ['approval-centre', 'analytics', 'communications']) {
    await page.goto(list(path));
    await expect(page).toHaveURL('/en/unauthorized');
  }
});
