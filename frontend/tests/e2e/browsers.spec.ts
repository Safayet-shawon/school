import { expect, test, type Page } from '@playwright/test';
import { paperJourney, reportJourney } from './ai-journey';
import { nextClass, openAs, reportIncident } from './discipline-journey';
import {
  answerOf,
  horizontalOverflow,
  openReady,
  setDemo,
  signInAs,
  tablesTooWide,
} from './helpers';

/*
 * What browsers do in their own way: dragging, focus, date and time fields, fonts and layout.
 * Runs in Chromium, Firefox and WebKit. WebKit is the engine of Safari, but this is not
 * Safari itself, and no real device takes part.
 */
test.beforeEach(async ({ context }) => setDemo(context, { account: 'usr_farhana' }));

const main = (page: Page) => page.getByRole('main');
const place = (page: Page, day: string, period: number) =>
  main(page)
    .locator('table')
    .getByRole('button', { name: new RegExp(`${day}, Period ${period}\\b`) });
const draft = '/en/admin/timetables/routine-c11-a-1';

test('a lesson is moved by dragging, and by pressing a subject and then a place', async ({
  page,
}) => {
  await openReady(page, draft);
  const [from, to] = [place(page, 'Sunday', 4), place(page, 'Tuesday', 6)];
  await to.scrollIntoViewIfNeeded();
  const [a, b] = [(await from.boundingBox())!, (await to.boundingBox())!];
  await page.mouse.move(a.x + 40, a.y + 30);
  await page.mouse.down();
  await page.mouse.move(a.x + 60, a.y + 40, { steps: 5 });
  await page.mouse.move(b.x + 40, b.y + 30, { steps: 10 });
  await page.mouse.up();
  await expect(to).toContainText('Physics');
  await expect(from).not.toContainText('Physics');

  // The way without dragging, for a hand or a browser that drags badly.
  const subject = main(page).getByRole('button', { name: /^Physics/, pressed: false });
  await subject.click();
  await expect(main(page).getByRole('button', { name: /^Physics/, pressed: true })).toBeVisible();
  await place(page, 'Monday', 2).click();
  await expect(place(page, 'Monday', 2)).toContainText('Physics');

  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(main(page).getByText('All changes saved')).toBeVisible();
  const { body } = await answerOf<{ entries: { weekday: number; periodId: string }[] }>(
    page,
    '/timetables/routine-c11-a-1',
  );
  expect(body.entries).toContainEqual(expect.objectContaining({ weekday: 2, periodId: 'p6' }));
  expect(body.entries).toContainEqual(expect.objectContaining({ weekday: 1, periodId: 'p2' }));
});

