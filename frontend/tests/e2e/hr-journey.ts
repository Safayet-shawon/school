import { expect, type Page } from '@playwright/test';
import { formatMinor } from '../../src/platform/finance/money';
import { choose, dialog, main, openAs } from './discipline-journey';
import { confirmStep } from './finance-journey';
import { answerOf } from './helpers';

export const staff = (person: string) => `mbr_rajarbag_${person}`;
export const money = (minor: number) => formatMinor(minor, 'en');

interface Line {
  employee: { id: string; name: { en: string } };
  attendanceDeductions: { kind: string; decision: string; amountMinor: number }[];
  issues: { code: string; blocking: boolean }[];
  grossMinor: number;
  netMinor: number;
}
export interface Run {
  id: string;
  month: string;
  status: string;
  settlement: string;
  lines: Line[];
  netMinor: number;
}
interface Payable {
  outstandingMinor: number;
  settledMinor: number;
  lines: { employee: { id: string }; outstandingMinor: number; own: boolean }[];
}
interface Day {
  date: string;
  status: string;
  workedMinutes: number;
}

export const runOf = async (page: Page, id: string) =>
  (await answerOf<Run>(page, `/payroll/runs/${id}`)).body;
export const payableOf = async (page: Page, id: string) =>
  (await answerOf<Payable>(page, `/payroll/payables/${id}`)).body;
export async function dayOf(page: Page, person: string, date: string) {
  const { body } = await answerOf<{ days: Day[] }>(
    page,
    `/hr/employees/${staff(person)}/attendance?month=${date.slice(0, 7)}`,
  );
  return body.days.find((day) => day.date === date)!;
}
export async function booksBalance(page: Page) {
  const { body } = await answerOf<{ debitMinor: number; creditMinor: number }>(
    page,
    '/finance/accounts',
  );
  expect(body.debitMinor).toBeGreaterThan(0);
  expect(body.debitMinor).toBe(body.creditMinor);
}

/** Fills the drawer that is open, sends it, and waits until it has closed. */
export async function sendForm(page: Page, submit: string | RegExp, fill: () => Promise<void>) {
  await expect(dialog(page)).toBeVisible();
  await fill();
  await dialog(page).getByRole('button', { name: submit }).last().click();
  await expect(dialog(page)).toBeHidden();
}

export async function simulate(page: Page, example: string, person: RegExp) {
  await main(page).getByRole('button', { name: 'Simulate a punch' }).click();
  await sendForm(page, 'Send event', async () => {
    await choose(page, 'Example', example);
    await choose(page, 'Employee', person);
  });
}

/** The first line of the list that fits, with the button to decide about it. */
export const entry = (page: Page, text: string | RegExp) =>
  main(page).getByRole('listitem').filter({ hasText: text }).first();

/** Decides about everything that attendance suggests: deducted for everybody. */
export async function reviewEverybody(page: Page, id: string) {
  for (;;) {
    const line = (await runOf(page, id)).lines.find((row) =>
      row.attendanceDeductions.some(({ decision }) => decision === 'proposed'),
    );
    if (!line) return;
    await entry(page, line.employee.name.en)
      .getByRole('button', { name: /^Review/ })
      .click();
    await sendForm(page, 'Save', async () => {
      for (const choice of await dialog(page)
        .getByRole('radio', { name: /Deduct it/ })
        .all())
        await choice.click();
    });
  }
}

/** October, from the choice of people to the draft that is ready to be sent. */
export async function prepareOctober(page: Page) {
  await openAs(page, 'usr_anis', '/en/hr/payroll/new');
  await expect(main(page).getByRole('radio', { name: 'October 2026' })).toBeChecked();
  await main(page).getByRole('button', { name: 'Work out salaries' }).click();
  await expect(page).toHaveURL(/\/hr\/payroll\/(?!new)[^/?]+$/, { timeout: 40_000 });
  const id = new URL(page.url()).pathname.split('/').at(-1)!;
  await expect(main(page).getByText('Review and send for approval').first()).toBeVisible();
  await reviewEverybody(page, id);
  return id;
}

/**
 * A month of one school: a punch, a forgotten one and its correction, a leave, and the payroll
 * up to the payslip somebody reads on their own page. Every step is taken by the person whose
 * turn it is, on their page.
 */
