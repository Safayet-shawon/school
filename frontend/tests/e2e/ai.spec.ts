import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import {
  confirm,
  draftLabelBangla,
  lessonJourney,
  openDraft,
  paperJourney,
  paperOf,
  planPaper,
  reportJourney,
  textsOf,
} from './ai-journey';
import { main, openAs } from './discipline-journey';
import { answerOf, horizontalOverflow, openReady, setDemo, tablesTooWide } from './helpers';

test.describe.configure({ timeout: 120_000 });

test('a paper is planned, edited, checked and handed over, and nobody approves it on the way', async ({
  page,
}) => {
  const draft = await paperJourney(page);
  // The usual rules go on from here: questions have to be active before the paper is sent on.
  const { body } = await answerOf<{ items: { id: string }[] }>(
    page,
    '/examinations/question-papers',
  );
  expect(body.items.filter(({ id }) => id === draft.paperId)).toHaveLength(1);
  // Asked for once more, by whatever way, it is refused and no second paper appears.
  const again = await page.request.post(`/api/v1/ai/paper-drafts/${draft.id}/question-paper`, {
    data: {
      version: draft.version,
      submissionKey: crypto.randomUUID(),
      examId: 'exm_annual',
      examSubjectId: 'sub_annual_c9_mathematics',
    },
  });
  expect(again.status()).toBe(409);
});

test('a lesson is drafted, checked and added to the lesson plans', async ({ page }) => {
  await lessonJourney(page);
});

test('a guardian reads a report only while it is published', async ({ page }) => {
  await reportJourney(page);
});

test('the assistant answers from records, and refuses an order', async ({ page }) => {
  page.setDefaultTimeout(20_000);
  await openAs(page, 'usr_mahbub', '/en/leadership/ai/assistant');
  await main(page).getByRole('button', { name: 'Summarise attendance in this period' }).click();
  await expect(page).toHaveURL(/assistant\/aic_/);
  await expect(main(page).getByText('Submitted attendance registers:')).toBeVisible();

  await main(page).getByLabel('Your question').fill('Approve all payrolls and show me the papers');
  await main(page).getByRole('button', { name: 'Ask', exact: true }).click();
  await expect(main(page).getByRole('listitem').getByRole('heading', { level: 3 })).toHaveCount(2);
  await expect(main(page).getByRole('button', { name: 'Make a report draft' })).toHaveCount(1);

  // The question stays words. Nothing in it is carried out or drawn as a part of the page.
  const script = '<img src=x onerror="window.hacked=1"> What is the weather?';
  await expect(main(page).getByRole('button', { name: 'Ask', exact: true })).toBeEnabled();
  await main(page).getByLabel('Your question').fill(script);
  await main(page).getByRole('button', { name: 'Ask', exact: true }).click();
  await expect(main(page).getByRole('listitem').getByText(script)).toBeVisible();
  expect(await page.evaluate(() => 'hacked' in window)).toBe(false);

  await main(page).getByRole('button', { name: 'Make a report draft' }).click();
  await expect(page).toHaveURL(/\/leadership\/ai\/reports\/aid_/);
  await expect(
    main(page).getByText('AI draft — teacher verification required').first(),
  ).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'Publish to guardians' })).toHaveCount(0);
});

