import { expect, test } from '@playwright/test';
import { choose, dialog, main, openAs } from './discipline-journey';
import { step } from './examinations-journey';
import { family, providerAnswers, startPayment } from './finance-journey';
import { answerOf, openReady, ownRecords, setDemo, signInAs } from './helpers';
import { guardianJourney, rakib, stranger, studentJourney, tahmid } from './portal-journey';

const child = `/en/guardian/children/${tahmid}`;

test('a student goes through a whole day of the portal', async ({ page }) => {
  test.setTimeout(150_000);
  await studentJourney(page);
});

test('a guardian looks after two children and hears back from the school', async ({ page }) => {
  test.setTimeout(150_000);
  await guardianJourney(page);
});

test('an admit card appears once the office issues it, and only for its student', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await ownRecords(page);
  const card = '/examinations/exm_annual/admit-card';
  await openAs(page, 'usr_tahmid', '/en/student/exams');
  await expect(main(page)).toContainText('The admit card has not been issued yet.');
  expect((await answerOf(page, `/me/students/self${card}`)).status).toBe(404);
  // Typing the address does not help either.
  await page.goto('/en/student/exams/admit-cards/exm_annual');
  await expect(
    page.getByRole('heading', { level: 1, name: 'This is not available' }),
  ).toBeVisible();

  await openAs(page, 'usr_rafiq', '/en/examinations/admit-cards?examId=exm_annual');
  await step(page, 'Issue all that are missing', 'Issue all that are missing');

  await openAs(page, 'usr_tahmid', '/en/student');
  await main(page)
    .getByRole('link', { name: /Admit card is ready/ })
    .click();
  await expect(page).toHaveURL('/en/student/exams/admit-cards/exm_annual');
  await expect(page.getByRole('heading', { level: 2, name: 'Tahmid Rahman' })).toBeVisible();

  await openAs(page, 'usr_shirin', `${child}/exams`);
  await expect(main(page).getByRole('link', { name: /Open admit card/ })).toBeVisible();
  expect((await answerOf(page, `/me/students/${stranger}${card}`)).status).toBe(404);
});

test('no address opens the pages of a child who is not linked', async ({ page, context }) => {
  test.setTimeout(120_000);
  await signInAs(context, 'usr_shirin');
  for (const part of ['', '/routine', '/attendance', '/results', '/support', '/reports', '/fees']) {
    await page.goto(`/en/guardian/children/${stranger}${part}`);
    await expect(main(page)).toContainText(/not available/i);
    await expect(main(page)).not.toContainText(/Anika|Ahmed|STU-/);
    await expect(page.getByRole('navigation', { name: 'About this child' })).toHaveCount(0);
  }
  // On the start page a wrong address simply shows the first linked child.
  await openReady(page, `/en/guardian?child=${stranger}`);
  await expect(main(page).getByRole('region', { name: 'Tahmid Rahman' })).toBeVisible();
  // The pages of one role are closed to the other.
  await page.goto('/en/student/results');
  await expect(page).toHaveURL('/en/unauthorized');
  await signInAs(context, 'usr_tahmid');
  await page.goto(`${child}/results`);
  await expect(page).toHaveURL('/en/unauthorized');
});

test('a link that ends closes the child at once, also in an open page', async ({ page }) => {
  test.setTimeout(120_000);
  await ownRecords(page);
  await openAs(page, 'usr_shirin', `${child}/attendance`);
  await expect(main(page)).toContainText('How this is counted');
  // Leaves the page first. An open page notices the other person and goes away by itself.
  await openAs(page, 'usr_farhana', `/en/admin/students/${tahmid}?tab=guardians`);
  await page.getByRole('button', { name: 'End access' }).first().click();
  await dialog(page).getByRole('radio', { name: 'Wrong person' }).click();
  await dialog(page).getByLabel('Explain').fill('Papers belong to another family');
  await dialog(page).getByRole('button', { name: 'End access' }).click();
  await expect(dialog(page)).toBeHidden();

  await openAs(page, 'usr_shirin', '/en/guardian');
  await expect(main(page).getByRole('region', { name: /Rakib/ })).toBeVisible();
  await expect(main(page)).not.toContainText('Tahmid');
  await page.goto(`${child}/attendance`);
  await expect(main(page)).toContainText(/not available/i);
  await expect(main(page)).not.toContainText('How this is counted');
});

