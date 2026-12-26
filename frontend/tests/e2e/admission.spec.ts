import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import {
  answerOf,
  giveConsents,
  openReady,
  ownRecords,
  setDemo,
  signInAs,
  totalOf,
} from './helpers';

const admin = 'usr_farhana';
const birthday = '2015-04-12';

test.beforeEach(async ({ page }) => ownRecords(page));

const question = (page: Page) => page.getByRole('alertdialog');
const drawer = (page: Page) => page.getByRole('dialog');
const next = (page: Page) => page.getByRole('button', { name: 'Continue' }).click();

/** Fills in the public form as a family would, up to the last step. */
async function fillIn(page: Page, child = 'Demo Child') {
  await openReady(page, '/en/admission/apply');
  await page.getByRole('radio', { name: 'Class 6' }).click();
  await page.getByRole('radio', { name: 'Morning' }).click();
  await next(page);
  await page.locator('input[name="student.name.en"]').fill(child);
  await page.locator('input[name="student.name.bn"]').fill('ডেমো শিশু');
  await page.getByLabel('Date of birth').fill(birthday);
  await page.getByRole('radio', { name: 'Girl' }).click();
  await page.locator('textarea[name="student.address"]').fill('House 1, Sample Road');
  await next(page);
  await page.locator('input[name="guardians.0.name.en"]').fill('Demo Mother');
  await page.locator('input[name="guardians.0.name.bn"]').fill('ডেমো মা');
  await page.locator('input[name="guardians.0.phone"]').fill('01000-222333');
  await page.getByRole('combobox').first().click();
  await page.getByRole('option', { name: 'Mother' }).click();
  await next(page);
  // The third document is not required.
  for (const left of [2, 1]) {
    await page.getByRole('button', { name: 'Use a sample' }).first().click();
    await expect(page.getByRole('button', { name: 'Use a sample' })).toHaveCount(left);
  }
  await next(page);
}

async function send(page: Page) {
  await giveConsents(page, 'click');
  await page.getByRole('button', { name: 'Send the application' }).click();
}

async function apply(page: Page, child?: string) {
  await fillIn(page, child);
  await send(page);
  await expect(
    page.getByRole('heading', { name: 'The application is with the school' }),
  ).toBeVisible();
  return /APP-[A-Z0-9]{4}-[A-Z0-9]{4}/.exec(await page.getByRole('main').innerText())![0];
}

async function check(page: Page, reference: string, date = birthday) {
  await openReady(page, '/en/admission/progress');
  await page.getByLabel('Reference').fill(reference);
  await page.getByLabel('Date of birth').fill(date);
  await page.getByRole('button', { name: 'Show the progress' }).click();
}

async function asAdmin(context: BrowserContext, page: Page, path: string) {
  await signInAs(context, admin);
  await openReady(page, path);
}

