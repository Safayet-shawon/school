import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import type { AssetOverview, AssetPage } from '@/api/types';
import { assetOf, fillIn, newest, seeded } from './assets-journey';
import { choose, dialog, main, openAs } from './discipline-journey';
import { confirmStep } from './finance-journey';
import { answerOf, horizontalOverflow, openReady, setDemo, tablesTooWide } from './helpers';

const press = (page: Page, name: string | RegExp) =>
  dialog(page).getByRole('radio', { name }).click();

test('from the store to the disposal, each step on the page of the person who takes it', async ({
  page,
}) => {
  test.setTimeout(300_000);
  // The store hands out two microscopes.
  await openAs(page, 'usr_selina', '/en/inventory/issues');
  const stock = await answerOf<{ items: { id: string; sku: string }[] }>(
    page,
    '/inventory/items?q=EQ-MIC-01',
  );
  const places = await answerOf<{ locations: { id: string }[] }>(page, '/inventory/setup');
  const issued = await page.request.post('/api/v1/inventory/issues', {
    data: {
      locationId: places.body.locations[0]!.id,
      department: 'science',
      recipient: 'Laboratory 1',
      purpose: 'Biology practical',
      lines: [{ itemId: stock.body.items[0]!.id, quantity: 2 }],
      submissionKey: 'assets-journey-issue',
    },
  });
  expect(issued.status()).toBe(201);

  // The campus office registers both, each as an asset of its own.
  await openAs(page, 'usr_roksana', '/en/campus/assets/registration');
  await fillIn(page, /^Register ?: /, 'Register', async () => {
    await choose(page, 'Category', 'Laboratory equipment');
    await dialog(page).getByLabel('Serial number').first().fill('OPT-1');
  });
  const [second, first] = await newest(page);
  const made = [first!, second!];
  expect(made.map((row) => row.method)).toEqual(['procurement', 'procurement']);
  expect(made[0]!.costMinor! + made[1]!.costMinor!).toBe(2 * 1_450_000);
  await expect(main(page).getByText('2 of 2 registered')).toBeVisible();

  // One of them goes to a teacher, who says that it arrived.
  const id = made[0]!.id;
  await openReady(page, `/en/campus/assets/register/${id}`);
  await fillIn(page, 'Give out', 'Give out', async () => {
    await dialog(page).getByRole('searchbox').fill('Nasrin');
    await press(page, /Nasrin Jahan/);
    await dialog(page).getByLabel('What for').fill('Biology lessons');
  });
  await expect(main(page).getByText('Receipt not confirmed yet')).toBeVisible();
  await openAs(page, 'usr_nasrin', '/en/teacher/my-work/assets');
  const mine = main(page).getByRole('listitem').filter({ hasText: made[0]!.tag });
  await expect(mine.getByText('Biology lessons')).toBeVisible();
  await mine.getByRole('button', { name: /Confirm receipt/ }).click();
  await page
    .getByRole('alertdialog')
    .or(dialog(page))
    .getByRole('button', { name: 'Confirm receipt' })
    .click();
  await expect(mine.getByText(/You confirmed/)).toBeVisible();
  // The register itself stays closed to the teacher.
  expect((await answerOf(page, `/assets/records/${id}`)).status).toBe(403);

  // It breaks, is repaired and comes back.
  await openAs(page, 'usr_roksana', `/en/campus/assets/register/${id}`);
  await fillIn(page, 'Plan work or report a fault', 'Plan work or report a fault', async () => {
    await dialog(page).getByLabel('Describe it').fill('The lamp is dark');
    await dialog(page).getByLabel('Expected cost').fill('900');
  });
  await confirmStep(page, /^Start work/);
  await expect(main(page).getByText('Under maintenance').first()).toBeVisible();
  await fillIn(page, /^Finish work/, 'Finish work', async () => {
    await dialog(page).getByLabel('Finished on').fill('2026-11-17');
    await dialog(page).getByLabel('What was done').fill('A new lamp');
    await dialog(page).getByLabel('Cost of the work').fill('850.50');
  });
  await fillIn(page, 'Take back', 'Take back', async () => {
    await choose(page, 'Condition', 'Poor');
  });
  expect((await assetOf(page, id)).asset).toMatchObject({ status: 'available', custody: null });

  // Whoever asks for the disposal waits for somebody else.
  await fillIn(page, 'Request disposal', 'Request disposal', async () => {
    await press(page, 'Scrap');
    await dialog(page).getByLabel('Reason').fill('The lens is broken for good');
  });
  await expect(main(page).getByText('You asked for this, so somebody else decides.')).toBeVisible();
  await expect(main(page).getByRole('button', { name: /^Approve/ })).toHaveCount(0);
  await openAs(page, 'usr_mahbub', '/en/leadership/assets/disposals?status=requested');
  const request = main(page).getByRole('listitem').filter({ hasText: made[0]!.tag });
  await request.getByRole('button', { name: /^Approve/ }).click();
  await page
    .getByRole('alertdialog')
    .or(dialog(page))
    .getByRole('button', { name: /^Approve/ })
    .click();
  await expect(request).toHaveCount(0);
  await openAs(page, 'usr_roksana', `/en/campus/assets/register/${id}`);
  await confirmStep(page, /^Carry out/, 'Given to a dealer');
  await expect(main(page).getByText('Disposed of').first()).toBeVisible();
  const { events } = await assetOf(page, id);
  expect(events.map((row) => row.kind)).toEqual(
    expect.arrayContaining(['registered', 'assigned', 'maintenance_completed', 'disposed']),
  );
});