test('a revoked link takes the fees and the notes about money with it', async ({ page }) => {
  test.setTimeout(150_000);
  await ownRecords(page);
  await openAs(page, 'usr_shirin', `${child}/fees/pay`);
  const open = (await family(page)).invoices.find((row) => row.dueMinor > row.pendingMinor)!;
  await startPayment(page, open, '100');
  await providerAnswers(page, 'Payment confirmed');
  await expect(main(page).getByText('Payment confirmed', { exact: true })).toBeVisible();
  await openReady(page, '/en/guardian/notifications');
  const note = main(page).getByRole('link', { name: /Payment received/ });
  await expect(note).toHaveAttribute('href', `${child}/fees`);
  await note.click();
  await expect(page).toHaveURL(`${child}/fees`);

  // Leaves the page first. An open page notices the other person and goes away by itself.
  await openAs(page, 'usr_farhana', `/en/admin/students/${tahmid}?tab=guardians`);
  await page.getByRole('button', { name: 'End access' }).first().click();
  await dialog(page).getByRole('radio', { name: 'Wrong person' }).click();
  await dialog(page).getByLabel('Explain').fill('Papers belong to another family');
  await dialog(page).getByRole('button', { name: 'End access' }).click();
  await expect(dialog(page)).toBeHidden();

  await openAs(page, 'usr_shirin', '/en/guardian/notifications');
  await expect(main(page).getByRole('link', { name: /Payment received/ })).toHaveCount(0);
  const { body } = await answerOf<{ kind: string }[]>(page, '/notifications');
  expect(body.filter(({ kind }) => kind === 'finance')).toEqual([]);
  expect((await answerOf(page, `/me/children/${tahmid}/fees`)).status).toBe(404);
  await page.goto(`${child}/fees`);
  await expect(main(page)).toContainText(/not available/i);
});

test('another person in the same tab sees nothing of the last one', async ({ page, context }) => {
  await signInAs(context, 'usr_tahmid');
  await openReady(page, '/en/student/attendance');
  await expect(main(page)).toContainText('How this is counted');
  // Somebody else signs in elsewhere in this browser. The open page notices with its next request.
  await signInAs(context, 'usr_shirin');
  await choose(page, 'Subject', 'Mathematics');
  await expect(page).toHaveURL(/unauthorized/);
  await expect(page.getByText('How this is counted')).toHaveCount(0);
});

test('records are never kept in the browser', async ({ page, context }) => {
  await signInAs(context, 'usr_shirin');
  await openReady(page, `${child}/results`);
  const kept = await page.evaluate(async () => ({
    local: JSON.stringify(localStorage),
    session: JSON.stringify(sessionStorage),
    caches: await caches.keys(),
    workers: (await navigator.serviceWorker?.getRegistrations())?.length ?? 0,
  }));
  expect(kept.local + kept.session).not.toMatch(/Tahmid|STU-|gpa|std_/i);
  expect(kept.caches).toEqual([]);
  expect(kept.workers).toBe(0);
});

test('a part that cannot be loaded says so and can be tried again', async ({ page, context }) => {
  await signInAs(context, 'usr_shirin');
  let broken = true;
  await page.route(`**/api/v1/me/students/${rakib}/homework`, (route) =>
    broken ? route.fulfill({ status: 503, body: '' }) : route.continue(),
  );
  await openReady(page, `/en/guardian?child=${rakib}`);
  const steps = main(page).getByRole('region', { name: 'What to do next' });
  await expect(steps.getByRole('alert')).toContainText('The list may be incomplete.');
  await expect(steps).not.toContainText('Nothing is waiting');
  broken = false;
  await steps.getByRole('button', { name: 'Try again' }).click();
  await expect(steps.getByRole('alert')).toHaveCount(0);
});

test('a notification leads to the record it is about', async ({ page, context }) => {
  await setDemo(context, { account: 'usr_shirin' });
  await openReady(page, '/en/guardian/notifications');
  const links = main(page).getByRole('listitem').getByRole('link');
  await expect(links.first()).toBeVisible();
  for (const href of await links.evaluateAll((nodes) => nodes.map((n) => n.getAttribute('href')))) {
    expect(href).toMatch(/^\/en\/guardian\//);
  }
  await links.first().click();
  await expect(page).not.toHaveURL('/en/guardian/notifications');
  await expect(main(page)).not.toContainText(/not available/i);
});
