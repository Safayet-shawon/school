import { expect, type Page } from '@playwright/test';
import { choose, dialog, main, openAs } from './discipline-journey';
import { money, type Family } from './finance-journey';
import { answerOf, openReady, ownRecords } from './helpers';

export const tahmid = 'std_rajarbag_tahmid';
export const rakib = 'std_rajarbag_s001';
/** A student of the same school whom nobody in these tests is linked to. */
export const stranger = 'std_rajarbag_s074';

const about = '/en/student';

/** A student's day: where to be, what to do, and everything the school has published. */
export async function studentJourney(page: Page) {
  await ownRecords(page);
  await openAs(page, 'usr_tahmid', about);
  const home = main(page);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Welcome, Tahmid Rahman' }),
  ).toBeVisible();
  await expect(home).toContainText('STU-60412');
  await expect(home.getByRole('heading', { name: /^(Next lesson|Now)$/ })).toBeVisible();
  // A student reads the fees and never pays them.
  const own = (await answerOf<Family>(page, '/me/fees')).body;
  const fees = home.getByRole('region', { name: 'Fees' });
  await expect(fees).toContainText(money(own.dueMinor));
  await expect(fees).toContainText(money(own.paidMinor));
  await expect(fees.getByRole('link')).toHaveCount(1);
  await fees.getByRole('link', { name: 'View all: Fees' }).click();
  await expect(page).toHaveURL(`${about}/fees`);
  await expect(page.getByRole('heading', { level: 1, name: 'My fees' })).toBeVisible();
  await openReady(page, about);

  await home.getByRole('link', { name: 'Open routine' }).click();
  await expect(page).toHaveURL(`${about}/routine`);
  await home.getByRole('button', { name: 'Week' }).click();
  await expect(home).toContainText('Mathematics');

  await openReady(page, `${about}/homework`);
  const work = home.getByRole('heading', { name: 'Area of plane figures' });
  await expect(work).toBeVisible();
  // Open work is never shown among the marked.
  await home.getByRole('button', { name: /^Marked/ }).click();
  await expect(home).toContainText('Nothing marked yet');
  await expect(work).toHaveCount(0);

  await openReady(page, `${about}/subjects`);
  await expect(home).toContainText('Nasrin Jahan');

  await openReady(page, `${about}/attendance`);
  await expect(home).toContainText('How this is counted');
  await choose(page, 'Subject', 'Mathematics');
  await expect(home).toContainText('Each submitted register of this subject counts once.');

  await openReady(page, `${about}/results`);
  await home.getByRole('link', { name: /October/ }).click();
  await expect(page).toHaveURL(`${about}/results/exm_oct`);
  await expect(home).toContainText('Marks by subject');
  await expect(home.getByRole('button', { name: 'Print' })).toBeVisible();

  await openReady(page, `${about}/reports`);
  await expect(home.getByRole('heading', { name: 'Attendance' })).toBeVisible();
  await home.getByRole('button', { name: 'Month' }).click();
  await expect(home.getByRole('heading', { name: 'By subject' })).toBeVisible();

  await openReady(page, `${about}/support`);
  await expect(home.getByRole('heading', { name: 'Tasks to do' })).toBeVisible();
  // Everything official is read only.
  await expect(home.getByRole('textbox')).toHaveCount(0);
}