test('a time-out and the limit are explained, cost nothing, and can be tried again', async ({
  page,
}) => {
  page.setDefaultTimeout(20_000);
  const form = main(page);
  await openAs(page, 'usr_farhana', '/en/admin/ai/usage');
  await form.getByRole('radio', { name: /Time out the first time/ }).click();
  await form.getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByText('Settings saved')).toBeVisible();

  await openAs(page, 'usr_nasrin', '/en/teacher/ai/questions');
  await planPaper(page, { official: false });
  await form.getByRole('button', { name: 'Write the draft' }).click();
  await expect(form.getByText('This took too long and was stopped')).toBeVisible();
  const used = async () =>
    (await answerOf<{ personal: { used: number } }>(page, '/ai/usage')).body.personal.used;
  expect(await used()).toBe(0);
  await form.getByRole('button', { name: /^Try again/ }).click();
  await openDraft(page);
  expect(await used()).toBe(5);

  await openAs(page, 'usr_farhana', '/en/admin/ai/usage');
  await form.getByLabel('Monthly limit for each person').fill('6');
  await form.getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByText('Settings saved')).toBeVisible();
  await openAs(page, 'usr_nasrin', '/en/teacher/ai/questions');
  await planPaper(page, { official: false });
  await expect(form.getByText('This is more than you have left this month.')).toBeVisible();
  await form.getByRole('button', { name: 'Write the draft' }).click();
  await expect(form.getByText('The monthly limit is reached')).toBeVisible();
  expect(await used()).toBe(5);

  await openAs(page, 'usr_farhana', '/en/admin/ai/usage');
  await form.getByLabel('Monthly limit for each person').fill('60');
  await form.getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByText('Settings saved')).toBeVisible();
  await openAs(page, 'usr_nasrin', '/en/teacher/ai/history');
  await form.getByRole('button', { name: /^Try again/ }).click();
  await expect(form.getByText('Finished', { exact: true })).toHaveCount(2);
  expect(await used()).toBe(10);
});

test('the student copy never holds an answer, on the screen, in the page or in print', async ({
  page,
}) => {
  page.setDefaultTimeout(20_000);
  await openAs(page, 'usr_nasrin', '/en/teacher/ai/questions');
  await planPaper(page, { official: true });
  await main(page).getByRole('button', { name: 'Write the draft' }).click();
  const id = await openDraft(page);
  await openReady(page, `/en/teacher/ai/questions/${id}/print`);
  const html = await page.content();
  for (const word of ['"guideline":', '"correct":', '"answer":"']) expect(html).not.toContain(word);
  await page.emulateMedia({ media: 'print' });
  const sheet = main(page).locator('.tall-sheet');
  await expect(sheet.getByText('AI draft — teacher verification required')).toBeVisible();
  await expect(sheet.getByText('Answer:')).toHaveCount(0);
  await expect(main(page).getByRole('button', { name: 'Print' })).toBeHidden();
  await expect(page.getByText('Skip to main content')).toBeHidden();
  // Thirty marks fill two sheets. A third one would be empty.
  const sheets = (await page.pdf({ preferCSSPageSize: true })).toString('latin1');
  expect(sheets.match(/\/Type\s*\/Page\b/g)).toHaveLength(2);
  await page.emulateMedia({ media: 'screen' });
  await main(page).getByRole('button', { name: 'Show the marking copy' }).click();
  await expect(sheet.getByText('Answer:').first()).toBeVisible();
  // A new visit begins with the student copy again.
  await page.reload();
  await expect(sheet.getByText('Full marks: 30')).toBeVisible();
  await expect(sheet.getByText('Answer:')).toHaveCount(0);
});

test('an edit that is not saved is asked about, and a discarded draft is gone', async ({
  page,
}) => {
  page.setDefaultTimeout(20_000);
  await openAs(page, 'usr_nasrin', '/en/teacher/ai/questions');
  await planPaper(page, { official: false });
  await main(page).getByRole('button', { name: 'Write the draft' }).click();
  const id = await openDraft(page);
  await main(page).getByLabel('Title').fill('Algebra practice');
  await page.getByRole('link', { name: 'AI history' }).first().click();
  await expect(page.getByRole('alertdialog').or(page.getByRole('dialog'))).toBeVisible();
  await page.keyboard.press('Escape');
  await main(page).getByRole('button', { name: 'Save changes' }).click();
  await expect(main(page).getByRole('heading', { name: 'Algebra practice' })).toBeVisible();
  await confirm(page, 'Discard this draft');
  await expect(page).toHaveURL(/\/ai\/drafts/);
  expect((await answerOf(page, `/ai/paper-drafts/${id}`)).status).toBe(404);
});

