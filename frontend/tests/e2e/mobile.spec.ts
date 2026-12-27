import { expect, test, type Page } from '@playwright/test';
import { giveConsents, horizontalOverflow, openReady, setDemo } from './helpers';

test.beforeEach(async ({ context }) => setDemo(context, { account: 'usr_farhana' }));

test('moves between pages with the bottom menu', async ({ page }) => {
  await openReady(page, '/bn/admin');
  await page
    .getByRole('navigation', { name: 'প্রধান মেনু' })
    .getByRole('link', { name: 'নোটিশ' })
    .tap();
  await expect(page).toHaveURL('/bn/admin/notices');
});

test('opens the account drawer and switches workspace', async ({ page }) => {
  await openReady(page, '/en/admin');
  await page.getByRole('button', { name: 'More' }).tap();
  const drawer = page.getByRole('dialog', { name: 'Your account' });
  await expect(drawer.getByText('Farhana Sultana')).toBeVisible();
  await drawer.getByRole('button', { name: /Workspace/ }).tap();
  await page.getByRole('menuitemradio', { name: 'HR and staff' }).tap();
  await expect(page).toHaveURL('/en/hr');
});

test('puts what matters on the first screens', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openReady(page, '/en/admin');
  const top = (name: string | RegExp) =>
    page
      .getByRole('button', { name })
      .first()
      .evaluate((node) => node.getBoundingClientRect().top);
  // The bottom menu covers the last 64 px of the screen.
  expect(await top('Publish a notice')).toBeLessThan(200);
  expect(await top('Send a teacher to Class 8, Section B')).toBeLessThan(780);
  const heading = (name: string) =>
    page
      .getByRole('heading', { name })
      .evaluate((node) => node.getBoundingClientRect().top + window.scrollY);
  expect(await heading('Waiting for your decision')).toBeLessThan(1000);
  expect(await heading('Waiting for your decision')).toBeLessThan(
    await heading('Student attendance'),
  );
});

test('the timeline card grows with a long line of text', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openReady(page, '/bn/admin');
  const spill = await page
    .locator('.meridian-field')
    .first()
    .evaluate((node) => node.scrollHeight - node.clientHeight);
  // The red sun hangs 14 px below the line on purpose.
  expect(spill).toBeLessThanOrEqual(14);
});

/** Browsers place boxes on fractions of a pixel, so a 44px button can measure 43.99994. */
const smallestTarget = 44 - 0.01;

const paths = [
  '',
  '/years',
  '/classes',
  '/calendar',
  '/people',
  '/access',
  '/imports',
  '/admission',
  '/admission/applications',
  '/admission/applications/apl_rajarbag_3',
  '/admission/applications/apl_rajarbag_7/enroll',
  '/students',
  '/students/std_rajarbag_tahmid?tab=guardians',
  '/guardians',
  '/promotions/new',
  '/student-imports',
];
for (const path of paths) {
  test(`main controls on /admin${path} are at least 44px tall`, async ({ page }) => {
    await openReady(page, `/en/admin${path}`);
    const small = await page.locator('header button, main button, nav a, nav button').evaluateAll(
      (nodes, least) =>
        nodes
          .map((node) => ({
            box: node.getBoundingClientRect(),
            name: node.getAttribute('aria-label') ?? node.textContent,
            // A choice is tapped through its label, which is the larger target.
            choice: ['radio', 'checkbox'].includes(node.getAttribute('role') ?? ''),
          }))
          .filter(({ box, choice }) => !choice && box.width > 0 && box.height < least)
          .map(({ box, name }) => `${name}: ${box.height}`),
      smallestTarget,
    );
    expect(small).toEqual([]);
  });
}

test('a person is added from a phone in Bangla', async ({ page }) => {
  await openReady(page, '/bn/admin/people');
  await page.getByRole('button', { name: 'ব্যক্তি যোগ করুন' }).tap();
  const form = page.getByRole('dialog');
  await form.locator('input[name="name.en"]').fill('Test Teacher');
  await form.locator('input[name="name.bn"]').fill('পরীক্ষামূলক শিক্ষক');
  await form.locator('input[name="institutionalId"]').fill('TCH-9100');
  await form.locator('input[name="title.en"]').fill('Assistant teacher');
  await form.locator('input[name="title.bn"]').fill('সহকারী শিক্ষক');
  await form.locator('button[type=submit]').tap();
  await expect(form).toBeHidden();
  await openReady(page, '/bn/admin/people');
  await page.getByRole('searchbox').fill('TCH-9100');
  await expect(page.getByText('পরীক্ষামূলক শিক্ষক').first()).toBeVisible();
});