test('an application becomes a student, and a verified guardian sees the child until access ends', async ({
  page,
  context,
}) => {
  test.slow();
  // 1. A family applies, without any account.
  const reference = await apply(page);
  await check(page, reference);
  await expect(page.getByRole('heading', { name: 'The school has received it' })).toBeVisible();

  // 2. The office finds it, starts the review and checks every document.
  await asAdmin(context, page, '/en/admin/admission/applications');
  await page.getByRole('searchbox').fill(reference);
  await page.getByRole('link', { name: 'Demo Child' }).click();
  await page.getByRole('button', { name: 'Start the review' }).click();
  for (const left of [1, 0]) {
    await page
      .getByRole('button', { name: /^Mark as checked/ })
      .first()
      .click();
    await expect(page.getByRole('button', { name: /^Mark as checked/ })).toHaveCount(left);
  }
  await page.getByRole('button', { name: 'Set an assessment date' }).click();
  await drawer(page).getByLabel('Date', { exact: true }).fill('2026-11-20');
  await drawer(page).getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: 'Write down the result' }).click();
  await drawer(page).getByLabel('Result out of 100').fill('72');
  await drawer(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(drawer(page)).toBeHidden();

  // 3. Someone who may decide accepts it. The family sees it, without a reason or a score.
  await page.getByRole('button', { name: 'Accept', exact: true }).click();
  await question(page).getByRole('button', { name: 'Accept', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Enroll' })).toBeVisible();
  await check(page, reference);
  await expect(page.getByRole('heading', { name: 'Accepted', exact: true })).toBeVisible();
  // The score was 72. A reference is random and may hold the same digits.
  const seen = (await page.getByRole('main').innerText()).replaceAll(reference, '');
  expect(seen).toContain('Accepted');
  expect(seen).not.toContain('72');

  // 4. The office enrolls the child, once.
  await openReady(page, '/en/admin/admission/applications?status=accepted');
  await page.getByRole('searchbox').fill(reference);
  await page.getByRole('link', { name: 'Demo Child' }).click();
  await page.getByRole('link', { name: 'Enroll' }).click();
  await expect(page.getByRole('heading', { name: 'Enroll Demo Child' })).toBeVisible();
  const enrollment = page.url();
  const studentId = await page.getByLabel('Student ID').inputValue();
  await page.getByRole('button', { name: 'Enroll student' }).click();
  await question(page).getByRole('button', { name: 'Enroll student' }).click();
  await expect(page.getByRole('main')).toContainText(studentId);
  await page.goto(enrollment);
  await expect(page.getByText('This application is not ready for enrollment')).toBeVisible();

  // 5. The student is in the directory and in the account data, once in each.
  await openReady(page, '/en/admin/students');
  await page.getByRole('searchbox').fill(studentId);
  await expect(page.getByRole('table').getByRole('link', { name: 'Demo Child' })).toHaveCount(1);
  expect(await totalOf(page, `/members?q=${studentId}`)).toBe(1);

  // 6. The guardian of the form has no access before someone verifies the person.
  await page.getByRole('table').getByRole('link', { name: 'Demo Child' }).click();
  await expect(page).toHaveURL(/std_/);
  const child = /std_\w+/.exec(page.url())![0];
  await page.getByRole('tab', { name: 'Guardians' }).click();
  await page.getByRole('button', { name: 'Verify', exact: true }).click();
  await drawer(page)
    .getByRole('radio', { name: /Yes, give access/ })
    .click();
  await drawer(page)
    .getByRole('radio', { name: /Seen in person/ })
    .click();
  await drawer(page).getByLabel('ID for the new account').fill('GRD-70001');
  await drawer(page).getByRole('button', { name: 'Save the decision' }).click();
  await expect(drawer(page)).toBeHidden();

  // 7. The guardian signs in and sees this child, and no other.
  await signInAs(context, null);
  await page.goto('/en/login');
  await page.getByLabel('Institutional ID').fill('GRD-70001');
  await page.getByLabel('Password', { exact: true }).fill('demo-pass-2026');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL('/en/guardian');
  await openReady(page, '/en/guardian/children');
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(1);
  await page
    .getByRole('main')
    .getByRole('link', { name: /Demo Child/ })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Demo Child' })).toBeVisible();
  expect((await answerOf(page, '/me/children/std_rajarbag_tahmid')).status).toBe(404);
  expect((await answerOf(page, `/students/${child}`)).status).toBe(403);
  const cookies = await context.cookies();

  // Ending the link works with the guardian's very next request.
  await asAdmin(context, page, `/en/admin/students/${child}?tab=guardians`);
  await page.getByRole('button', { name: 'End access' }).click();
  await drawer(page).getByRole('radio', { name: 'Wrong person' }).click();
  await drawer(page).getByLabel('Explain').fill('Papers belong to another family');
  await drawer(page).getByRole('button', { name: 'End access' }).click();
  await expect(drawer(page)).toBeHidden();
  await context.addCookies(cookies);
  await page.goto(`/en/guardian/children/${child}`);
  await expect(page.getByRole('main')).not.toContainText('Demo Child');
});

test('an unfinished form cannot be sent, and says what is missing', async ({ page, context }) => {
  await openReady(page, '/en/admission/apply');
  await next(page);
  await expect(page.getByText('Choose one').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Which class is it for?' })).toBeVisible();
  await fillIn(page);
  await page.getByRole('button', { name: 'Send the application' }).click();
  await expect(page.getByText('Both boxes are needed to send the application')).toBeVisible();

  // The API refuses it as well, and nothing reaches the school.
  await setDemo(context, { account: admin });
  const before = await totalOf(page, '/admissions/applications');
  const refused = await page.request.post('/api/v1/public/admissions/applications', {
    data: { submissionKey: 'incomplete-form-0001', cycleId: 'admission-2027', classId: 'c6' },
  });
  expect(refused.status()).toBe(422);
  expect(await totalOf(page, '/admissions/applications')).toBe(before);
});

test('pressing "Continue" twice opens the next step once, and nothing is sent', async ({
  page,
}) => {
  const sent: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST') sent.push(request.url());
  });
  await openReady(page, '/en/admission/apply');
  await page.getByRole('radio', { name: 'Class 6' }).click();
  await page.getByRole('radio', { name: 'Morning' }).click();
  await expect(page).toHaveURL(/step=1/);
  const steps = await page.evaluate(() => window.history.length);

  const { x, y, width, height } = (await page
    .getByRole('button', { name: 'Continue' })
    .boundingBox())!;
  await page.mouse.click(x + width / 2, y + height / 2, { clickCount: 2, delay: 5 });
  await expect(page.getByRole('heading', { level: 1, name: 'About the student' })).toBeVisible();
  await expect(page).toHaveURL(/step=2/);
  expect(await page.evaluate(() => window.history.length)).toBe(steps + 1);
  // The new step has not been asked anything yet, so it must not complain.
  await expect(page.getByText('Fill this in')).toHaveCount(0);
  await page.goBack();
  await expect(page.getByRole('radio', { name: 'Class 6' })).toBeChecked();
  expect(sent).toEqual([]);
});