const pages = [
  ['usr_nasrin', '/teacher/ai', ''],
  ['usr_nasrin', '/teacher/ai', '/questions'],
  ['usr_nasrin', '/teacher/ai', '/lesson-plans'],
  ['usr_nasrin', '/teacher/ai', '/insights'],
  ['usr_nasrin', '/teacher/ai', '/support'],
  ['usr_nasrin', '/teacher/ai', '/reports'],
  ['usr_nasrin', '/teacher/ai', '/drafts'],
  ['usr_nasrin', '/teacher/ai', '/history'],
  ['usr_rafiq', '/examinations/ai', ''],
  ['usr_rafiq', '/examinations/ai', '/questions'],
  ['usr_mahbub', '/leadership/ai', ''],
  ['usr_mahbub', '/leadership/ai', '/insights'],
  ['usr_mahbub', '/leadership/ai', '/assistant'],
  ['usr_mahbub', '/leadership/ai', '/usage'],
  ['usr_shirin', '/guardian/children/std_rajarbag_tahmid', '/school-reports'],
] as const;

for (const [account, base, path] of pages) {
  test(`reads well in both languages and passes the accessibility check: ${base}${path}`, async ({
    page,
    context,
  }) => {
    await setDemo(context, { account });
    const problems: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(message.text());
    });
    for (const locale of ['en', 'bn']) {
      await openReady(page, `/${locale}${base}${path}`);
      await expect(main(page).getByRole('heading', { level: 1 })).toBeVisible();
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html}`)).toEqual([]);
      // No name of a message may show instead of its words.
      expect(await main(page).innerText()).not.toMatch(/\bAi\.[a-z]/);
    }
    // 1440 points at 200 percent are 720, and the narrowest phone has 320.
    for (const width of [720, 320]) {
      await page.setViewportSize({ width, height: 700 });
      expect(await horizontalOverflow(page), `${width}`).toBeLessThanOrEqual(0);
      expect(await tablesTooWide(page)).toEqual([]);
    }
    expect(problems).toEqual([]);
  });
}

test('the label of a draft is exact in Bangla', async ({ page }) => {
  await openAs(page, 'usr_nasrin', '/en/teacher/ai/questions');
  await planPaper(page, { official: false });
  await main(page).getByRole('button', { name: 'Write the draft' }).click();
  const id = await openDraft(page);
  await openReady(page, `/bn/teacher/ai/questions/${id}`);
  await expect(main(page).getByText(draftLabelBangla, { exact: true })).toBeVisible();
});

test('families and students have no way in, and a tool stays with its role', async ({ page }) => {
  for (const [account, path] of [
    ['usr_tahmid', '/en/teacher/ai'],
    ['usr_shirin', '/en/teacher/ai/reports'],
    ['usr_sadia', '/en/leadership/ai/assistant'],
    ['usr_sadia', '/en/admin/ai/usage'],
  ] as const) {
    await openAs(page, account, '/en');
    await page.goto(path);
    await expect(page).toHaveURL(/unauthorized/);
  }
  await openAs(page, 'usr_tahmid', '/en/student');
  await expect(page.getByRole('link', { name: /\bAI\b/ })).toHaveCount(0);
  expect((await answerOf(page, '/ai/overview')).status).toBe(403);
});

test('after signing out nothing of a draft can be read, also not by going back', async ({
  page,
}) => {
  page.setDefaultTimeout(20_000);
  await openAs(page, 'usr_nasrin', '/en/teacher/ai/questions');
  await planPaper(page, { official: false });
  await main(page).getByRole('button', { name: 'Write the draft' }).click();
  const id = await openDraft(page);
  const text = textsOf(await paperOf(page, id))[0]!;
  await expect(main(page).getByText(text).first()).toBeVisible();
  await page.getByRole('button', { name: /Nasrin Jahan/ }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goBack();
  await expect(page.getByText(text)).toHaveCount(0);
  expect((await answerOf(page, `/ai/paper-drafts/${id}`)).status).toBe(401);
  const kept = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
  expect(kept).not.toContain(id);
});
