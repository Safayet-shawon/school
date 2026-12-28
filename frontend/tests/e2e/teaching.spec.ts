import { expect, test, type Page } from '@playwright/test';
import {
  answerOf,
  horizontalOverflow,
  openReady,
  ownRecords,
  responds,
  setDemo,
  signInAs,
  tablesTooWide,
} from './helpers';

test.beforeEach(async ({ context }) => setDemo(context, { account: 'usr_nasrin' }));

/** Mathematics in Class 9, Section B, after the break of the demo day. */
const next = '2026-11-17~routine-c9-b-2~c9-b-2-5';
/** Mathematics in Class 10, Section A, that morning: started, not submitted, not recorded. */
const morning = '2026-11-17~routine-c10-a-1~c10-a-2-2';
const register = `/en/teacher/attendance/${next}`;
const submission = /\/attendance\/sessions\/[^/]+\/submission$/;

const main = (page: Page) => page.getByRole('main');
const dialog = (page: Page) => page.getByRole('dialog');
const statusOf = (page: Page, name: string, status: string) =>
  main(page)
    .getByRole('group', { name: `Status of ${name}` })
    .getByRole('button', { name: status });
const marked = (page: Page, count: number) =>
  expect(main(page).getByText(`${count} of 11 marked`)).toBeVisible();

async function changePerson(page: Page, account: string) {
  await page.goto('about:blank');
  await signInAs(page.context(), account);
}

interface Register {
  version: number;
  state: string;
  entries: { student: { id: string }; status: string }[];
}
const saved = async (page: Page) =>
  (await answerOf<Register>(page, `/attendance/sessions/${next}`)).body;
const absenceNotices = async (page: Page) =>
  (await answerOf<{ kind: string }[]>(page, '/notifications')).body.filter(
    (item) => item.kind === 'attendance',
  ).length;

/** Marks Tahmid absent, Samia late and everybody else present, and opens the review. */
async function markEveryone(page: Page) {
  await statusOf(page, 'Tahmid Rahman', 'Absent').click();
  await statusOf(page, 'Samia Karim', 'Late').click();
  await main(page).getByLabel('Minutes late').fill('12');
  await main(page).getByRole('button', { name: 'Mark the other 9 as present' }).click();
  await marked(page, 11);
  await main(page).getByRole('button', { name: 'Review' }).click();
}