test('the week is edited with the keyboard, and focus comes back from a dialog', async ({
  page,
}) => {
  await openReady(page, draft);
  await place(page, 'Sunday', 4).focus();
  await page.keyboard.press('ArrowRight');
  const monday = place(page, 'Monday', 4);
  await expect(monday).toBeFocused();
  await page.keyboard.press('Enter');
  const form = page.getByRole('dialog');
  await expect(form).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(form).toBeHidden();
  await expect(monday).toBeFocused();

  await page.keyboard.press('Enter');
  await form.getByRole('combobox', { name: 'Subject' }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('option', { name: /^Physics/ }).focus();
  await page.keyboard.press('Enter');
  await form.getByRole('button', { name: 'Add lesson' }).focus();
  await page.keyboard.press('Enter');
  await expect(form).toBeHidden();
  await expect(monday).toContainText('Physics');
  await expect(monday).toBeFocused();
  await page.keyboard.press('Delete');
  await expect(monday).not.toContainText('Physics');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(monday).toContainText('Physics');
});

test('unsaved work comes back after a reload', async ({ page }) => {
  page.on('dialog', (dialog) => void dialog.accept());
  await openReady(page, draft);
  await place(page, 'Sunday', 4).focus();
  await page.keyboard.press('Delete');
  await expect(main(page).getByText('a reload will not lose them')).toBeVisible();
  await page.reload();
  await expect(main(page).getByText('Your unsaved changes are back')).toBeVisible();
  await expect(place(page, 'Sunday', 4)).not.toContainText('Physics');
});

test('time fields, counters and messages of a form', async ({ page }) => {
  await openReady(page, '/en/admin/periods');
  await page.getByRole('button', { name: /^Copy/ }).first().click();
  const form = page.getByRole('dialog');
  await form.locator('input[name="name.en"]').fill('Winter plan');
  await form.locator('input[name="name.bn"]').fill('শীতের সময়সূচি');
  const start = form.getByLabel('Starts at').nth(1);
  const right = await start.inputValue();
  await start.fill('08:01');
  await form.locator('button[type=submit]').click();
  await expect(form.getByText('The times overlap.')).toBeVisible();
  await start.fill(right);
  await form.locator('button[type=submit]').click();
  await expect(form).toBeHidden();
  await expect(main(page).getByText('Winter plan', { exact: true })).toBeVisible();
});

test('a date is written, checked and saved, and a missing one is named', async ({ page }) => {
  await openReady(page, '/en/admin/syllabus/syllabus-bangla-c9-1');
  await page.getByRole('button', { name: 'Add chapter' }).first().click();
  const form = page.getByRole('dialog');
  await form.locator('input[name="title.en"]').fill('Letter writing');
  await form.locator('input[name="title.bn"]').fill('পত্র লিখন');
  await form.getByRole('combobox', { name: 'Term', exact: true }).click();
  await page.getByRole('option', { name: 'Final term' }).click();
  const date = form.getByLabel('Finish by');
  await form.locator('button[type=submit]').click();
  await expect(date).toHaveAttribute('aria-invalid', 'true');
  await expect(date).toBeFocused();
  await date.fill('2026-11-25');
  await form.locator('button[type=submit]').click();
  await expect(form).toBeHidden();
  await expect(main(page).getByText('Letter writing').first()).toBeVisible();
});

test('Bangla is drawn with its own font, and no page or table is too wide', async ({ page }) => {
  test.slow();
  for (const path of ['/admin/academics', '/admin/timetables/routine-c11-a-1', '/admin/routines']) {
    await openReady(page, `/bn${path}`);
    await page.evaluate(() => document.fonts.ready);
    const loaded = await page.evaluate(() =>
      [...document.fonts].filter((font) => font.status === 'loaded').map((font) => font.family),
    );
    expect(loaded.join(), path).toContain('Bengali');
    for (const width of [360, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await horizontalOverflow(page), `${path} at ${width}px`).toBeLessThanOrEqual(0);
      expect(await tablesTooWide(page), `${path} at ${width}px`).toEqual([]);
    }
  }
});

test('attendance is marked by keyboard, checked and submitted', async ({ page, context }) => {
  await signInAs(context, 'usr_nasrin');
  await openReady(page, '/en/teacher/attendance/2026-11-17~routine-c9-b-2~c9-b-2-5');
  const status = (name: string, value: string) =>
    main(page)
      .getByRole('group', { name: `Status of ${name}` })
      .getByRole('button', { name: value });
  await status('Fahim Majumder', 'Present').focus();
  await page.keyboard.press('p');
  await page.keyboard.press('a');
  await expect(status('Mehedi Mia', 'Present')).toBeFocused();
  await main(page).getByRole('button', { name: 'Mark the other 9 as present' }).click();
  await main(page).getByRole('button', { name: 'Review' }).click();
  const check = page.getByRole('dialog');
  await expect(check.getByText('Samia Karim')).toBeVisible();
  await check.getByRole('button', { name: 'Submit attendance' }).click();
  await expect(main(page).getByText(/^Submitted by Nasrin Jahan/)).toBeVisible();
});

test('an incident is reported and its work reviewed in the next class', async ({ page }) => {
  await openAs(page, 'usr_sadia', '/en/teacher/discipline/new');
  await reportIncident(page, 'The essay was not handed in.');
  await openAs(page, 'usr_nasrin', `/en/teacher/classroom/${nextClass}`);
  const work = main(page).getByRole('listitem').filter({ hasText: 'Write the essay again.' });
  await work.getByRole('button', { name: 'Review the work' }).click();
  await page
    .getByRole('dialog')
    .getByRole('radio', { name: /Yes, completed/ })
    .click();
  await page.getByRole('dialog').getByRole('button', { name: 'Save review' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(work.getByRole('button', { name: 'Review the work' })).toHaveCount(0);
});

test('the shop sells and the payroll opens, in both languages', async ({ page, context }) => {
  test.slow();
  await signInAs(context, 'usr_selina');
  await openReady(page, '/en/inventory/sell');
  const search = main(page).getByRole('searchbox', { name: 'Search or scan' });
  await search.fill('BK-MAT-09');
  await search.press('Enter');
  await expect(search).toHaveValue('');
  await main(page).getByLabel('Cash received').fill('200');
  await page.keyboard.press('F9');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cash received, sell' }).click();
  await expect(main(page).getByText(/Give back/)).toBeVisible();

  for (const [account, path] of [
    ['usr_selina', '/bn/inventory/sell'],
    ['usr_anis', '/bn/hr/payroll'],
    ['usr_anis', '/en/hr/attendance'],
    ['usr_jahangir', '/bn/finance/salaries'],
    ['usr_jahangir', '/en/finance/payables'],
  ] as const) {
    await signInAs(context, account);
    await openReady(page, path);
    for (const width of [360, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(await horizontalOverflow(page), `${path} at ${width}px`).toBeLessThanOrEqual(0);
      expect(await tablesTooWide(page), `${path} at ${width}px`).toEqual([]);
    }
  }
});

test('a simulated AI paper is written, edited and handed over', async ({ page }) => {
  test.setTimeout(150_000);
  const { paperId } = await paperJourney(page);
  expect(paperId).toBeTruthy();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});

test('a simulated AI report is checked, published and read by the guardian', async ({ page }) => {
  test.setTimeout(150_000);
  await reportJourney(page);
});
