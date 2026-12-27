import { expect, test } from '@playwright/test';
import { horizontalOverflow, openReady, setDemo, signInAs } from './helpers';

test.beforeEach(async ({ context }) => setDemo(context, { account: 'usr_farhana' }));

/** Browsers place boxes on fractions of a pixel, so a 44px button can measure 43.99994. */
const smallestTarget = 44 - 0.01;

test('a lesson is added on a phone in Bangla, without the grid', async ({ page }) => {
  await openReady(page, '/bn/admin/timetables/routine-c11-a-1');
  const main = page.getByRole('main');
  await expect(main.locator('table').first()).toBeHidden();
  await main.getByRole('button', { name: /^সোমবার ক্লাস নেই/ }).tap();
  await main.getByRole('button', { name: /^২ নং পিরিয়ড/ }).tap();
  const form = page.getByRole('dialog');
  await form.getByRole('combobox', { name: 'বিষয়' }).tap();
  await page.getByRole('option', { name: /পদার্থবিজ্ঞান/ }).tap();
  await form.getByRole('button', { name: 'ক্লাস যোগ করুন' }).tap();
  await expect(form).toBeHidden();
  await expect(main.getByRole('button', { name: /^২ নং পিরিয়ড/ })).toContainText('পদার্থবিজ্ঞান');
  await main.getByRole('button', { name: 'খসড়া সংরক্ষণ' }).tap();
  await expect(main.getByText('সব পরিবর্তন সংরক্ষিত')).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});

test('a teacher reads the day and records progress on a phone', async ({ page, context }) => {
  await signInAs(context, 'usr_nasrin');
  await openReady(page, '/bn/teacher/routines');
  await expect(page.getByRole('main').getByText('গণিত').first()).toBeVisible();
  await openReady(page, '/bn/teacher/syllabus/syllabus-mathematics-c9-2');
  await page
    .getByRole('button', { name: /^হালনাগাদ করুন/ })
    .last()
    .tap();
  const form = page.getByRole('dialog');
  await form.locator('input[name=lessonsTaught]').fill('4');
  await form.locator('button[type=submit]').tap();
  await expect(form).toBeHidden();
  await expect(page.getByRole('main').getByText(/১০টির মধ্যে ৪টি/)).toBeVisible();
});

for (const [account, path] of [
  ['usr_farhana', '/admin/academics'],
  ['usr_farhana', '/admin/timetables'],
  ['usr_farhana', '/admin/timetables/routine-c11-a-1'],
  ['usr_farhana', '/admin/routines'],
  ['usr_farhana', '/admin/substitutes'],
  ['usr_farhana', '/admin/periods'],
  ['usr_farhana', '/admin/syllabus/syllabus-mathematics-c9-2'],
  ['usr_nasrin', '/teacher/routines'],
  ['usr_nasrin', '/teacher/planning'],
] as const) {
  test(`main controls on ${path} are at least 44px tall`, async ({ page, context }) => {
    await signInAs(context, account);
    await openReady(page, `/en${path}`);
    const small = await page.locator('header button, main button, nav a, nav button').evaluateAll(
      (nodes, least) =>
        nodes
          .map((node) => ({
            box: node.getBoundingClientRect(),
            name: node.getAttribute('aria-label') ?? node.textContent,
            choice: ['radio', 'checkbox'].includes(node.getAttribute('role') ?? ''),
          }))
          .filter(({ box, choice }) => !choice && box.width > 0 && box.height < least)
          .map(({ box, name }) => `${name}: ${box.height}`),
      smallestTarget,
    );
    expect(small).toEqual([]);
  });
}
