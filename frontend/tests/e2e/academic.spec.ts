import { expect, test, type Locator, type Page } from '@playwright/test';
import { answerOf, openReady, ownRecords, setDemo, signInAs } from './helpers';

test.beforeEach(async ({ context }) => setDemo(context, { account: 'usr_farhana' }));

const drawer = (page: Page) => page.getByRole('dialog');
const main = (page: Page) => page.getByRole('main');

/** Leaves the page first, so a request that is still running cannot answer for someone else. */
async function changePerson(page: Page, account: string) {
  await page.goto('about:blank');
  await signInAs(page.context(), account);
}

async function pick(page: Page, within: Locator, label: string | RegExp, option: string | RegExp) {
  await within.getByRole('combobox', { name: label, exact: true }).click();
  await page.getByRole('option', { name: option }).first().click();
}

async function submit(page: Page) {
  await drawer(page).locator('button[type=submit]').click();
  await expect(drawer(page)).toBeHidden();
}

const grid = (page: Page, section: string) =>
  page.getByRole('region', { name: `Week of ${section}` });
/** The place of a period in the week, by its day and number. */
const place = (page: Page, day: string, period: number) =>
  main(page)
    .locator('table')
    .getByRole('button', { name: new RegExp(`${day}, Period ${period}\\b`) });
const conflicts = (page: Page) => page.getByRole('region', { name: 'Check result' });

interface Lessons {
  days: { lessons: { subject: { id: string }; cover?: { teacher: { id: string } } | null }[] }[];
}
const lessonsOf = async (page: Page, query: string) => {
  const { body } = await answerOf<Lessons>(page, `/schedule?${query}`);
  return body.days.flatMap((day) => day.lessons);
};