/** A guardian looks after both children, asks for an appointment and reads the answer. */
export async function guardianJourney(page: Page) {
  await ownRecords(page);
  await openAs(page, 'usr_shirin', '/en/guardian');
  const home = main(page);
  const choice = page.getByRole('navigation', { name: 'Choose a child' });
  await expect(home.getByRole('region', { name: 'Tahmid Rahman' })).toBeVisible();
  const feesOf = async (id: string) =>
    (await answerOf<Family>(page, `/me/children/${id}/fees`)).body;
  const [first, second] = [await feesOf(tahmid), await feesOf(rakib)];
  expect(first.dueMinor).not.toBe(second.dueMinor);
  const fees = home.getByRole('region', { name: 'Fees' });
  await expect(fees).toContainText(money(first.dueMinor));
  await expect(fees.getByRole('link', { name: 'Pay online' })).toHaveAttribute(
    'href',
    `/en/guardian/children/${tahmid}/fees/pay`,
  );

  await choice.getByRole('link', { name: /Rakib/ }).click();
  await expect(home.getByRole('region', { name: /Rakib/ })).toBeVisible();
  await expect(home.getByRole('region', { name: 'Tahmid Rahman' })).toHaveCount(0);
  await expect(fees).toContainText(money(second.dueMinor));
  await expect(fees).not.toContainText(money(first.dueMinor));
  await choice.getByRole('link', { name: /Tahmid/ }).click();

  await home.getByRole('link', { name: 'All about Tahmid Rahman' }).click();
  await expect(page).toHaveURL(`/en/guardian/children/${tahmid}`);
  const parts = page.getByRole('navigation', { name: 'About this child' });
  await parts.getByRole('link', { name: 'Results' }).click();
  await expect(page).toHaveURL(`/en/guardian/children/${tahmid}/results`);
  await expect(home.getByRole('link', { name: /October/ })).toBeVisible();
  // The other child opens on the same page, with nothing of the first one left.
  await choice.getByRole('link', { name: /Rakib/ }).click();
  await expect(page).toHaveURL(`/en/guardian/children/${rakib}/results`);
  await expect(home.getByRole('link', { name: /October/ })).toHaveCount(0);

  await parts.getByRole('link', { name: 'Fees' }).click();
  await expect(page).toHaveURL(`/en/guardian/children/${rakib}/fees`);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Rakib');
  await choice.getByRole('link', { name: /Tahmid/ }).click();
  await expect(page).toHaveURL(`/en/guardian/children/${tahmid}/fees`);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Tahmid');
  await expect(page.getByRole('heading', { level: 1 })).not.toContainText('Rakib');

  await openReady(page, `/en/guardian/requests/new?child=${tahmid}`);
  await choose(page, 'What is it about?', 'Studies');
  await home.getByLabel('Your message').fill('I would like to talk about mathematics.');
  await home.getByLabel('Day that suits you').fill('2026-11-19');
  await home.getByRole('button', { name: 'Send to the school' }).click();
  await expect(page).toHaveURL('/en/guardian/requests');
  const sent = home.getByRole('region', { name: 'Appointment: Studies' });
  await expect(sent).toContainText('I would like to talk about mathematics.');

  // The same matter again is refused in words, and nothing is written twice.
  await openReady(page, `/en/guardian/requests/new?child=${tahmid}`);
  await choose(page, 'What is it about?', 'Studies');
  await home.getByLabel('Your message').fill('Once more about mathematics.');
  await home.getByRole('button', { name: 'Send to the school' }).click();
  await expect(home.getByRole('alert')).toContainText('You already sent a request about this.');
  expect((await answerOf<unknown[]>(page, '/me/requests')).body).toHaveLength(2);

  await openAs(page, 'usr_farhana', '/en/admin/guardians/requests');
  await main(page).getByRole('button', { name: 'Answer' }).first().click();
  await dialog(page).getByRole('radio', { name: 'Set an appointment' }).click();
  await dialog(page).getByLabel('Day').fill('2026-11-19');
  await dialog(page).getByLabel('Time').fill('10:30');
  await dialog(page).getByLabel('Place').fill('Room 102');
  await dialog(page).getByRole('button', { name: 'Send answer' }).click();
  await expect(dialog(page)).toBeHidden();

  await openAs(page, 'usr_shirin', '/en/guardian');
  await main(page)
    .getByRole('link', { name: /Your appointment at the school/ })
    .click();
  await expect(page).toHaveURL('/en/guardian/requests');
  await expect(main(page).getByRole('region', { name: 'Appointment: Studies' })).toContainText(
    'Room 102',
  );
}
