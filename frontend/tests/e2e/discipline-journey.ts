import { expect, type Page } from '@playwright/test';
import { answerOf, openReady, signInAs } from './helpers';

/** Mathematics in Class 9, Section B, after the break: the next class of the demo day. */
export const nextClass = '2026-11-17~routine-c9-b-2~c9-b-2-5';
const today = '2026-11-17';

export const main = (page: Page) => page.getByRole('main');
export const dialog = (page: Page) => page.getByRole('dialog');

export async function choose(page: Page, field: string, option: string | RegExp) {
  await page.getByRole('combobox', { name: field }).click();
  await page.getByRole('option', { name: option }).first().click();
}

export async function openAs(page: Page, account: string, path: string) {
  await page.goto('about:blank');
  await signInAs(page.context(), account);
  await openReady(page, path);
}

/** Opens a step of the case, fills it in, and waits until it is saved. */
async function take(page: Page, step: string, submit: string, fill: () => Promise<void>) {
  await main(page).getByRole('button', { name: step, exact: true }).click();
  await expect(dialog(page)).toBeVisible();
  await fill();
  await dialog(page).getByRole('button', { name: submit, exact: true }).click();
  await expect(dialog(page)).toBeHidden();
}

export async function reportIncident(page: Page, description: string) {
  const form = main(page);
  await choose(page, 'Section and subject', /Class 9, Section B.*English/);
  await choose(page, 'Student', /Tahmid Rahman/);
  await choose(page, 'Lesson', /English/);
  await choose(page, 'Kind of incident', 'Homework');
  await form.getByLabel('Description and reason').fill(description);
  await form.getByLabel('Corrective task', { exact: true }).fill('Write the essay again.');
  await choose(page, 'Who reviews it', /Nasrin Jahan/);
  await choose(page, 'In which class', /17 Nov/);
  await form.getByLabel('Review the case by').fill('2026-11-19');
  await form.getByRole('button', { name: 'Report an incident' }).click();
  await expect(page).toHaveURL(/\/teacher\/discipline\/dcs_/);
  return new URL(page.url()).pathname.split('/').at(-1)!;
}

/**
 * One case, from the first report to the decision of the principal. Every step is taken on the
 * page of the person whose turn it is, and the records are read as that person.
 */
