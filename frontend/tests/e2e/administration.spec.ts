import { expect, test, type Locator, type Page } from '@playwright/test';
import { openReady, setDemo } from './helpers';

test.beforeEach(async ({ context }) => setDemo(context, { account: 'usr_farhana' }));

const drawer = (page: Page) => page.getByRole('dialog');
/** A question that has to be answered before anything happens. */
const question = (page: Page) => page.getByRole('alertdialog');

async function pick(page: Page, within: Locator, label: string | RegExp, option: string | RegExp) {
  await within.getByRole('combobox', { name: label, exact: true }).click();
  await page.getByRole('option', { name: option }).first().click();
}

async function name(within: Locator, english: string, bangla: string) {
  await within.getByLabel('English').first().fill(english);
  await within.getByLabel('Bangla').first().fill(bangla);
}

async function save(page: Page) {
  await drawer(page).locator('button[type=submit]').click();
  await expect(drawer(page)).toBeHidden();
}

test('an academic year and its terms are created, and are still there after a reload', async ({
  page,
}) => {
  await openReady(page, '/en/admin/years');
  await page.getByRole('button', { name: 'Add year' }).click();
  const form = drawer(page);
  await name(form, 'Academic year 2028', 'শিক্ষাবর্ষ ২০২৮');
  await form.getByLabel('Code').fill('2028');
  await form.getByLabel('Starts on').fill('2028-12-31');
  await form.getByLabel('Ends on').fill('2028-01-01');
  await form.locator('button[type=submit]').click();
  await expect(form.getByRole('alert').first()).toBeVisible();
  await form.getByLabel('Starts on').fill('2028-01-01');
  await form.getByLabel('Ends on').fill('2028-12-31');
  await save(page);

  await page
    .getByRole('button', { name: /Academic year 2028/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Add term' }).first().click();
  await name(form, 'First term', 'প্রথম পর্ব');
  await form.getByLabel('Code').fill('T1');
  await form.getByLabel('Starts on').fill('2028-01-01');
  await form.getByLabel('Ends on').fill('2028-06-30');
  await save(page);

  await openReady(page, '/en/admin/years');
  await page
    .getByRole('button', { name: /Academic year 2028/ })
    .first()
    .click();
  await expect(page.getByRole('table').getByText('First term')).toBeVisible();
});

test('a shift, class, section and subject are created and connected to a teacher', async ({
  page,
}) => {
  const form = drawer(page);
  await openReady(page, '/en/admin/shifts');
  await page.getByRole('button', { name: 'Add shift' }).click();
  await name(form, 'Evening', 'সান্ধ্য');
  await form.getByLabel('Code').fill('EVE');
  await form.getByLabel('Starts at').fill('17:00');
  await form.getByLabel('Ends at').fill('20:00');
  if (await form.getByLabel('Opens').count()) {
    await form.getByLabel('Opens').first().fill('17:00');
    await form.getByLabel('Closes').first().fill('17:20');
  }
  await save(page);

  await openReady(page, '/en/admin/classes?tab=classes');
  await page.getByRole('button', { name: 'Add class' }).click();
  await name(form, 'Class 5', 'পঞ্চম শ্রেণি');
  await form.getByLabel('Code').fill('C5');
  await form.getByLabel('Order').fill('5');
  await save(page);

  await openReady(page, '/en/admin/classes');
  await page.getByRole('button', { name: 'Add section' }).click();
  await pick(page, form, 'Class', 'Class 5');
  await name(form, 'A', 'ক');
  await form.getByLabel('Section code').fill('A');
  await pick(page, form, 'Shift', 'Evening');
  // Someone who already leads a section this year is refused.
  await pick(page, form, 'Class teacher', /Delwar Hossain/);
  await form.locator('button[type=submit]').click();
  await expect(form.getByRole('combobox', { name: 'Class teacher' })).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await pick(page, form, 'Class teacher', /Golam Mostafa/);
  await save(page);

  await openReady(page, '/en/admin/subjects');
  await page.getByRole('button', { name: 'Add subject' }).click();
  await name(form, 'Music', 'সংগীত');
  await form.getByLabel('Code').fill('MUS');
  await pick(page, form, 'Category', 'Arts');
  await save(page);

  await openReady(page, '/en/admin/subjects?tab=mappings');
  await page.getByRole('button', { name: 'Add to a class' }).click();
  await pick(page, form, 'Class', 'Class 5');
  await pick(page, form, 'Subject', 'Music');
  await pick(page, form, /Section A/, /Golam Mostafa/);
  await save(page);

  // The teacher's own page shows both, so the records really point at each other.
  await openReady(page, '/en/admin/people/mbr_rajarbag_golam');
  const about = page.getByRole('main');
  await expect(about.getByText(/Class 5, Section A/).first()).toBeVisible();
  await expect(about.getByText('Music').first()).toBeVisible();
});

test('one school is changed and another is not', async ({ page, context }) => {
  await openReady(page, '/en/admin/rooms');
  await page.getByRole('button', { name: 'Add room' }).click();
  const form = drawer(page);
  await name(form, 'Robotics room', 'রোবোটিক্স কক্ষ');
  await form.getByLabel('Code').fill('ROBO');
  await pick(page, form, 'Category', 'Computer lab');
  await form.getByLabel('Building').fill('North building');
  await form.getByLabel('Seats').fill('30');
  await save(page);
  await openReady(page, '/en/admin/rooms');
  await page.getByRole('searchbox').fill('Robotics');
  await expect(page.getByRole('table').getByText('Robotics room')).toBeVisible();

  await setDemo(context, { tenant: 'shapla' });
  await openReady(page, '/en/admin/rooms');
  await page.getByRole('searchbox').fill('Robotics');
  await expect(page.getByText('Nothing matches')).toBeVisible();
});

test('another school’s records cannot be opened', async ({ page, context }) => {
  await setDemo(context, { account: 'usr_mahbub', tenant: 'shapla' });
  await page.goto('/en/admin/people');
  await expect(page.getByRole('heading', { name: 'People', exact: true })).toHaveCount(0);
  const response = await page.request.get('/api/v1/members/mbr_rajarbag_delwar');
  expect(response.ok()).toBe(false);

  await setDemo(context, { account: 'usr_farhana', tenant: 'shapla' });
  expect((await page.request.get('/api/v1/members/mbr_rajarbag_delwar')).status()).toBe(404);
});

test('a delegated administrator gets only what was given, until it is taken back', async ({
  page,
  context,
}) => {
  await openReady(page, '/en/admin/access');
  await page.getByRole('button', { name: 'Delegate', exact: true }).click();
  const form = drawer(page);
  await form.getByRole('radio', { name: /Anisur Rahman/ }).click();
  await form.getByRole('checkbox', { name: 'See classes and subjects' }).click();
  await form.getByLabel('Reason').fill('Helps with the new timetable');
  await expect(form.getByRole('region', { name: 'What this adds' })).toContainText(
    'See classes and subjects',
  );
  await save(page);

  await setDemo(context, { account: 'usr_anis' });
  await openReady(page, '/en/admin/classes');
  await expect(page.getByRole('button', { name: 'Add section' })).toHaveCount(0);
  await page.goto('/en/admin/access');
  await expect(page).toHaveURL(/unauthorized/);

  // Giving oneself more is refused by the API as well, not only hidden.
  const attempt = await page.request.post('/api/v1/access/assignments', {
    data: {
      memberId: 'mbr_rajarbag_anis',
      role: 'school_admin',
      scope: { kind: 'institution' },
      reason: 'x',
    },
  });
  expect(attempt.status()).toBe(403);

  await setDemo(context, { account: 'usr_farhana' });
  await openReady(page, '/en/admin/people/mbr_rajarbag_anis');
  await page.getByRole('button', { name: 'View details: Delegated administrator' }).click();
  await drawer(page).getByRole('button', { name: 'End access' }).click();
  await question(page).getByLabel('Reason').fill('Work finished');
  await question(page).getByRole('button', { name: 'End access' }).click();
  await expect(page.getByText(/Access ended for/)).toBeVisible();

  await setDemo(context, { account: 'usr_anis' });
  await page.goto('/en/admin/classes');
  await expect(page).toHaveURL(/unauthorized/);
});

test('an account is suspended, then reactivated, and the history says so', async ({
  page,
  context,
}) => {
  await openReady(page, '/en/admin/people/mbr_rajarbag_delwar');
  await page.getByRole('button', { name: 'Suspend' }).click();
  await question(page).getByLabel('Reason').fill('Long absence');
  await question(page).getByRole('button', { name: 'Suspend' }).click();
  await expect(page.getByRole('button', { name: 'Reactivate' })).toBeVisible();
  await setDemo(context, { account: 'usr_delwar' });
  expect((await page.request.get('/api/v1/notices')).ok()).toBe(false);

  await setDemo(context, { account: 'usr_farhana' });
  await openReady(page, '/en/admin/people/mbr_rajarbag_delwar');
  await page.getByRole('button', { name: 'Reactivate' }).click();
  await question(page).getByRole('button', { name: 'Reactivate' }).click();
  await expect(page.getByRole('button', { name: 'Suspend' })).toBeVisible();
  await setDemo(context, { account: 'usr_delwar' });
  expect((await page.request.get('/api/v1/notices')).ok()).toBe(true);

  await setDemo(context, { account: 'usr_farhana' });
  await openReady(page, '/en/admin/activity');
  const main = page.getByRole('main');
  await expect(main.getByText('Suspended: Delwar Hossain')).toBeVisible();
  await expect(main.getByText('Reactivated: Delwar Hossain')).toBeVisible();
  await expect(main.getByText('Long absence')).toBeVisible();
  await main
    .getByRole('listitem')
    .filter({ hasText: 'Suspended: Delwar Hossain' })
    .getByRole('button', { name: /change/ })
    .click();
  await expect(main.getByRole('table')).toContainText('Active');
  await expect(main.getByRole('button', { name: /delete|edit/i })).toHaveCount(0);
});

test('a file is checked, its good rows are added and the rest are explained', async ({ page }) => {
  await openReady(page, '/en/admin/imports');
  await page.getByRole('radio', { name: /Rooms/ }).click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'rooms.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      [
        'Code,name_en,name_bn,Campus,building,floor,Seats,category,Password',
        'R-701,Room 701,কক্ষ ৭০১,MAIN,Academic building,7,60,classroom,abc',
        'R-702,,কক্ষ ৭০২,MAIN,Academic building,7,60,classroom,abc',
        'R-701,Room 701,কক্ষ ৭০১,MAIN,Academic building,7,60,classroom,abc',
      ].join('\n'),
    ),
  });
  await expect(page.getByText(/seems to hold passwords/)).toBeVisible();
  const sent = page.waitForRequest(/imports\/preview/);
  await page.getByRole('button', { name: 'Check rows' }).click();
  expect((await sent).postData()).not.toMatch(/password|abc/i);
  await expect(page.getByRole('cell', { name: 'This is needed' })).toBeVisible();
  await page.getByRole('button', { name: 'Add 1 row' }).click();
  await question(page).getByRole('button', { name: 'Add records' }).click();
  await expect(page.getByRole('main').getByRole('table')).toContainText('rooms.csv');

  await openReady(page, '/en/admin/rooms');
  await page.getByRole('searchbox').fill('Room 701');
  await expect(page.getByRole('table').getByText('Room 701')).toHaveCount(1);
});

