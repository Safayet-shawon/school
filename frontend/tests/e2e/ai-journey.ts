import { expect, type Page } from '@playwright/test';
import { choose, dialog, main, openAs } from './discipline-journey';
import { answerOf } from './helpers';

export const draftLabel = 'AI draft — teacher verification required';
export const draftLabelBangla = 'এআই খসড়া — শিক্ষক যাচাই প্রয়োজন';

/** Presses a step of the page, and the button with the same name in the question it asks. */
export async function confirm(page: Page, name: string, reason?: string) {
  const question = dialog(page).or(page.getByRole('alertdialog'));
  await main(page).getByRole('button', { name, exact: true }).click();
  await expect(question).toBeVisible();
  if (reason) await question.getByRole('textbox').fill(reason);
  await question.getByRole('button', { name, exact: true }).click();
  await expect(question).toBeHidden();
}

const next = (page: Page) => main(page).getByRole('button', { name: 'Next', exact: true }).click();

/** The first three steps: mathematics of Class 9 for the annual examination, or for practice. */
export async function planPaper(page: Page, { official }: { official: boolean }) {
  const form = main(page);
  await choose(page, 'Class', /^Class 9$/);
  await choose(page, 'Subject', /Mathematics/);
  if (official) {
    await form.getByRole('radio', { name: /^Examination/ }).click();
    await choose(page, 'Examination', /Annual/);
  }
  await next(page);
  await expect(form.getByRole('heading', { name: 'What should it cover?' })).toBeFocused();
  // Nothing is chosen yet, and the page says so before it goes on.
  await next(page);
  await expect(form.getByText('Choose one', { exact: true })).toBeVisible();
  for (const box of await form.getByRole('checkbox').all()) await box.click();
  await next(page);
  await expect(form.getByRole('heading', { name: 'How are the marks divided?' })).toBeFocused();
  if (official) {
    // The marks of the examination do not fit the parts yet.
    await next(page);
    await expect(form.getByText('The parts do not add up to the total marks')).toBeVisible();
  }
  await form.getByLabel('Total marks').fill('30');
  await expect(form.getByText('16 questions, 30 of 30 marks')).toBeVisible();
  await next(page);
  await expect(form.getByRole('heading', { name: 'Check the plan' })).toBeFocused();
}

export async function openDraft(page: Page) {
  await main(page).getByRole('link', { name: 'Open the draft' }).click({ timeout: 20_000 });
  await expect(main(page).getByText(draftLabel).first()).toBeVisible();
  return new URL(page.url()).pathname.split('/').at(-1)!;
}

interface Paper {
  id: string;
  version: number;
  status: string;
  paperId: string | null;
  sections: { items: { id: string; text: string; questionId: string | null }[] }[];
}
export const paperOf = async (page: Page, id: string) =>
  (await answerOf<Paper>(page, `/ai/paper-drafts/${id}`)).body;
export const textsOf = (paper: Paper) =>
  paper.sections.flatMap(({ items }) => items.map(({ text }) => text));

/** From an empty form to a draft paper in the examination workflow, which nobody approved yet. */
export async function paperJourney(page: Page) {
  page.setDefaultTimeout(20_000);
  await openAs(page, 'usr_nasrin', '/en/teacher/ai/questions');
  await planPaper(page, { official: true });
  await main(page).getByRole('button', { name: 'Write the draft' }).click();
  await expect(main(page).getByRole('progressbar', { name: 'Progress' })).toBeVisible();
  await expect(page).toHaveURL(/job=/);
  // The work does not live in the page. A reload finds it again.
  await page.reload();
  const id = await openDraft(page);

  // One question is asked for again. Every other one stays exactly as it was.
  const before = textsOf(await paperOf(page, id));
  await main(page)
    .getByRole('button', { name: /^Another question/ })
    .first()
    .click();
  await expect.poll(async () => textsOf(await paperOf(page, id))[0]).not.toBe(before[0]);
  expect(textsOf(await paperOf(page, id)).slice(1)).toEqual(before.slice(1));

  // The teacher changes a question by hand.
  const edit = main(page)
    .getByRole('button', { name: /^Edit ?: .*, 2$/ })
    .first();
  await edit.click();
  await main(page).getByLabel('Question text').fill('Which of these numbers is prime?');
  await main(page).getByRole('button', { name: 'Close this question' }).click();
  await expect(main(page).getByRole('button', { name: 'I have checked it' })).toBeDisabled();
  await main(page).getByRole('button', { name: 'Save changes' }).click();
  await expect(main(page).getByText('Edited by you')).toBeVisible();

  // Answers open by themselves only.
  await main(page).getByRole('tab', { name: 'Answers and marking' }).click();
  await expect(main(page).getByText('Correct choice')).toHaveCount(0);
  await main(page).getByRole('button', { name: 'Open the answers' }).click();
  await expect(main(page).getByText('Correct choice').first()).toBeVisible();
  await main(page).getByRole('tab', { name: 'Questions', exact: true }).click();

  await confirm(page, 'I have checked it');
  await confirm(page, 'Create the exam paper');
  await expect(main(page).getByText('This draft became an exam paper.')).toBeVisible();
  const draft = await paperOf(page, id);
  expect(draft.status).toBe('handed_over');
  const { body } = await answerOf<{ summary: { status: string } }>(
    page,
    `/examinations/question-papers/${draft.paperId}`,
  );
  expect(body.summary.status).toBe('draft');
  await main(page).getByRole('link', { name: 'Open the exam paper' }).click();
  await expect(page).toHaveURL(new RegExp(draft.paperId!));
  return draft;
}