test('a routine goes from conflicts to publication, and a substitute joins both routines', async ({
  page,
}) => {
  test.slow();
  // The second subject of the section has no teacher. The overview says so and leads there.
  await openReady(page, '/en/admin/academics');
  await expect(main(page).getByText('Conflicts to correct')).toBeVisible();
  await openReady(page, '/en/admin/subjects?tab=mappings');
  await pick(page, main(page), 'Class', 'Class 11');
  await page
    .getByRole('button', { name: /^Edit Information and Communication Technology/ })
    .first()
    .click();
  await pick(page, drawer(page), /Class 11, Section A/, /Delwar Hossain/);
  await submit(page);

  await openReady(page, '/en/admin/timetables/routine-c11-a-1');
  await expect(conflicts(page)).toContainText(
    'Golam Mostafa already teaches Physics in Class 9, Section A at this time.',
  );
  await expect(page.getByRole('button', { name: 'Mark as reviewed' })).toBeDisabled();

  // The conflict leads to its lesson, and the lesson moves to another day.
  await conflicts(page)
    .getByRole('button', { name: /^Show lesson/ })
    .first()
    .click();
  await expect(place(page, 'Sunday', 4)).toBeFocused();
  await page.keyboard.press('Enter');
  await pick(page, drawer(page), 'Day', 'Wednesday');
  await pick(page, drawer(page), 'Period', /Period 6/);
  await drawer(page).getByRole('button', { name: 'Apply' }).click();
  await expect(conflicts(page)).not.toContainText('already teaches');

  // The missing lessons are filled in, and nothing is stored until it is saved.
  await page.getByRole('button', { name: 'Fill free places' }).click();
  await expect(conflicts(page)).not.toContainText('conflicts to correct');
  await expect(main(page).getByText('Unsaved changes', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Save draft' }).click();
  await page.getByRole('button', { name: 'Mark as reviewed' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Mark as reviewed' }).click();
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await drawer(page).getByRole('button', { name: 'Publish routine' }).click();
  await expect(drawer(page)).toBeHidden();

  const week = 'from=2026-11-18&to=2026-11-24';
  const published = await lessonsOf(page, `${week}&sectionId=c11-a`);
  expect(published).toHaveLength(5);
  expect(published.filter((lesson) => lesson.subject.id === 'physics')).toHaveLength(3);

  // A lesson of a published routine gets a substitute for one day only.
  await openReady(page, '/en/admin/substitutes');
  // Nobody can be sent to a lesson that is over.
  const morning = main(page).getByRole('row').filter({ hasText: '8:15' });
  await expect(morning.first()).toBeVisible();
  await expect(morning.getByRole('button')).toHaveCount(0);
  await expect(
    main(page)
      .getByRole('button', { name: /^Assign substitute/ })
      .first(),
  ).toBeVisible();
  await page.getByLabel('Choose a day').fill('2026-11-18');
  await pick(page, main(page), 'Teacher who is away', 'Nasrin Jahan');
  await page
    .getByRole('button', { name: /^Assign substitute/ })
    .first()
    .click();
  const choice = drawer(page).getByRole('radio').first();
  await choice.click();
  const label = await choice.getAttribute('value');
  const send = drawer(page).getByRole('button', { name: 'Assign substitute' });
  await send.click();
  await expect(drawer(page).getByText('This is needed')).toBeVisible();
  await drawer(page).getByLabel('Reason').fill('At a training');
  await send.click();
  await expect(drawer(page)).toBeHidden();

  const day = 'from=2026-11-18&to=2026-11-18';
  const own = await lessonsOf(page, `${day}&teacherId=usr_nasrin`);
  expect(own.filter((lesson) => lesson.cover?.teacher.id === label)).toHaveLength(1);
  const covering = await lessonsOf(page, `${day}&teacherId=${label}`);
  expect(covering.filter((lesson) => lesson.cover?.teacher.id === label)).toHaveLength(1);
  const after = await lessonsOf(page, 'from=2026-11-25&to=2026-11-25&teacherId=usr_nasrin');
  expect(after.some((lesson) => lesson.cover)).toBe(false);

  // Both teachers see it when they sign in.
  await changePerson(page, 'usr_nasrin');
  await openReady(page, '/en/teacher/routines');
  await expect(main(page).getByText(/ takes this class$/)).toBeVisible();
  await changePerson(page, label!);
  await openReady(page, '/en/teacher/routines');
  await expect(main(page).getByText('Covering for Nasrin Jahan').first()).toBeVisible();
});

test('a new version leaves the published one and its history untouched', async ({ page }) => {
  await openReady(page, '/en/admin/timetables/routine-c9-b-2');
  const facts = async () => {
    const { body } = await answerOf<Record<string, unknown>>(page, '/timetables/routine-c9-b-2');
    return ['entries', 'version', 'revision', 'effectiveFrom', 'effectiveTo', 'events'].map(
      (key) => body[key],
    );
  };
  const before = await facts();
  await page.getByRole('button', { name: 'Make a new version' }).click();
  await expect(page).not.toHaveURL(/routine-c9-b-2$/);
  await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible();
  const cell = place(page, 'Sunday', 1);
  await cell.focus();
  await page.keyboard.press('Delete');
  await expect(conflicts(page)).toContainText('required lessons');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(main(page).getByText('All changes saved')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mark as reviewed' })).toBeDisabled();
  expect(await facts()).toEqual(before);
  await expect(page.getByRole('link', { name: /Version 1/ })).toBeVisible();
});

test('a week is edited with the keyboard alone', async ({ page }) => {
  await openReady(page, '/en/admin/timetables/routine-c11-a-1');
  await place(page, 'Sunday', 4).focus();
  await page.keyboard.press('ArrowRight');
  await expect(place(page, 'Monday', 4)).toBeFocused();
  await page.keyboard.press('Enter');
  const form = drawer(page);
  await expect(form).toBeVisible();
  const subject = form.getByRole('combobox', { name: 'Subject' });
  await subject.focus();
  await page.keyboard.press('Enter');
  await page.getByRole('option', { name: /^Physics/ }).focus();
  await page.keyboard.press('Enter');
  // The list gives the focus back once it has closed. Before that, the next key would open it again.
  await expect(subject).toBeFocused();
  await form.getByRole('button', { name: 'Add lesson' }).focus();
  await page.keyboard.press('Enter');
  await expect(form).toBeHidden();
  const added = place(page, 'Monday', 4);
  await expect(added).toBeFocused();
  await expect(added).toContainText('Physics');
  await page.keyboard.press('Delete');
  await expect(added).not.toContainText('Physics');
  await page.keyboard.press('Control+z');
  await expect(added).toContainText('Physics');
  await page.keyboard.press('Control+y');
  await expect(added).not.toContainText('Physics');
});

test('a lesson is dragged, taken back, and unsaved changes are not lost by accident', async ({
  page,
}) => {
  await openReady(page, '/en/admin/timetables/routine-c11-a-1');
  await expect(grid(page, 'Class 11, Section A')).toBeVisible();
  const from = place(page, 'Sunday', 4);
  const to = place(page, 'Tuesday', 6);
  // A person's hand moves in many small steps, and a browser waits for them.
  await to.scrollIntoViewIfNeeded();
  const [a, b] = [(await from.boundingBox())!, (await to.boundingBox())!];
  await page.mouse.move(a.x + 40, a.y + 30);
  await page.mouse.down();
  await page.mouse.move(a.x + 60, a.y + 40, { steps: 5 });
  await page.mouse.move(b.x + 40, b.y + 30, { steps: 10 });
  await page.mouse.up();
  await expect(to).toContainText('Physics');
  await expect(from).not.toContainText('Physics');

  await page.getByRole('link', { name: 'All routines' }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/routine-c11-a-1/);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(from).toContainText('Physics');
});

test('a period plan refuses overlapping times and is saved once they are right', async ({
  page,
}) => {
  await openReady(page, '/en/admin/periods');
  await page.getByRole('button', { name: /^Copy/ }).first().click();
  const form = drawer(page);
  await form.locator('input[name="name.en"]').fill('Winter plan');
  await form.locator('input[name="name.bn"]').fill('শীতের সময়সূচি');
  const start = form.getByLabel('Starts at').nth(1);
  const right = await start.inputValue();
  await start.fill('08:01');
  await form.locator('button[type=submit]').click();
  await expect(form.getByText('The times overlap.')).toBeVisible();
  await start.fill(right);
  await submit(page);
  await expect(main(page).getByText('Winter plan', { exact: true })).toBeVisible();
});

test('a chapter, a lesson plan and homework belong together', async ({ page }) => {
  test.slow();
  await openReady(page, '/en/admin/syllabus/syllabus-bangla-c9-1');
  await page.getByRole('button', { name: 'Add chapter' }).first().click();
  const form = drawer(page);
  await form.locator('input[name="title.en"]').fill('Letter writing');
  await form.locator('input[name="title.bn"]').fill('পত্র লিখন');
  await pick(page, form, 'Term', 'Final term');
  await form.getByLabel('Finish by').fill('2026-11-25');
  await submit(page);
  await expect(main(page).getByText('Letter writing').first()).toBeVisible();

  await changePerson(page, 'usr_mahbub');
  await openReady(page, '/en/admin/syllabus/syllabus-bangla-c9-1');
  await page.getByRole('button', { name: 'Approve', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByRole('alertdialog')).toBeHidden();
  await expect(main(page).getByText('Approved').first()).toBeVisible();

  await changePerson(page, 'usr_habibur');
  await openReady(page, '/en/teacher/planning');
  await page.getByRole('button', { name: 'New lesson plan' }).click();
  await pick(page, form, 'Section and subject', /Class 9, Section B, Bangla/);
  await pick(page, form, 'Chapter', 'Letter writing');
  await form.getByLabel('Title').fill('A formal letter');
  await form.getByLabel('Date').fill('2026-11-18');
  await form.getByLabel('Objectives').fill('Write a letter with its six parts');
  await submit(page);
  const plan = main(page)
    .getByRole('listitem')
    .filter({ has: page.getByText('A formal letter', { exact: true }) })
    .first();
  await plan.getByRole('button', { name: /^Publish/ }).click();
  await expect(plan.getByText('Published')).toBeVisible();

  await plan.getByRole('button', { name: /Add homework/ }).click();
  await form.getByLabel('Title').fill('Letter to the head teacher');
  await form.getByLabel('Instructions').fill('Write one page.');
  await form.getByLabel('Due on').fill('2026-11-22');
  await submit(page);
  await openReady(page, '/en/teacher/planning?tab=homework');
  await expect(main(page).getByText('Lesson plan: A formal letter')).toBeVisible();
  await expect(main(page).getByText('Chapter: Letter writing').first()).toBeVisible();
});

test('a teacher sees their own part and nothing of the rest', async ({ page }) => {
  await changePerson(page, 'usr_nasrin');
  await openReady(page, '/en/teacher/routines');
  await expect(main(page).getByRole('heading', { name: 'What you teach' })).toBeVisible();
  for (const path of ['timetables', 'substitutes', 'periods', 'academics']) {
    await page.goto(`/en/admin/${path}`);
    await expect(page).toHaveURL(/unauthorized/);
  }
  // Of the routines a teacher may read the one of the section they look after.
  const { body } = await answerOf<{ items: { section: { id: string } }[] }>(page, '/timetables');
  expect([...new Set(body.items.map((item) => item.section.id))]).toEqual(['c9-b']);
  expect((await answerOf(page, '/timetables/routine-c6-b-1')).status).toBe(404);
  for (const path of ['/availability', '/cover-assignments/day?date=2026-11-18']) {
    expect((await answerOf(page, path)).status, path).toBe(403);
  }
  expect(
    (await answerOf(page, '/schedule?from=2026-11-18&to=2026-11-18&teacherId=usr_kaniz')).status,
  )
    // Somebody else's timetable gives an answer without lessons, not a hint that they exist.
    .toBe(200);
  expect(await lessonsOf(page, 'from=2026-11-18&to=2026-11-24&sectionId=c6-b')).toEqual([]);
});

test('says when there is nothing, when it loads, and when the network fails', async ({
  page,
  context,
}) => {
  // Nine pages, most of them waiting for the repeated requests of an outage: 45 seconds alone.
  test.setTimeout(120_000);
  await ownRecords(page);
  await setDemo(context, { network: 'empty' });
  await openReady(page, '/en/admin/timetables');
  await expect(main(page).getByText('No routine yet')).toBeVisible();
  await openReady(page, '/en/admin/routines');
  await expect(main(page).getByText('No published lessons here').first()).toBeVisible();

  await setDemo(context, { network: 'failing' });
  for (const path of [
    'academics',
    'timetables',
    'syllabus',
    'substitutes',
    'periods',
    'planning',
  ]) {
    await page.goto(`/en/admin/${path}`);
    await expect(main(page).getByRole('button', { name: 'Try again' }).first(), path).toBeVisible();
  }
  await setDemo(context, { network: 'normal' });
  await main(page).getByRole('button', { name: 'Try again' }).first().click();
  await expect(main(page).getByRole('button', { name: 'New lesson plan' })).toBeVisible();

  await setDemo(context, { network: 'slow' });
  await page.goto('/en/admin/timetables');
  await main(page).getByRole('combobox').first().click();
  await page.getByRole('option').last().click();
  await expect(main(page)).toBeVisible();
});

test('the routine is printed with the name of the school and its context', async ({ page }) => {
  await openReady(page, '/en/admin/routines?sectionId=c9-b');
  await page.emulateMedia({ media: 'print' });
  await expect(
    main(page).locator('p').filter({ hasText: 'Class 9, Section B' }).first(),
  ).toBeVisible();
  await expect(main(page).getByText(/Printed on 17 Nov/)).toBeVisible();
  await expect(page.getByRole('navigation').first()).toBeHidden();
  await expect(main(page).getByRole('button', { name: 'Print' })).toBeHidden();
});

/** Changes something over the API as the person who is signed in. */
async function sent<T = { id: string; version: number }>(page: Page, path: string, data: unknown) {
  const response = await page.request.post(`/api/v1${path}`, { data });
  expect(response.ok(), `${path} ${response.status()}`).toBe(true);
  return (await response.json()) as T;
}
interface Routine {
  id: string;
  version: number;
  templateId: string;
  entries: unknown[];
}
async function publishFrom(page: Page, { id, version }: Routine, effectiveFrom: string) {
  const reviewed = await sent(page, `/timetables/${id}/review`, {
    version,
    step: 'approve',
    reason: '',
  });
  const items = [{ id, version: reviewed.version }];
  await sent(page, '/timetables/publications', { items, effectiveFrom, note: '' });
  return id;
}

test('withdrawing the middle of three versions leaves one routine for every day', async ({
  page,
}) => {
  await ownRecords(page);
  const from = 'routine-c9-b-2';
  const ids: string[] = [];
  for (const day of ['2026-11-22', '2026-11-25']) {
    const copy = { sectionId: 'c9-b', templateId: 'periods-morning-2026', copyFromId: from };
    ids.push(await publishFrom(page, await sent<Routine>(page, '/timetables', copy), day));
  }
  await openReady(page, `/en/admin/timetables/${ids[0]}`);
  await page.getByRole('button', { name: 'Actions', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Withdraw' }).click();
  const ask = page.getByRole('alertdialog');
  await ask.getByRole('textbox').fill('Too soon');
  await ask.getByRole('button', { name: 'Withdraw' }).click();
  await expect(ask).toBeHidden();

  const on = async (day: string) => {
    const { body } = await answerOf<{ days: { lessons: { timetableId: string }[] }[] }>(
      page,
      `/schedule?from=${day}&to=${day}&sectionId=c9-b`,
    );
    return [...new Set(body.days[0]!.lessons.map((lesson) => lesson.timetableId))];
  };
  expect(await on('2026-11-24')).toEqual([from]);
  expect(await on('2026-11-25')).toEqual([ids[1]]);
  const { body } = await answerOf<{ effectiveTo: string }>(page, `/timetables/${from}`);
  expect(body.effectiveTo).toBe('2026-11-24');
});

test('somebody who manages one shift reads figures of that shift only when choosing a substitute', async ({
  page,
}) => {
  await ownRecords(page);
  const draft = await sent<Routine>(page, '/timetables', {
    sectionId: 'c8-c',
    templateId: 'periods-day-2026',
    copyFromId: null,
  });
  const { id, version, templateId } = draft;
  const lessons = await sent<{ remaining: number }[]>(page, '/timetables/suggestions', {
    timetableId: id,
    templateId,
    entries: [],
  });
  const entries = lessons.map(({ remaining: _, ...lesson }, index) => ({
    id: `new-${index}`,
    ...lesson,
  }));
  const saved = await page.request.put(`/api/v1/timetables/${id}`, {
    data: { version, templateId, entries },
  });
  await publishFrom(page, (await saved.json()) as Routine, '2026-11-22');

  await sent(page, '/access/assignments', {
    memberId: 'mbr_rajarbag_rubina',
    role: 'delegated_admin',
    scope: { kind: 'shift', shift: 'day' },
    permissions: ['cover.assign', 'timetables.view'],
    endsOn: '2026-12-31',
  });

  const note = 'Lessons and subjects are counted in your part of the school only.';
  const open = async () => {
    await openReady(page, '/en/admin/substitutes');
    await page.getByLabel('Choose a day').fill('2026-11-23');
    await page
      .getByRole('button', { name: /^Assign substitute.*Class 8, Section C/ })
      .first()
      .click();
    await expect(drawer(page).getByRole('radio').first()).toBeVisible();
  };
  await open();
  await expect(drawer(page).getByText(note)).toHaveCount(0);
  await expect(
    drawer(page)
      .getByText(/[2-9] other lessons that day/)
      .first(),
  ).toBeVisible();
  await changePerson(page, 'usr_rubina');
  await open();
  await expect(drawer(page).getByText(note)).toBeVisible();
  await expect(drawer(page).getByText('no other lesson that day').first()).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('own-part.png') });
});