test('the same child cannot apply twice, and a reference shows nothing without the birthday', async ({
  page,
  context,
}) => {
  test.slow();
  const reference = await apply(page, 'Only Once');
  await fillIn(page, 'Only Once');
  await send(page);
  await expect(page.getByText('This student has already applied')).toBeVisible();

  await check(page, reference, '2015-04-13');
  await expect(page.getByText('No application matches')).toBeVisible();
  await check(page, 'APP-AAAA-AAAA');
  await expect(page.getByText('No application matches')).toBeVisible();

  await signInAs(context, admin);
  expect(await totalOf(page, `/admissions/applications?q=${reference}`)).toBe(1);
  expect(await totalOf(page, '/admissions/applications?q=Only%20Once')).toBe(1);
});

test('an admission that is paused takes no application, even from a form that is already open', async ({
  page,
  context,
}) => {
  test.slow();
  await signInAs(context, admin);
  const before = await totalOf(page, '/admissions/applications');
  await fillIn(page, 'Too Late');

  const office = await context.newPage();
  await openReady(office, '/en/admin/admission/settings/admission-2027');
  await office.getByRole('button', { name: /^Pause/ }).click();
  const ask = question(office);
  await ask.getByLabel('Reason').fill('Counting seats');
  await ask.getByRole('button', { name: /^Pause/ }).click();
  await expect(ask).toBeHidden();
  await office.close();

  await send(page);
  const reason = page.getByText('The admission closed in the meantime');
  await expect(reason).toBeVisible();
  expect(await totalOf(page, '/admissions/applications')).toBe(before);
  // The explanation and the answers stay. Nothing may replace them a moment later.
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(500);
  await expect(reason).toBeVisible();
  await expect(page.getByRole('main')).toContainText('Too Late');
  await openReady(page, '/en/admission');
  await expect(page.getByText('Paused for now').first()).toBeVisible();
});

test('a reviewer reviews, but cannot decide or enroll', async ({ page, context }) => {
  await signInAs(context, 'usr_rubina');
  await openReady(page, '/en/admin/admission/applications/apl_rajarbag_1');
  await page.getByRole('button', { name: 'Start the review' }).click();
  await expect(page.getByText('The review has started')).toBeVisible();
  for (const name of ['Accept', 'Do not accept', 'Put on the waiting list']) {
    await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
  }
  const path = '/admissions/applications/apl_rajarbag_1';
  const { body: before } = await answerOf(page, path);
  const decided = await page.request.post(`/api/v1${path}/decision`, {
    data: { version: before.version, decision: 'accepted', reason: 'x', exceptional: true },
  });
  expect(decided.status()).toBe(403);
  const { body: after } = await answerOf(page, path);
  expect(after).toEqual(before);
  await page.goto('/en/admin/admission/applications/apl_rajarbag_7/enroll');
  await expect(page).toHaveURL(/unauthorized/);
});

test('an application is put on the waiting list, rejected with a reason and reopened', async ({
  page,
  context,
}) => {
  await signInAs(context, admin);
  await openReady(page, '/en/admin/admission/applications/apl_rajarbag_3');
  await page.getByRole('button', { name: 'Put on the waiting list' }).click();
  await question(page)
    .or(drawer(page))
    .getByRole('button', { name: 'Put on the waiting list' })
    .click();
  await expect(page.getByText('Waiting list').first()).toBeVisible();

  await page.getByRole('button', { name: 'Do not accept' }).click();
  const ask = question(page).or(drawer(page));
  await ask.getByRole('button', { name: 'Do not accept' }).click();
  // Without a reason nothing happens.
  await expect(ask).toBeVisible();
  await ask.getByRole('textbox').fill('Papers belong to another child');
  await ask.getByRole('button', { name: 'Do not accept' }).click();
  await expect(ask).toBeHidden();
  await expect(page.getByRole('link', { name: 'Enroll' })).toHaveCount(0);
  const enroll = await page.request.post(
    '/api/v1/admissions/applications/apl_rajarbag_3/enrollment',
    { data: { version: 99, sectionId: 'c9-a-2027', roll: 1, institutionalId: 'STU-70009' } },
  );
  expect(enroll.status()).toBeGreaterThanOrEqual(400);

  await page.getByRole('button', { name: 'Open the review again' }).click();
  await ask.getByRole('textbox').fill('The right papers arrived');
  await ask.getByRole('button', { name: 'Open the review again' }).click();
  await expect(page.getByRole('button', { name: 'Do not accept' })).toBeVisible();
});

test('a student ID in use is refused, and nothing is left half done', async ({ page, context }) => {
  await signInAs(context, admin);
  const lists = ['/students', '/members', '/audit', '/guardian-links'];
  const count = () => Promise.all(lists.map((path) => totalOf(page, path)));
  const before = await count();
  await openReady(page, '/en/admin/admission/applications/apl_rajarbag_7/enroll');
  await page.getByLabel('Student ID').fill('STU-61074');
  await page.getByRole('button', { name: 'Enroll student' }).click();
  await question(page).getByRole('button', { name: 'Enroll student' }).click();
  await expect(page.getByText('Already used. Choose another one.')).toBeVisible();
  expect(await count()).toEqual(before);
  const { body } = await answerOf(page, '/admissions/applications/apl_rajarbag_7');
  expect(body).toMatchObject({ status: 'accepted' });
});