export async function wholeJourney(page: Page) {
  const caseAt = (area: string, id: string) => `/en/${area}/discipline/${id}`;

  page.setDefaultTimeout(20_000);
  // A subject teacher writes down what happened in today's lesson.
  await openAs(page, 'usr_sadia', '/en/teacher/discipline/new');
  const id = await reportIncident(page, 'The essay for today was not handed in.');
  await expect(main(page).getByText('Incident reported', { exact: true })).toBeVisible();

  // It waits in the class it was planned for, and the teacher there says how it went.
  await openAs(page, 'usr_nasrin', `/en/teacher/classroom/${nextClass}`);
  const work = main(page).getByRole('listitem').filter({ hasText: 'Write the essay again.' });
  await work.getByRole('button', { name: 'Review the work' }).click();
  await dialog(page)
    .getByRole('radio', { name: /No, not completed/ })
    .click();
  await dialog(page).getByLabel('What you saw').fill('Only the first page was written.');
  await dialog(page).getByRole('button', { name: 'Save review' }).click();
  await expect(dialog(page)).toBeHidden();

  // The class teacher takes the case over and starts to help.
  await openReady(page, caseAt('teacher', id));
  await take(page, 'Pass on to level 2', 'Pass on to level 2', () =>
    dialog(page).getByLabel('Reason').fill('The essay is still missing.'),
  );
  await expect(main(page).getByText('Level 2: Class teacher').first()).toBeVisible();
  await take(page, 'Start support', 'Save', async () => {
    await choose(page, 'Kind of support', 'Mentoring');
    await dialog(page).getByLabel('Plan').fill('A short talk before school on two days.');
    await dialog(page).getByLabel('Look again on').fill(today);
  });
  await take(page, 'Write to the guardians', 'Send', async () => {
    await dialog(page).getByRole('radio', { name: 'Please contact the school' }).click();
    await dialog(page).getByLabel('Message').fill('Please call the class teacher this week.');
    await dialog(page).getByLabel('Answer hoped for by').fill('2026-11-19');
  });
  await take(page, 'Ask for a meeting', 'Send', () =>
    dialog(page).getByLabel('What the meeting is about').fill('How we can help at home.'),
  );
  await take(page, 'Set a time', 'Save', async () => {
    await dialog(page).getByLabel('Date', { exact: true }).fill(today);
    await dialog(page).getByLabel('Starts at').fill('13:30');
    await dialog(page).getByLabel('Ends at').fill('14:00');
    await dialog(page).getByLabel('Place').fill('Room 12');
  });

  // The guardian reads it, answers and says that the time is right.
  await openAs(page, 'usr_shirin', '/en/guardian/messages');
  await expect(main(page).getByText('Please call the class teacher this week.')).toBeVisible();
  await expect(main(page).getByText('The essay is still missing.')).toHaveCount(0);
  await main(page).getByRole('button', { name: 'I have read this' }).click();
  await expect(main(page).getByText('You acknowledged this')).toBeVisible();
  await main(page).getByRole('button', { name: 'I will come' }).click();
  await expect(main(page).getByText('Confirmed', { exact: true })).toBeVisible();

  // The meeting is held, but the help was not enough.
  await openAs(page, 'usr_nasrin', caseAt('teacher', id));
  await take(page, 'Record the meeting', 'Save', async () => {
    await dialog(page)
      .getByRole('radio', { name: /Yes, the meeting was held/ })
      .click();
    await dialog(page)
      .getByRole('checkbox', { name: /Shirin Rahman/ })
      .click();
    await dialog(page).getByLabel('Outcome of the meeting').fill('A quiet hour each evening.');
    await dialog(page).getByLabel('Internal note').fill('Only for staff.');
  });
  await take(page, 'Record the result', 'Save', async () => {
    await dialog(page).getByRole('radio', { name: 'Not improved yet' }).click();
    await dialog(page).getByLabel('What you observed').fill('Both talks were missed.');
  });
  await take(page, 'Pass on to level 3', 'Pass on to level 3', () =>
    dialog(page).getByLabel('Reason').fill('More help is needed.'),
  );

  // The assistant head of the shift finds it in the own queue.
  await openAs(page, 'usr_nurjahan', '/en/leadership/discipline?view=waiting');
  await main(page)
    .getByRole('link', { name: /Tahmid Rahman/ })
    .click();
  await expect(page).toHaveURL(new RegExp(id));
  await take(page, 'Start support', 'Save', async () => {
    await choose(page, 'Kind of support', 'Behaviour plan');
    await dialog(page).getByLabel('Plan').fill('A plan for one week.');
    await dialog(page).getByLabel('Look again on').fill(today);
  });
  await take(page, 'Record the result', 'Save', async () => {
    await dialog(page).getByRole('radio', { name: 'Not improved yet' }).click();
    await dialog(page).getByLabel('What you observed').fill('The plan was not kept.');
  });
  await take(page, 'Pass on to level 4', 'Pass on to level 4', () =>
    dialog(page).getByLabel('Reason').fill('The school needs one decision.'),
  );

  // The principal decides, with a reason.
  await openAs(page, 'usr_mahbub', caseAt('leadership', id));
  await take(page, 'Resolve the case', 'Resolve the case', async () => {
    await dialog(page).getByRole('radio', { name: 'Support completed' }).click();
    await dialog(page).getByLabel('Reason for the decision').fill('The essay is here now.');
  });
  await expect(main(page).getByText('Reached level 4')).toBeVisible();

  const { body } = await answerOf<{
    summary: { state: string };
    timeline: { kind: string }[];
  }>(page, `/discipline/cases/${id}`);
  expect(body.summary.state).toBe('resolved');
  expect(body.timeline.map(({ kind }) => kind)).toEqual([
    'incident_reported',
    'task_assigned',
    'task_verified',
    'escalated',
    'intervention_started',
    'guardian_told',
    'meeting_requested',
    'meeting_scheduled',
    'guardian_acknowledged',
    'meeting_confirmed',
    'meeting_completed',
    'intervention_closed',
    'escalated',
    'intervention_started',
    'intervention_closed',
    'escalated',
    'resolved',
  ]);
  return id;
}