test('a lesson goes from the first look to a corrected register and a completed record', async ({
  page,
}) => {
  test.slow();
  await changePerson(page, 'usr_shirin');
  await openReady(page, '/en/guardian/notices');
  const told = await absenceNotices(page);

  await changePerson(page, 'usr_nasrin');
  await openReady(page, '/en/teacher');
  await expect(main(page).getByText('Starts in 43 minutes')).toBeVisible();
  await main(page).getByRole('link', { name: 'Open classroom' }).click();
  await expect(page).toHaveURL(`/en/teacher/classroom/${next}`);
  await expect(main(page).getByText('Surface area of a cylinder')).toBeVisible();
  await expect(main(page).getByText('Progress 83%')).toBeVisible();

  await main(page).getByRole('link', { name: 'Take attendance' }).click();
  await expect(page).toHaveURL(register);
  await responds(page);
  await expect(main(page).getByRole('group', { name: /^Status of/ })).toHaveCount(11);
  await markEveryone(page);
  await expect(dialog(page).getByText('Tahmid Rahman')).toBeVisible();
  await expect(dialog(page).getByText('12 minutes late')).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Submit attendance' }).click();

  // The summary can only be read.
  await expect(main(page).getByText(/^Submitted by Nasrin Jahan/)).toBeVisible();
  await expect(main(page).getByRole('group', { name: /^Status of/ })).toHaveCount(0);
  await expect(main(page).getByText(/verified guardian.* informed/)).toBeVisible();

  await main(page).getByRole('button', { name: 'Ask for a correction' }).click();
  await dialog(page)
    .getByRole('combobox', { name: /^Student/ })
    .click();
  await page.getByRole('option', { name: /Tahmid Rahman/ }).click();
  await dialog(page)
    .getByRole('group', { name: 'Status of Tahmid Rahman' })
    .getByRole('button', { name: 'Late' })
    .click();
  await dialog(page).getByLabel('Minutes late').fill('15');
  await dialog(page).getByLabel('Reason').fill('Came in from the laboratory');
  await dialog(page).getByRole('button', { name: 'Send request' }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(main(page).getByText('A correction is waiting for a decision')).toBeVisible();
  expect((await saved(page)).entries.filter(({ status }) => status === 'absent')).toHaveLength(1);

  await changePerson(page, 'usr_shirin');
  await openReady(page, '/en/guardian/notices');
  expect(await absenceNotices(page)).toBe(told + 1);

  await changePerson(page, 'usr_mahbub');
  await openReady(page, '/en/admin/attendance/corrections');
  const request = main(page).getByRole('listitem').filter({ hasText: 'laboratory' });
  await request.getByRole('button', { name: 'Approve' }).click();
  await page
    .getByRole('alertdialog')
    .or(dialog(page))
    .getByRole('button', { name: 'Approve' })
    .click();
  await expect(request.getByText(/^Approved by Mahbub Alam/)).toBeVisible();

  await changePerson(page, 'usr_nasrin');
  await openReady(page, register);
  await expect(main(page).getByText(/Absent → 15 minutes late/)).toBeVisible();
  await expect(main(page).getByText('Corrected').first()).toBeVisible();
  expect((await saved(page)).entries.filter(({ status }) => status === 'absent')).toHaveLength(0);

  // The lesson of the morning is finished: its record and the syllabus, one after the other.
  await openReady(page, `/en/teacher/classroom/${morning}`);
  await main(page).getByRole('button', { name: 'Record lesson' }).click();
  await dialog(page).getByLabel('What was taught').fill('Worked through the second exercise.');
  await dialog(page).getByRole('checkbox', { name: 'This lesson is completed' }).check();
  await dialog(page).locator('button[type=submit]').click();
  const lessons = dialog(page).locator('input[name=lessonsTaught]');
  await expect(lessons).toBeVisible();
  const before = Number(await lessons.inputValue());
  await dialog(page).locator('button[type=submit]').click();
  await expect(dialog(page)).toBeHidden();
  await expect(main(page).getByText('Worked through the second exercise.')).toBeVisible();
  await expect(main(page).getByText(new RegExp(`^${before} of \\d+ lessons`))).toBeVisible();

  await openReady(page, '/en/teacher');
  await expect(main(page).getByText('Record what was taught')).toHaveCount(0);
  await expect(main(page).getByText('Attendance submitted')).toBeVisible();
});

test('nobody is marked silently, and a gap leads back to the student', async ({ page }) => {
  await openReady(page, register);
  await statusOf(page, 'Fahim Majumder', 'Present').click();
  await main(page).getByRole('button', { name: 'Review' }).click();
  await expect(dialog(page).getByText('10 students are not marked')).toBeVisible();
  await expect(dialog(page).getByRole('button', { name: 'Submit attendance' })).toBeDisabled();
  await dialog(page).getByRole('button', { name: 'Show them' }).click();
  await expect(main(page).getByRole('group', { name: /^Status of/ })).toHaveCount(10);
  await expect(statusOf(page, 'Samia Karim', 'Present')).toBeFocused();

  // Marking the rest is one press, and one press takes it back.
  await main(page).getByRole('button', { name: 'All 11' }).click();
  await main(page).getByRole('button', { name: 'Mark the other 10 as present' }).click();
  await marked(page, 11);
  await main(page).getByRole('button', { name: 'Undo' }).click();
  await marked(page, 1);
});

test('the keyboard alone takes attendance, and search and filters find students', async ({
  page,
}) => {
  await openReady(page, register);
  await statusOf(page, 'Fahim Majumder', 'Present').focus();
  // Every mark goes on to the next student. A late one stays, for the minutes.
  for (const key of ['p', 'a', 'e', 'l']) {
    await page.keyboard.press(key);
  }
  await marked(page, 4);
  await expect(statusOf(page, 'Samia Karim', 'Absent')).toHaveAttribute('aria-pressed', 'true');
  await expect(statusOf(page, 'Mehedi Mia', 'Excused')).toHaveAttribute('aria-pressed', 'true');
  await expect(statusOf(page, 'Farzana Siddique', 'Late')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('u');
  await marked(page, 3);

  await main(page).getByRole('button', { name: 'Absent 1' }).click();
  await expect(main(page).getByRole('group', { name: /^Status of/ })).toHaveCount(1);
  await main(page).getByRole('button', { name: 'All 11' }).click();
  // Letters typed into the search are words, not marks.
  await main(page).getByRole('searchbox').fill('pal');
  await marked(page, 3);
  await main(page).getByRole('searchbox').fill('12');
  await expect(statusOf(page, 'Tahmid Rahman', 'Present')).toBeVisible();
  await expect(main(page).getByRole('group', { name: /^Status of/ })).toHaveCount(1);
});

test('a lost answer is sent again without a second submission or a second notice', async ({
  page,
}) => {
  test.slow();
  await changePerson(page, 'usr_shirin');
  await openReady(page, '/en/guardian/notices');
  const told = await absenceNotices(page);
  await changePerson(page, 'usr_nasrin');
  await openReady(page, register);
  await markEveryone(page);
  let sent = 0;
  await page.route(submission, async (route) => {
    sent += 1;
    // First the request is lost, then only its answer is.
    if (sent === 1) return route.abort();
    if (sent === 2) {
      await route.fetch();
      return route.abort();
    }
    return route.continue();
  });
  await dialog(page).getByRole('button', { name: 'Submit attendance' }).click();
  await expect(dialog(page).getByText('Your marks are still here')).toBeVisible();
  expect((await saved(page)).state).not.toBe('submitted');
  await dialog(page).getByRole('button', { name: 'Try again' }).click();
  await expect.poll(() => sent).toBe(2);
  await expect(dialog(page).getByRole('button', { name: 'Try again' })).toBeEnabled();
  const { version, state } = await saved(page);
  expect(state).toBe('submitted');
  await dialog(page).getByRole('button', { name: 'Try again' }).click();
  await expect(main(page).getByText(/^Submitted by Nasrin Jahan/)).toBeVisible();
  expect((await saved(page)).version).toBe(version);

  await changePerson(page, 'usr_shirin');
  await openReady(page, '/en/guardian/notices');
  expect(await absenceNotices(page)).toBe(told + 1);
});

test('unsaved marks survive a reload, and can be discarded on purpose', async ({ page }) => {
  page.on('dialog', (asked) => void asked.accept());
  await openReady(page, register);
  await statusOf(page, 'Samia Karim', 'Absent').click();
  await marked(page, 1);
  await page.reload();
  await responds(page);
  await expect(main(page).getByText(/^Your unsaved marks from .* are back$/)).toBeVisible();
  await expect(statusOf(page, 'Samia Karim', 'Absent')).toHaveAttribute('aria-pressed', 'true');

  await main(page).getByRole('button', { name: 'Discard', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Discard' }).click();
  await marked(page, 0);
  await page.reload();
  await responds(page);
  await marked(page, 0);
});

test('a register that changed elsewhere is never overwritten', async ({ page }) => {
  await openReady(page, register);
  await statusOf(page, 'Samia Karim', 'Absent').click();
  const { version, entries } = await saved(page);
  const answer = await page.request.put(`/api/v1/attendance/sessions/${next}`, {
    data: {
      version,
      entries: entries.map(({ student }) => ({
        studentId: student.id,
        status: 'present',
        minutesLate: null,
        leftAt: null,
        note: '',
      })),
    },
  });
  expect(answer.status()).toBe(200);
  await main(page).getByRole('button', { name: 'Save draft' }).click();
  await expect(main(page).getByText('Somebody else changed this register')).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'Review' })).toBeDisabled();
  await main(page).getByRole('button', { name: 'Load latest version' }).click();
  await marked(page, 11);
  await expect(statusOf(page, 'Samia Karim', 'Present')).toHaveAttribute('aria-pressed', 'true');
});

test('homework is followed up student by student, and only then reviewed', async ({ page }) => {
  await openReady(page, '/en/teacher');
  await main(page)
    .getByRole('button', { name: /Follow up homework: 3 students open/ })
    .click();
  const reviewed = dialog(page).getByRole('checkbox', { name: 'I have looked through this work' });
  await expect(reviewed).toBeDisabled();
  await dialog(page).getByRole('button', { name: 'Mark the other 3 as done' }).click();
  await reviewed.check();
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(main(page).getByText(/Follow up homework/)).toHaveCount(0);
  await openReady(page, '/en/teacher/planning?tab=homework');
  await main(page).getByText('Earlier', { exact: true }).click();
  await expect(
    main(page).getByRole('listitem').filter({ hasText: 'Marks of the class test' }).first(),
  ).toContainText('Reviewed');
});

test('other teachers, students and institutions reach none of it', async ({ page }) => {
  await ownRecords(page);
  const paths = [
    `/attendance/sessions/${next}`,
    `/classroom/${next}`,
    '/me/classes/c9-b',
    '/homework/work-3/follow-up',
  ];
  await changePerson(page, 'usr_delwar');
  await page.goto(register);
  await expect(main(page).getByRole('group', { name: /^Status of/ })).toHaveCount(0);
  await expect(page.getByText('Fahim Majumder')).toHaveCount(0);
  for (const path of paths) expect((await answerOf(page, path)).status, path).toBe(404);

  await changePerson(page, 'usr_tahmid');
  await page.goto(register);
  await expect(page).toHaveURL(/unauthorized/);
  for (const path of paths) {
    expect([403, 404], path).toContain((await answerOf(page, path)).status);
  }
  await page.context().clearCookies({ name: 'zs_demo_account' });
  await setDemo(page.context(), { tenant: 'meghna', account: 'usr_nasrin' });
  for (const path of paths) {
    expect([401, 403, 404], path).toContain((await answerOf(page, path)).status);
  }
});

test('the sections of a day keep every figure and their state at each width', async ({ page }) => {
  await changePerson(page, 'usr_farhana');
  for (const [locale, states] of [
    ['en', ['Missing', 'Submitted']],
    ['bn', ['বাকি আছে', 'জমা হয়েছে']],
  ] as const) {
    await openReady(page, `/${locale}/admin/attendance`);
    const table = main(page).getByRole('table').last();
    for (const width of [360, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      // Every section says once where its register stands, in whichever place there is room.
      const shown = table
        .getByText(new RegExp(`^(${states.join('|')})$`))
        .filter({ visible: true });
      await expect(shown, `${locale} states at ${width}px`).toHaveCount(6);
      if (width >= 768) {
        const [head] = await table.getByRole('row').all();
        const columns = width < 1280 ? 7 : 8;
        await expect(head!.getByRole('columnheader')).toHaveCount(columns);
      }
      expect(await horizontalOverflow(page), `overflow at ${width}px`).toBeLessThanOrEqual(0);
      expect(await tablesTooWide(page), `tables at ${width}px`).toEqual([]);
    }
  }
});

test('the office reads the day from the registers and downloads it', async ({ page }) => {
  await changePerson(page, 'usr_farhana');
  await openReady(page, '/en/admin/attendance');
  await expect(main(page).getByText('4 of 6 registers submitted')).toBeVisible();
  await expect(main(page).getByText('36 of 39 students counted')).toBeVisible();
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    main(page).getByRole('button', { name: 'Download CSV' }).click(),
  ]);
  expect(file.suggestedFilename()).toMatch(/2026-11-17.*\.csv$/);
  // A day without school has no figure at all.
  for (let back = 0; back < 4; back += 1) {
    await main(page).getByRole('button', { name: 'Previous day' }).click();
  }
  await expect(main(page).getByText('Friday 13 Nov')).toBeVisible();
  await expect(main(page).getByText('No attendance on this day')).toBeVisible();
  await expect(main(page).getByText('%')).toHaveCount(0);
});
