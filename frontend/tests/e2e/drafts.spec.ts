import { expect, test, type Page } from '@playwright/test';
import { answerOf, openReady, responds, setDemo, signInAs } from './helpers';

test.beforeEach(async ({ context, page }) => {
  await setDemo(context, { account: 'usr_farhana' });
  // The browser asks before it leaves unsaved work. Here the person says yes.
  page.on('dialog', (dialog) => void dialog.accept());
});

const path = '/en/admin/timetables/routine-c11-a-1';
const main = (page: Page) => page.getByRole('main');
const lesson = 'Sunday, Period 4';
const cell = (page: Page) =>
  main(page)
    .locator('table')
    .getByRole('button', { name: new RegExp(`${lesson}\\b`) });
const back = (page: Page) => main(page).getByText('Your unsaved changes are back');
const outdated = (page: Page) => main(page).getByText('Unsaved changes were not brought back');
const kept = (page: Page) =>
  page.evaluate(() => Object.keys(sessionStorage).filter((key) => key.startsWith('zs-draft')));

/** Takes the physics lesson out and does not save. */
async function edit(page: Page) {
  await openReady(page, path);
  await expect(cell(page)).toContainText('Physics');
  await cell(page).focus();
  await page.keyboard.press('Delete');
  await expect(cell(page)).not.toContainText('Physics');
  await expect(main(page).getByText('a reload will not lose them')).toBeVisible();
}

async function reload(page: Page) {
  await page.reload();
  await responds(page);
}

/** Saves a newer version, with another room for the last lesson, the way a second person would. */
async function saveElsewhere(page: Page) {
  const { body } = await answerOf<{
    version: number;
    templateId: string;
    entries: { roomId: string | null }[];
  }>(page, '/timetables/routine-c11-a-1');
  const { version, templateId, entries } = body;
  const last = entries.at(-1)!;
  last.roomId = last.roomId ? null : 'room-502';
  const answer = await page.request.put('/api/v1/timetables/routine-c11-a-1', {
    data: { version, templateId, entries },
  });
  expect(answer.status()).toBe(200);
  return entries.length;
}

test('unsaved work survives a reload, can be taken back, and is gone once it is saved', async ({
  page,
}) => {
  await edit(page);
  await reload(page);
  await expect(back(page)).toBeVisible();
  await expect(cell(page)).not.toContainText('Physics');
  // It is one step of its own, so it can be undone like any other.
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(cell(page)).toContainText('Physics');
  await expect(main(page).getByText('All changes saved')).toBeVisible();
  await page.getByRole('button', { name: 'Redo' }).click();

  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(main(page).getByText('All changes saved')).toBeVisible();
  expect(await kept(page)).toEqual([]);
  await reload(page);
  await expect(cell(page)).not.toContainText('Physics');
  await expect(back(page)).toHaveCount(0);
});

test('discarding brings the saved lessons back for good', async ({ page }) => {
  await edit(page);
  await reload(page);
  await page.getByRole('button', { name: 'Discard changes' }).click();
  await expect(cell(page)).toContainText('Physics');
  expect(await kept(page)).toEqual([]);
  await reload(page);
  await expect(cell(page)).toContainText('Physics');
  await expect(back(page)).toHaveCount(0);
});

test('old work never covers what someone else has saved since', async ({ page }) => {
  await edit(page);
  const lessons = await saveElsewhere(page);
  await reload(page);
  await expect(outdated(page)).toBeVisible();
  await expect(cell(page)).toContainText('Physics');
  await expect(page.getByRole('button', { name: 'Save draft' })).toHaveCount(0);
  await page.getByRole('button', { name: 'OK', exact: true }).click();
  await expect(outdated(page)).toHaveCount(0);

  // The same while the page stays open: saving is refused, and nothing on either side is lost.
  await cell(page).focus();
  await page.keyboard.press('Delete');
  await saveElsewhere(page);
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(main(page).getByRole('alert').first()).toContainText('Someone else changed this');
  await expect(cell(page)).not.toContainText('Physics');
  const { body } = await answerOf<{ entries: object[] }>(page, '/timetables/routine-c11-a-1');
  expect(body.entries).toHaveLength(lessons);
  await main(page).getByRole('alert').getByRole('button').first().click();
  await expect(cell(page)).toContainText('Physics');
  await expect(main(page).getByText('All changes saved')).toBeVisible();
  expect(await kept(page)).toEqual([]);
});

test('unsaved work stays with its person and its school', async ({ page, context }) => {
  test.slow();
  await edit(page);
  // Another school has a routine with the same name. Nothing comes over.
  await page.goto('about:blank');
  await setDemo(context, { tenant: 'shapla' });
  await openReady(page, '/en/admin');
  await page.goto('about:blank');
  await setDemo(context, { tenant: 'rajarbag' });
  await openReady(page, path);
  await expect(back(page)).toBeVisible();

  // Somebody else signs in on this computer without the first one signing out.
  await page.goto('about:blank');
  await signInAs(context, 'usr_mahbub');
  await openReady(page, path);
  await expect(cell(page)).toContainText('Physics');
  await expect(back(page)).toHaveCount(0);
  expect(await kept(page)).toEqual([]);

  // Signing out removes everything that was kept.
  await page.goto('about:blank');
  await signInAs(context, 'usr_farhana');
  await edit(page);
  expect(await kept(page)).toHaveLength(1);
  await page
    .getByRole('button', { name: /Farhana/ })
    .first()
    .click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login/);
  expect(await kept(page)).toEqual([]);
});