export async function wholeJourney(page: Page) {
  page.setDefaultTimeout(20_000);

  // The gate reports an arrival. The same event sent again counts only once.
  await openAs(page, 'usr_anis', '/en/hr/attendance/events');
  expect((await dayOf(page, 'shamima', '2026-11-17')).status).toBe('scheduled');
  await simulate(page, 'A normal punch', /Shamima Nasrin/);
  await expect(main(page).getByText('This punch counts for the attendance.').first()).toBeVisible();
  const arrived = await dayOf(page, 'shamima', '2026-11-17');
  expect(arrived.status).toBe('working');

  // An arrival is held for its clock. No hours are made up, and the teacher asks for a correction.
  expect(await dayOf(page, 'habibur', '2026-11-16')).toMatchObject({
    status: 'incomplete',
    workedMinutes: 0,
  });
  await openAs(page, 'usr_habibur', '/en/teacher/my-work/attendance');
  await main(page)
    .getByRole('button', { name: /16 Nov/ })
    .click();
  await main(page).getByRole('button', { name: 'Ask for a correction' }).click();
  await sendForm(page, 'Send request', async () => {
    await dialog(page).getByLabel('Time', { exact: true }).fill('07:40');
    await dialog(page).getByLabel('What happened?').fill('The clock of the gate was wrong');
  });
  await expect(main(page).getByText('The clock of the gate was wrong')).toBeVisible();

  await openAs(page, 'usr_anis', '/en/hr/attendance/corrections?status=pending');
  const asked = entry(page, 'The clock of the gate was wrong');
  await asked.getByRole('button', { name: /^Approve/ }).click();
  const question = page.getByRole('alertdialog').or(dialog(page));
  await question.getByRole('button', { name: /^Approve/ }).click();
  await expect(question).toBeHidden();
  const corrected = await dayOf(page, 'habibur', '2026-11-16');
  expect(corrected.status).toBe('present');
  expect(corrected.workedMinutes).toBeGreaterThan(0);

  // Somebody asks for leave on a phone or a computer, and somebody else approves it.
  await openAs(page, 'usr_golam', '/en/teacher/my-work/leave');
  await main(page).getByRole('button', { name: 'Ask for leave' }).click();
  await sendForm(page, 'Send request', async () => {
    await choose(page, 'Kind of leave', /Casual leave/);
    await dialog(page).getByLabel('First day').fill('2026-11-23');
    await dialog(page).getByLabel('Last day').fill('2026-11-23');
    await dialog(page).getByLabel('Reason').fill('A family matter');
  });
  await openAs(page, 'usr_anis', '/en/hr/leave');
  await entry(page, 'A family matter')
    .getByRole('button', { name: /^Approve/ })
    .click();
  await question.getByRole('button', { name: /^Approve/ }).click();
  await expect(question).toBeHidden();
  await openAs(page, 'usr_golam', '/en/teacher/my-work');
  await expect(entry(page, 'Monday 23 Nov')).toContainText('Casual leave');

  // HR prepares October and cannot approve it.
  const id = await prepareOctober(page);
  await confirmStep(page, 'Send for approval');
  await expect(main(page).getByText('Waiting for approval').first()).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'Approve', exact: true })).toHaveCount(0);

  // The principal approves. The amounts are owed now, and nobody has been paid.
  await openAs(page, 'usr_mahbub', `/en/leadership/payroll/${id}`);
  await confirmStep(page, 'Approve');
  await expect(main(page).getByText('Approved, not yet paid')).toBeVisible();
  const approved = await runOf(page, id);
  expect(approved).toMatchObject({ status: 'approved', settlement: 'unpaid' });

  await openAs(page, 'usr_anis', `/en/hr/payroll/${id}`);
  await confirmStep(page, 'Publish payslips');
  await expect(main(page).getByText('Payslips are published')).toBeVisible();

  // The accounts office pays everybody but the person who records it.
  await openAs(page, 'usr_jahangir', `/en/finance/salaries/${id}`);
  await booksBalance(page);
  await main(page).getByRole('button', { name: 'Record a payout' }).click();
  await sendForm(page, 'Record payout', async () => {
    await choose(page, 'Paid from', /bank/i);
    await dialog(page).getByLabel('Reference').fill('DEMO-BANK-1026');
    await expect(dialog(page).getByText('Jahangir Kabir')).toHaveCount(0);
  });
  await expect(main(page).getByText(/DEMO-BANK-1026/)).toBeVisible();
  const payable = await payableOf(page, id);
  const own = payable.lines.find((line) => line.own)!;
  expect(payable.outstandingMinor).toBe(own.outstandingMinor);
  expect(payable.settledMinor + payable.outstandingMinor).toBe(approved.netMinor);
  await booksBalance(page);

  // Everybody reads their own payslip, with the amount that was approved.
  const line = approved.lines.find(({ employee }) => employee.id === staff('habibur'))!;
  await openAs(page, 'usr_habibur', '/en/teacher/my-work/payslips');
  await main(page)
    .getByRole('link', { name: /October 2026/ })
    .click();
  await expect(main(page).getByRole('heading', { name: 'Payslip' })).toBeVisible();
  await expect(main(page).getByText('Habibur Rahman')).toBeVisible();
  await expect(main(page).getByText('DEMO-BANK-1026', { exact: false })).toBeVisible();
  const { body: slip } = await answerOf<{ netMinor: number; settlement: string }>(
    page,
    `/me/staff/payslips/${id}`,
  );
  expect(slip).toMatchObject({ netMinor: line.netMinor, settlement: 'paid' });
  return id;
}
