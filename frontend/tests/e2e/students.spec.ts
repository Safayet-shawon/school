import { expect, test, type Page } from '@playwright/test';
import { answerOf, openReady, ownRecords, setDemo, signInAs, totalOf } from './helpers';

const admin = 'usr_farhana';
/** In Class 9, Section B, with one verified guardian. */
const tahmid = 'std_rajarbag_tahmid';

const question = (page: Page) => page.getByRole('alertdialog');
const drawer = (page: Page) => page.getByRole('dialog');
const main = (page: Page) => page.getByRole('main');

test.beforeEach(async ({ page, context }) => {
  await setDemo(context, { account: admin });
  await ownRecords(page);
});

test('the directory is searched and filtered, and the address keeps it', async ({ page }) => {
  await openReady(page, '/en/admin/students');
  await page.getByRole('combobox', { name: 'Class', exact: true }).click();
  await page.getByRole('option', { name: 'Class 9' }).click();
  await expect(page).toHaveURL(/classId=c9/);
  await page.getByRole('searchbox').fill('Tahmid');
  // Opening a result at once must not be undone by the search that is still being written.
  await page.getByRole('table').getByRole('link', { name: 'Tahmid Rahman' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Tahmid Rahman' })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/classId=c9.*q=Tahmid/);
  await expect(page.getByRole('searchbox')).toHaveValue('Tahmid');
  await expect(page.getByRole('table').getByRole('row')).toHaveCount(2);

  await page.getByRole('navigation').getByRole('link', { name: 'Student directory' }).click();
  await expect(page).toHaveURL(/students$/);
  await expect(page.getByRole('searchbox')).toHaveValue('');
});

test('a large directory comes page by page, without whole profiles', async ({ page }) => {
  const { body } = await answerOf<{
    items: Record<string, unknown>[];
    pageInfo: { total: number };
  }>(page, '/students');
  expect(body.pageInfo.total).toBeGreaterThan(200);
  expect(body.items.length).toBeLessThanOrEqual(20);
  for (const row of body.items) {
    for (const hidden of ['personal', 'guardians', 'documents', 'enrollments', 'dateOfBirth']) {
      expect(row).not.toHaveProperty(hidden);
    }
  }
});

test('a correction needs a reason, and the history keeps the old value', async ({ page }) => {
  await openReady(page, `/en/admin/students/${tahmid}`);
  await page.getByRole('button', { name: 'Correct details' }).click();
  const form = drawer(page);
  await form.locator('input[name=previousInstitution]').fill('Shanti Nagar School');
  await form.locator('button[type=submit]').click();
  await expect(form.getByText('This is needed')).toBeVisible();
  await form.locator('input[name=reason]').fill('Read from the school file');
  await form.locator('button[type=submit]').click();
  await expect(form).toBeHidden();
  await page.getByRole('tab', { name: 'History' }).click();
  await expect(main(page).getByText('Read from the school file')).toBeVisible();
  await openReady(page, '/en/admin/activity');
  await expect(main(page).getByText('Read from the school file')).toBeVisible();
});

test('a student sees only the own record', async ({ page, context }) => {
  await signInAs(context, 'usr_tahmid');
  await openReady(page, '/en/student/record');
  await expect(main(page)).toContainText('STU-60412');
  for (const path of ['/students', `/students/${tahmid}`, '/students/std_rajarbag_s001']) {
    expect((await answerOf(page, path)).status).toBe(403);
  }
  expect((await answerOf(page, '/me/children')).status).toBeGreaterThanOrEqual(400);
  await page.goto(`/en/admin/students/${tahmid}`);
  await expect(page).toHaveURL(/unauthorized/);
});

test('a guardian sees the linked children, and no child by guessing', async ({ page, context }) => {
  await signInAs(context, 'usr_shirin');
  await openReady(page, '/en/guardian/children');
  await expect(main(page).getByRole('listitem')).toHaveCount(2);
  await openReady(page, `/en/guardian/children/${tahmid}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Tahmid Rahman' })).toBeVisible();

  for (const id of ['std_rajarbag_s074', 'std_shapla_s001', 'std_rajarbag_nobody']) {
    const { status, body } = await answerOf(page, `/me/children/${id}`);
    // The same answer for a child of someone else and for one that does not exist.
    expect(status).toBe(404);
    expect(JSON.stringify(body)).not.toMatch(/Anika|STU-/);
  }
  await page.goto('/en/guardian/children/std_rajarbag_s074');
  await expect(
    page.getByRole('heading', { level: 1, name: 'This is not available' }),
  ).toBeVisible();
  await expect(main(page)).not.toContainText('Anika');
});

test('changing the account in a browser leaves nothing of the last person', async ({
  page,
  context,
}) => {
  await openReady(page, `/en/admin/students/std_rajarbag_s074`);
  await expect(page.getByRole('heading', { level: 1, name: 'Anika Ahmed' })).toBeVisible();
  await openReady(page, '/en/admin/students');
  // This search has to be over, or it would be the request that notices the other person.
  const found = page.waitForResponse(/api\/v1\/students\?.*q=Anika/);
  await page.getByRole('searchbox').fill('Anika');
  expect((await found).status()).toBe(200);
  await expect(page).toHaveURL(/q=Anika/);
  await expect(
    page.getByRole('table').getByRole('link', { name: 'Anika Ahmed' }).first(),
  ).toBeVisible();

  // Someone else signs in, in the same tab and without loading the page again. The page
  // notices with its next request, so this asks for something it has not loaded yet.
  await signInAs(context, 'usr_tahmid');
  const refused = page.waitForResponse(/api\/v1\/students\?.*q=Ahmed/);
  await page.getByRole('searchbox').fill('Ahmed');
  expect((await refused).status()).toBe(409);
  await expect(page).toHaveURL(/unauthorized/);
  await expect(page.getByText('Anika Ahmed')).toHaveCount(0);
  await openReady(page, '/en/student/record');
  await expect(main(page)).toContainText('Tahmid Rahman');
  await expect(main(page)).not.toContainText('Anika');
  await page.goBack();
  await expect(page.getByText('Anika Ahmed')).toHaveCount(0);

  // Nothing about people is written to the browser.
  const kept = await page.evaluate(async () => ({
    local: { ...localStorage },
    session: { ...sessionStorage },
    databases: (await indexedDB.databases()).map((item) => item.name),
    caches: await caches.keys(),
  }));
  expect(JSON.stringify(kept)).not.toMatch(/STU-|std_|Anika|Tahmid/);
  expect(kept.databases).toEqual([]);
  expect(kept.caches).toEqual([]);
});

test('someone responsible for one section cannot reach the others', async ({ page, context }) => {
  const given = await page.request.post('/api/v1/access/assignments', {
    data: {
      memberId: 'mbr_rajarbag_anis',
      role: 'delegated_admin',
      scope: { kind: 'sections', sectionIds: ['c9-b'] },
      permissions: ['students.view'],
      endsOn: '2026-12-31',
      reason: 'Class teacher on leave',
    },
  });
  expect(given.status()).toBe(201);
  await signInAs(context, 'usr_anis');
  await openReady(page, '/en/admin/students');
  const { body } = await answerOf<{
    items: { enrollment: { placement: { section: { id: string } } } }[];
  }>(page, '/students');
  expect(new Set(body.items.map((row) => row.enrollment.placement.section.id))).toEqual(
    new Set(['c9-b']),
  );
  expect(await totalOf(page, '/students?q=Anika%20Ahmed')).toBe(0);

  // The student of another section is not there, and the own ones come without what was not given.
  expect((await answerOf(page, '/students/std_rajarbag_s074')).status).toBe(404);
  const { body: own } = await answerOf(page, `/students/${tahmid}`);
  expect(own).toMatchObject({ guardians: null, documents: null });
  await openReady(page, `/en/admin/students/${tahmid}`);
  await expect(page.getByRole('tab', { name: 'Guardians' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Correct details' })).toHaveCount(0);
  for (const path of ['promotions', 'student-imports', 'guardians', 'admission/applications']) {
    await page.goto(`/en/admin/${path}`);
    await expect(page).toHaveURL(/unauthorized/);
  }
});

test('another school cannot open or change a student', async ({ page, context }) => {
  await setDemo(context, { tenant: 'shapla' });
  expect((await answerOf(page, `/students/${tahmid}`)).status).toBe(404);
  expect(await totalOf(page, '/students?q=STU-60412')).toBe(0);
  const changed = await page.request.post(`/api/v1/students/${tahmid}/status`, {
    data: { version: 1, status: 'inactive', reason: 'x' },
  });
  expect(changed.status()).toBe(404);
  await setDemo(context, { tenant: 'rajarbag' });
  expect((await answerOf(page, `/students/${tahmid}`)).body).toMatchObject({ status: 'active' });
});

const file = (...rows: string[]) => ({
  name: 'students.csv',
  mimeType: 'text/csv',
  buffer: Buffer.from(
    ['institutional_id,name_en,name_bn,date_of_birth,gender,year,section,roll', ...rows].join('\n'),
  ),
});

test('a student file is checked first, then only its good rows are added, once', async ({
  page,
}) => {
  test.slow();
  const rows = file(
    'STU-90001,Sample One,নমুনা এক,2015-04-12,female,2027,C6-A,41',
    'STU-90001,Sample Two,নমুনা দুই,2015-05-12,male,2027,C6-A,42',
    'STU-60412,Sample Three,নমুনা তিন,2015-06-12,male,2027,C6-A,43',
    'STU-90004,"=HYPERLINK(""http://x.test"")",নমুনা চার,2015-07-12,male,2027,C6-A,44',
    'STU-90005,<img src=x onerror=window.hacked=1>,নমুনা পাঁচ,2015-08-12,female,2027,C6-A,45',
    'STU-90006,Sample Six,নমুনা ছয়,12/08/2015,female,2027,C6-Z,46',
  );
  const lists = ['/students', '/members', '/audit', '/imports?about=students'];
  const count = () => Promise.all(lists.map((path) => totalOf(page, path)));
  const before = await count();

  const choose = async () => {
    await openReady(page, '/en/admin/student-imports');
    await page.locator('input[type=file]').setInputFiles(rows);
    await page.getByRole('button', { name: 'Check rows' }).click();
  };
  await choose();
  await expect(page.getByRole('cell', { name: /Already used/ })).toHaveCount(2);
  await expect(page.getByRole('cell', { name: /No record with this code/ })).toBeVisible();
  expect(await count()).toEqual(before);

  await page.getByRole('button', { name: 'Add 3 rows' }).click();
  await question(page).getByRole('button', { name: 'Add records' }).click();
  await expect(page.getByText('3 records added')).toBeVisible();
  expect(await totalOf(page, '/students')).toBe(before[0]! + 3);
  expect(await totalOf(page, '/members')).toBe(before[1]! + 3);

  await openReady(page, '/en/admin/students?q=STU-90005');
  await expect(page.getByText('<img src=x onerror=window.hacked=1>')).toBeVisible();
  expect(await page.evaluate(() => 'hacked' in window)).toBe(false);

  await choose();
  await expect(page.getByRole('button', { name: 'Nothing to add' })).toBeDisabled();
  expect(await totalOf(page, '/students')).toBe(before[0]! + 3);
});

test('a pasted reason that is too long is kept, counted and refused, never cut', async ({
  page,
}) => {
  await openReady(page, `/en/admin/students/${tahmid}`);
  await page.getByRole('button', { name: 'Correct details' }).click();
  const form = drawer(page);
  await form.locator('input[name=previousInstitution]').fill('Shanti Nagar School');
  const reason = form.locator('input[name=reason]');
  await reason.focus();
  // The way a paste arrives. A field with a limit of its own would swallow the end of it.
  await page.keyboard.insertText('r'.repeat(501));
  await expect(reason).toHaveValue('r'.repeat(501));
  await expect(form.getByText('501 of 500 letters')).toBeVisible();
  let sent = 0;
  page.on('request', (request) => {
    if (request.method() === 'PUT') sent += 1;
  });
  await form.locator('button[type=submit]').click();
  await expect(reason).toHaveAccessibleDescription(/Too long\. Use at most 500 letters\./);
  await expect(form).toBeVisible();
  expect(sent).toBe(0);

  await reason.fill('r'.repeat(500));
  await form.locator('button[type=submit]').click();
  await expect(form).toBeHidden();
  const { body } = await answerOf<{ items: { reason: string }[] }>(
    page,
    `/students/${tahmid}/history`,
  );
  expect(body.items[0]!.reason).toBe('r'.repeat(500));
});

test('a promotion shows its conflicts, moves everyone or no one, and keeps the old year', async ({
  page,
}) => {
  test.slow();
  await openReady(page, '/en/admin/promotions');
  await page.getByRole('link', { name: 'New promotion' }).click();
  await page.getByRole('combobox', { name: 'Class', exact: true }).click();
  await page.getByRole('option', { name: 'Class 6', exact: true }).click();
  await page.getByRole('combobox', { name: 'Section', exact: true }).click();
  await page.getByRole('option', { name: 'Class 6, Section A' }).click();
  await page.getByRole('button', { name: /^Prepare draft for/ }).click();
  await expect(page.getByText('Every line can go through')).toBeVisible();
  const id = /prm_\w+/.exec(page.url())![0];

  interface Enrollment {
    id: string;
    roll: number;
    status: string;
  }
  const enrollments = async (student: string) =>
    (await answerOf<{ enrollments: Enrollment[] }>(page, `/students/${student}`)).body.enrollments;
  const { body: draft } = await answerOf<{ lines: { studentId: string }[] }>(
    page,
    `/promotions/${id}`,
  );
  const [first, second] = draft.lines.map((line) => line.studentId) as [string, string];
  const old = await enrollments(first);

  // Two students with one roll: the draft may be saved, but not confirmed.
  await page.getByRole('spinbutton').nth(1).fill('1');
  await expect(page.getByRole('button', { name: 'Confirm promotion' })).toBeDisabled();
  await page.getByRole('button', { name: 'Save and check' }).click();
  await expect(page.getByText('1 student needs attention')).toBeVisible();
  await expect(page.getByText('Another student has this roll')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm promotion' })).toBeDisabled();
  const forced = await page.request.post(`/api/v1/promotions/${id}/confirmation`, {
    data: { version: 2 },
  });
  expect(forced.status()).toBe(409);
  expect(await enrollments(first)).toEqual(old);

  await page.getByRole('spinbutton').nth(1).fill('2');
  await page
    .getByRole('combobox', { name: /^Decision for/ })
    .first()
    .click();
  await page.getByRole('option', { name: 'Repeat the class' }).click();
  await page
    .getByRole('combobox', { name: /^Section for/ })
    .first()
    .click();
  await page.getByRole('option', { name: 'Class 6, Section A' }).click();
  // A note for one student is not cut either. The draft waits until it fits.
  const why = page.getByRole('textbox', { name: /^Reason for/ });
  await why.focus();
  await page.keyboard.insertText('w'.repeat(501));
  await expect(why).toHaveValue('w'.repeat(501));
  await expect(why).toHaveAccessibleDescription(/501 of 500 letters/);
  await expect(page.getByRole('button', { name: 'Save and check' })).toBeDisabled();
  await why.fill('Asked by the family');
  await page.getByRole('button', { name: 'Save and check' }).click();
  await expect(page.getByText('Every line can go through')).toBeVisible();
  await page.getByRole('button', { name: 'Confirm promotion' }).click();
  await question(page).getByRole('button', { name: 'Confirm promotion' }).click();
  await expect(page.getByText('The promotion is confirmed')).toBeVisible();

  // The enrollment of this year is exactly what it was, next to the new one.
  const now = await enrollments(first);
  expect(now).toHaveLength(old.length + 1);
  expect(now).toEqual(expect.arrayContaining(old));
  expect(await enrollments(second)).toHaveLength(old.length + 1);
  await openReady(page, '/en/admin/promotions?status=confirmed');
  await expect(page.getByRole('table').getByRole('row')).toHaveCount(2);
});