/** A lesson for a class of one's own, which becomes one more lesson plan. */
export async function lessonJourney(page: Page) {
  page.setDefaultTimeout(20_000);
  await openAs(page, 'usr_nasrin', '/en/teacher/ai/lesson-plans');
  const form = main(page);
  await choose(page, 'Class and section', /Class 9, Section B/);
  await choose(page, 'Chapter', /.+/);
  await form.getByRole('checkbox').first().click();
  await form.getByLabel('Your objectives (optional)').fill('Explain each step of the solution.');
  await form.getByRole('button', { name: 'Write the draft' }).click();
  const id = await openDraft(page);
  await expect(form.getByText('45 of 45 minutes planned')).toBeVisible();
  const part = form.getByLabel('Minutes', { exact: true }).first();
  const was = await part.inputValue();
  await part.fill('1');
  await form.getByRole('button', { name: 'Save changes' }).click();
  await expect(form.getByText('The minutes do not add up to the length')).toBeVisible();
  await expect(form.getByRole('button', { name: 'I have checked it' })).toBeDisabled();
  await part.fill(was);
  await form.getByRole('button', { name: 'Save changes' }).click();
  await confirm(page, 'I have checked it');
  const both = form.getByRole('checkbox', { name: 'Add this one as well' });
  if (await both.count()) await both.click();
  await confirm(page, 'Add to my lesson plans');
  await expect(form.getByText('This lesson is now among your lesson plans.')).toBeVisible();
  const { body } = await answerOf<{ lessonPlanId: string }>(page, `/ai/lesson-drafts/${id}`);
  expect(body.lessonPlanId).toBeTruthy();
  return body.lessonPlanId;
}

/** A report a teacher checks and publishes, read by the guardian of that child and then withdrawn. */
export async function reportJourney(page: Page) {
  page.setDefaultTimeout(20_000);
  await openAs(page, 'usr_nasrin', '/en/teacher/ai/reports');
  const form = main(page);
  await form.getByRole('checkbox', { name: /Tahmid Rahman/ }).click();
  await form.getByRole('button', { name: 'Write the drafts' }).click();
  await openDraft(page);
  const address = new URL(page.url()).pathname;
  await expect(form.getByRole('button', { name: 'Publish to guardians' })).toHaveCount(0);
  await form.getByLabel('In English').first().fill('Tahmid had a good month in class.');
  await form.getByRole('button', { name: 'Save changes' }).click();
  await confirm(page, 'I have checked it');

  // Checked is not published. The family finds nothing yet.
  const child = '/en/guardian/children/std_rajarbag_tahmid/school-reports';
  await openAs(page, 'usr_shirin', child);
  await expect(main(page).getByText('No reports yet')).toBeVisible();

  await openAs(page, 'usr_nasrin', address);
  await confirm(page, 'Publish to guardians');
  await expect(main(page).getByText('Nothing was sent by email or SMS.')).toBeVisible();
  await openAs(page, 'usr_shirin', child);
  await expect(main(page).getByText('Tahmid had a good month in class.')).toBeVisible();

  await openAs(page, 'usr_nasrin', address);
  await confirm(page, 'Withdraw', 'One number has to be looked at again.');
  await openAs(page, 'usr_shirin', child);
  await expect(main(page).getByText('No reports yet')).toBeVisible();
}