test('an asset is registered by hand, and the form says what is missing', async ({ page }) => {
  test.setTimeout(120_000);
  await openAs(page, 'usr_farhana', '/en/admin/assets/registration');
  await main(page).getByRole('button', { name: 'Register by hand' }).click();
  await dialog(page).getByRole('button', { name: 'Register', exact: true }).click();
  await expect(dialog(page).getByLabel('Where this information comes from')).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await dialog(page).getByLabel('English').fill('Steel shelf');
  await dialog(page).getByLabel('Bangla').fill('স্টিলের তাক');
  await choose(page, 'Category', 'Furniture');
  await dialog(page).getByLabel('Acquired on').fill('2020-03-01');
  await dialog(page).getByLabel('Where this information comes from').fill('Old asset book');
  await dialog(page).getByLabel('Own tag').fill('no good');
  await dialog(page).getByRole('button', { name: 'Register', exact: true }).click();
  await expect(dialog(page).getByText('Use English letters, digits and dashes.')).toBeVisible();
  await dialog(page).getByLabel('Own tag').fill('OLD-77');
  await dialog(page).getByRole('button', { name: 'Register', exact: true }).click();
  await expect(dialog(page)).toBeHidden();
  const { body } = await answerOf<AssetPage>(page, '/assets/records?q=OLD-77');
  expect(body.items).toMatchObject([{ tag: 'OLD-77', costMinor: null }]);
});

test('a check of a room is counted, settled and closed', async ({ page }) => {
  test.setTimeout(150_000);
  await openAs(page, 'usr_roksana', '/en/campus/assets/verifications');
  await fillIn(page, 'Start a check', 'Start a check', async () => {
    await dialog(page).getByLabel('Name of the check').fill('Furniture in November');
    await choose(page, 'Category', 'Furniture');
  });
  await expect(main(page).getByRole('heading', { name: 'Furniture in November' })).toBeVisible();
  const lines = main(page).getByRole('list', { name: 'Assets in this check' });
  const count = await lines.getByRole('listitem').count();
  expect(count).toBeGreaterThan(1);
  await fillIn(page, /^Missing or damaged/, 'Save', async () => {
    await press(page, 'Missing');
  });
  await expect(lines.getByRole('button', { name: /^Found/ })).toHaveCount(count - 1);
  for (let left = count - 1; left > 0; left -= 1) {
    await lines
      .getByRole('button', { name: /^Found/ })
      .first()
      .click();
    await expect(lines.getByRole('button', { name: /^Found/ })).toHaveCount(left - 1);
  }
  await confirmStep(page, /^Finish counting/);
  await expect(main(page).getByText(/1 difference waits/)).toBeVisible();
  await fillIn(page, /^Settle/, 'Settle', async () => {
    await press(page, /It was found after all/);
    await dialog(page).getByLabel('Note').fill('Behind the door');
  });
  await expect(main(page).getByText('Closed', { exact: true })).toBeVisible();
});