test('a record in use cannot be deleted, and the reason is shown', async ({ page }) => {
  await openReady(page, '/en/admin/shifts');
  await page
    .getByRole('button', { name: /^More for/ })
    .first()
    .click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await expect(drawer(page)).toContainText('is in use');
  await expect(drawer(page).getByRole('button', { name: 'Delete' })).toHaveCount(0);
});

test('colours that are hard to read cannot be saved', async ({ page }) => {
  await openReady(page, '/en/admin/branding');
  await page.locator('input[maxlength="7"]').first().fill('#FFFF99');
  await expect(page.getByText('Too pale to read').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save colours' })).toBeDisabled();
});

test('excluded modules stay out of the menu', async ({ page }) => {
  await openReady(page, '/en/admin');
  await expect(page.getByRole('navigation').first()).not.toContainText(
    /transport|librar|transfer|certificate|testimonial|student leave/i,
  );
  for (const path of [
    'transport',
    'library',
    'transfers',
    'certificates',
    'testimonials',
    'student-leave',
  ]) {
    expect((await page.request.get(`/en/admin/${path}`)).status()).toBe(404);
  }
});

for (const [locale, words] of Object.entries({
  en: {
    edit: 'Edit Higher secondary session 2026–27',
    last: 'Ends on',
    refusal: 'Some sessions, terms or calendar dates would fall outside',
  },
  bn: {
    edit: 'উচ্চ মাধ্যমিক সেশন ২০২৬–২৭ সম্পাদনা করুন',
    last: 'শেষ',
    refusal: 'কিছু সেশন, পর্ব বা ক্যালেন্ডারের তারিখ বাইরে পড়ে যাবে',
  },
})) {
  test(`a session that would leave a term outside is refused, in ${locale}`, async ({ page }) => {
    await openReady(page, `/${locale}/admin/years`);
    const added = await page.request.post('/api/v1/academics/terms', {
      data: {
        yearId: 'year-2026',
        sessionId: 'session-hsc-2026',
        kind: 'term',
        name: { en: 'Last session term', bn: 'সেশনের শেষ পর্ব' },
        code: 'S9',
        startsOn: '2027-01-01',
        endsOn: '2027-05-31',
      },
    });
    expect(added.status()).toBe(201);
    await page.getByRole('button', { name: words.edit }).click();
    const last = drawer(page).getByLabel(words.last, { exact: true });
    await last.fill('2027-03-31');
    await drawer(page).locator('button[type=submit]').click();
    await expect(drawer(page).getByText(words.refusal)).toBeVisible();
    const saved = await page.request.get('/api/v1/academics/sessions/session-hsc-2026');
    expect(await saved.json()).toMatchObject({ endsOn: '2027-06-30', version: 1 });
  });
}