/** Fills in the public form by touch, up to the last step. */
async function fillInByTouch(page: Page) {
  const next = () => page.getByRole('button', { name: 'পরের ধাপ' }).tap();
  await openReady(page, '/bn/admission');
  await page.getByRole('link', { name: 'আবেদন শুরু করুন' }).tap();
  await expect(page).toHaveURL(/\/bn\/admission\/apply/);
  await page.getByRole('radio').first().tap();
  await page.getByRole('radio').last().tap();
  await next();
  await page.locator('input[name="student.name.en"]').fill('Demo Child');
  await page.locator('input[name="student.name.bn"]').fill('ডেমো শিশু');
  await page.locator('input[name="student.dateOfBirth"]').fill('2015-04-12');
  await page.getByRole('radio').first().tap();
  await page.locator('textarea[name="student.address"]').fill('বাড়ি ১, নমুনা সড়ক');
  await next();
  await page.locator('input[name="guardians.0.name.en"]').fill('Demo Mother');
  await page.locator('input[name="guardians.0.name.bn"]').fill('ডেমো মা');
  // A phone number may be written in Bangla digits.
  await page.locator('input[name="guardians.0.phone"]').fill('০১৭০০-০০০০০১');
  await page.getByRole('combobox').first().tap();
  await page.getByRole('option').nth(1).tap();
  await next();
  const samples = page.getByRole('button', { name: 'নমুনা ফাইল নিন' });
  for (const left of [2, 1]) {
    await samples.first().tap();
    await expect(samples).toHaveCount(left);
  }
  await next();
}

const sendByTouch = (page: Page) => page.getByRole('button', { name: 'আবেদন পাঠান' }).tap();

test('a family applies from a phone in Bangla and follows the application', async ({
  page,
  context,
}) => {
  test.slow();
  await context.clearCookies();
  await fillInByTouch(page);
  await giveConsents(page, 'tap');
  await sendByTouch(page);
  const main = page.getByRole('main');
  await expect(main).toContainText(/APP-/);
  const [reference] = /APP-[A-Z0-9]{4}-[A-Z0-9]{4}/.exec(await main.innerText())!;

  await openReady(page, '/bn/admission/progress');
  await page.locator('input[name=reference]').fill(reference.toLowerCase());
  await page.locator('input[name=dateOfBirth]').fill('2015-04-12');
  await page.locator('button[type=submit]').tap();
  await expect(main).toContainText(reference);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});

test('the form on a phone asks for both consents, shows which one is missing, and sends once', async ({
  page,
  context,
}) => {
  test.slow();
  await context.clearCookies();
  const sent: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && /admissions\/applications$/.test(request.url())) {
      sent.push(request.url());
    }
  });
  await fillInByTouch(page);
  await expect(page).toHaveURL(/step=5/);
  const main = page.getByRole('main');
  const [accurate, privacy] = [
    main.getByRole('checkbox').first(),
    main.getByRole('checkbox').last(),
  ];
  const complaint = main.getByText('আবেদন পাঠাতে দুটি ঘরেই টিক দিন');
  await expect(complaint).toHaveCount(0);

  // Without any consent nothing is sent, and both boxes are pointed out.
  await sendByTouch(page);
  await expect(complaint).toBeVisible();
  await expect(accurate).toBeFocused();
  await expect(accurate).toHaveAttribute('aria-invalid', 'true');
  await expect(privacy).toHaveAttribute('aria-invalid', 'true');
  await expect(accurate).toHaveAccessibleDescription(/দুটি ঘরেই টিক দিন/);

  // One consent is not enough. Its text works as well as the box itself.
  await main.locator('label').first().tap();
  await expect(accurate).toBeChecked();
  await expect(accurate).not.toHaveAttribute('aria-invalid');
  await expect(complaint).toBeVisible();
  await sendByTouch(page);
  await expect(privacy).toBeFocused();
  await expect(privacy).not.toBeChecked();
  expect(sent).toEqual([]);

  // The message goes as soon as both are ticked, and the application is sent once.
  await privacy.tap();
  await expect(privacy).toBeChecked();
  await expect(complaint).toHaveCount(0);
  await sendByTouch(page);
  await expect(main).toContainText(/APP-[A-Z0-9]{4}-[A-Z0-9]{4}/);
  expect(sent).toHaveLength(1);
});

test('a guardian reads the record of a child on a phone in Bangla', async ({ page, context }) => {
  await setDemo(context, { account: 'usr_shirin' });
  await openReady(page, '/bn/guardian/children');
  await page
    .getByRole('main')
    .getByRole('link', { name: /নবম শ্রেণি/ })
    .tap();
  await expect(page).toHaveURL('/bn/guardian/children/std_rajarbag_tahmid');
  await expect(page.getByRole('main')).toContainText('নবম শ্রেণি');
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});