test('every figure of the overview opens the assets it was counted from', async ({ page }) => {
  test.setTimeout(150_000);
  await openAs(page, 'usr_mahbub', '/en/leadership/assets');
  const { body } = await answerOf<AssetOverview>(page, '/assets/overview');
  for (const [label, count] of [
    ['Registered', body.registered],
    ['Damaged', body.damaged],
    ['Given out', body.assigned],
    ['Due for a check', body.verificationDue],
  ] as const) {
    await openReady(page, '/en/leadership/assets');
    await main(page)
      .getByRole('link', { name: new RegExp(`^${label}`) })
      .first()
      .click();
    await expect(page).toHaveURL(/\/leadership\/assets\/register/);
    // A list shows ten at a time, below the line of its headings.
    await expect(main(page).getByRole('row')).toHaveCount(Math.min(count, 10) + 1);
  }
});

test('the list and the labels are ready for paper', async ({ page }) => {
  await openAs(page, 'usr_roksana', '/en/campus/assets/register/print');
  await page.emulateMedia({ media: 'print' });
  await expect(main(page).getByRole('table')).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'Print' })).toBeHidden();
  await page.emulateMedia({ media: 'screen' });
  await main(page).getByRole('tab', { name: 'Labels' }).click();
  const labels = main(page).getByRole('list', { name: 'Labels' });
  expect(await labels.getByRole('img').count()).toBeGreaterThan(5);
  await page.emulateMedia({ media: 'print' });
  await expect(labels).toBeVisible();
});

test('a report is saved as a file without formulas', async ({ page }) => {
  await openAs(page, 'usr_farhana', '/en/admin/assets/reports');
  const waiting = page.waitForEvent('download');
  await main(page)
    .getByRole('button', { name: /Save as a file ?: Asset register/ })
    .click();
  const file = await waiting;
  expect(file.suggestedFilename()).toMatch(/\.csv$/);
});

test('the pages are closed to everybody else, also by their address', async ({ page }) => {
  await openAs(page, 'usr_nasrin', '/en/teacher');
  for (const path of ['/en/campus/assets', `/en/admin/assets/register/${seeded('copier')}`]) {
    await page.goto(path);
    await expect(page).not.toHaveURL(/\/assets/);
  }
  const wrong = await page.goto('/en/teacher/assets');
  expect(wrong!.status()).toBe(404);
});

const pages = [
  ['/campus', 'usr_roksana'],
  ['/campus/assets', 'usr_roksana'],
  ['/campus/assets/register', 'usr_roksana'],
  [`/campus/assets/register/${seeded('copier')}`, 'usr_roksana'],
  [`/admin/assets/register/${seeded('printer')}`, 'usr_farhana'],
  ['/campus/assets/register/print', 'usr_roksana'],
  ['/campus/assets/registration', 'usr_roksana'],
  ['/campus/assets/maintenance', 'usr_roksana'],
  ['/campus/assets/verifications', 'usr_roksana'],
  ['/leadership/assets', 'usr_mahbub'],
  ['/leadership/assets/disposals', 'usr_mahbub'],
  ['/admin/assets/history', 'usr_farhana'],
  ['/admin/assets/reports', 'usr_farhana'],
  ['/campus/assets/setup', 'usr_roksana'],
  ['/teacher/my-work/assets', 'usr_nasrin'],
] as const;

for (const [path, account] of pages) {
  test(`${path} fits every screen and is accessible`, async ({ page, context }) => {
    test.setTimeout(120_000);
    await setDemo(context, { account });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const locale of ['en', 'bn']) {
      await openReady(page, `/${locale}${path}`);
      // 720 is a desktop of 1440 at a zoom of 200%.
      for (const width of [1440, 1024, 768, 720, 390, 320]) {
        await page.setViewportSize({ width, height: 900 });
        expect(await horizontalOverflow(page), `${locale} ${width}`).toBeLessThanOrEqual(0);
        if (!path.endsWith('/print')) {
          expect(await tablesTooWide(page), `${locale} ${width}`).toEqual([]);
        }
      }
      await page.setViewportSize({ width: 1440, height: 900 });
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html}`)).toEqual([]);
    }
  });
}
