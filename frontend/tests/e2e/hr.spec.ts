import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { choose, dialog, main, openAs } from './discipline-journey';
import { confirmStep } from './finance-journey';
import {
  answerOf,
  horizontalOverflow,
  openReady,
  ownRecords,
  setDemo,
  signInAs,
  tablesTooWide,
} from './helpers';
import {
  booksBalance,
  dayOf,
  entry,
  payableOf,
  prepareOctober,
  runOf,
  sendForm,
  simulate,
  staff,
  wholeJourney,
} from './hr-journey';

const september = 'prl_rajarbag_00001';

test('from the first punch of the day to the payslip somebody reads', async ({ page }) => {
  test.setTimeout(300_000);
  await wholeJourney(page);
});

test('the inbox says what became of every kind of event', async ({ page }) => {
  test.setTimeout(150_000);
  await openAs(page, 'usr_anis', '/en/hr/attendance/events');
  const before = await dayOf(page, 'sadia', '2026-11-17');
  for (const [example, words] of [
    ['An unknown employee', 'Nobody at this school has this ID, so nothing was counted.'],
    ['An unknown device', 'This device is not registered here, so nothing was counted.'],
    ['A time that cannot be', 'The device wrote a time that cannot be right.'],
    ['A device with a wrong clock', /Somebody has to decide/],
  ] as const) {
    await main(page).getByRole('button', { name: 'Simulate a punch' }).click();
    await sendForm(page, 'Send event', async () => {
      await choose(page, 'Example', example);
      // The first example is about nobody, so its employee stays as the example fills it in.
      if (example !== 'An unknown employee') await choose(page, 'Employee', /Sadia Afrin/);
    });
    await expect(main(page).getByText(words).first()).toBeVisible();
  }
  // None of them changed the day of the person they named.
  expect(await dayOf(page, 'sadia', '2026-11-17')).toEqual(before);

  await simulate(page, 'A normal punch', /Shamima Nasrin/);
  const arrived = await dayOf(page, 'shamima', '2026-11-17');
  await simulate(page, 'The same event again', /Shamima Nasrin/);
  await expect(
    main(page)
      .getByText(/It is kept but counted only once/)
      .first(),
  ).toBeVisible();
  expect(await dayOf(page, 'shamima', '2026-11-17')).toEqual(arrived);
});

test('a payroll goes back, is put right, and never outruns its approval', async ({ page }) => {
  test.setTimeout(240_000);
  const id = await prepareOctober(page);
  await confirmStep(page, 'Send for approval');

  // Nothing can be paid or read before it is approved.
  await openAs(page, 'usr_jahangir', '/en/finance/salaries');
  await expect(main(page).getByText('October 2026')).toHaveCount(0);
  expect((await answerOf(page, `/payroll/payables/${id}`)).status).toBe(404);

  await openAs(page, 'usr_mahbub', `/en/leadership/payroll/${id}`);
  await confirmStep(page, 'Send back', 'Please check the unpaid leave again');
  await expect(main(page).getByText('Returned for correction').first()).toBeVisible();
  await openAs(page, 'usr_anis', `/en/hr/payroll/${id}`);
  await expect(main(page).getByText('Please check the unpaid leave again')).toBeVisible();
  await confirmStep(page, 'Send for approval');
  await openAs(page, 'usr_mahbub', `/en/leadership/payroll/${id}`);
  await confirmStep(page, 'Approve');
  const approved = await runOf(page, id);

  // Too much is pointed out at the person it was written for, and nothing is posted.
  await openAs(page, 'usr_jahangir', `/en/finance/salaries/${id}`);
  await main(page).getByRole('button', { name: 'Record a payout' }).click();
  await choose(page, 'Paid from', /bank/i);
  await dialog(page).getByLabel('Reference').fill('DEMO-TOO-MUCH');
  await dialog(page).getByRole('checkbox').first().click();
  const amount = dialog(page)
    .getByLabel(/^Amount/)
    .first();
  await amount.fill('999999');
  await dialog(page).getByRole('button', { name: 'Record payout' }).click();
  await expect(amount).toHaveAttribute('aria-invalid', 'true');
  await expect(dialog(page).getByText('This is more than is still to pay.').first()).toBeVisible();
  expect((await payableOf(page, id)).settledMinor).toBe(0);
  await amount.fill('1000.50');
  await dialog(page).getByRole('button', { name: 'Record payout' }).click();
  await expect(dialog(page)).toBeHidden();
  const payable = await payableOf(page, id);
  expect(payable.settledMinor).toBeGreaterThanOrEqual(100_050);
  expect(payable.settledMinor + payable.outstandingMinor).toBe(approved.netMinor);
  await booksBalance(page);
});

test('the same month cannot be paid twice for the same people', async ({ page }) => {
  test.setTimeout(150_000);
  await prepareOctober(page);
  await openReady(page, '/en/hr/payroll/new');
  await expect(
    main(page).getByText(/Nobody can be paid for this month|No month is open/),
  ).toBeVisible();
});

test('a salary is written in taka and refuses what is no amount', async ({ page }) => {
  test.setTimeout(120_000);
  await openAs(page, 'usr_anis', `/en/hr/employees/${staff('nasrin')}?tab=salary`);
  await main(page).getByRole('button', { name: 'Change salary' }).click();
  const base = dialog(page).getByLabel('Base salary');
  await dialog(page).getByLabel('Reason').last().fill('Yearly increase');
  for (const wrong of ['0', '-5', '12.345', 'abc']) {
    await base.fill(wrong);
    await dialog(page).getByRole('button', { name: 'Save' }).click();
    await expect(base).toHaveAttribute('aria-invalid', 'true');
  }
  await base.fill('22000.50');
  await dialog(page).getByRole('button', { name: 'Save' }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(main(page).getByText('Yearly increase')).toBeVisible();
});

test('nobody decides about themselves', async ({ page }) => {
  test.setTimeout(120_000);
  await openAs(page, 'usr_anis', '/en/hr/my-work/leave');
  await main(page).getByRole('button', { name: 'Ask for leave' }).click();
  await sendForm(page, 'Send request', async () => {
    await choose(page, 'Kind of leave', /Casual leave/);
    await dialog(page).getByLabel('First day').fill('2026-11-26');
    await dialog(page).getByLabel('Last day').fill('2026-11-26');
    await dialog(page).getByLabel('Reason').fill('My own request');
  });
  await openReady(page, '/en/hr/leave');
  const own = entry(page, 'My own request');
  await expect(own).toBeVisible();
  await expect(own.getByRole('button', { name: /^Approve/ })).toHaveCount(0);
  await openReady(page, `/en/hr/employees/${staff('anis')}?tab=salary`);
  await expect(main(page).getByRole('button', { name: 'Change salary' })).toHaveCount(0);
});

test('addresses of the HR office open for nobody else', async ({ page, context }) => {
  test.setTimeout(180_000);
  await ownRecords(page);
  const office = [
    '/hr',
    `/hr/employees/${staff('nasrin')}`,
    '/hr/attendance',
    '/hr/leave',
    '/hr/payroll',
    `/hr/payroll/${september}`,
    `/hr/payroll/${september}/payslips/${staff('nasrin')}`,
    '/hr/salary-setup',
    `/finance/salaries/${september}`,
    `/leadership/payroll/${september}`,
  ];
  for (const account of ['usr_nasrin', 'usr_shirin', 'usr_tahmid']) {
    await signInAs(context, account);
    for (const path of office) {
      await page.goto(`/en${path}`);
      await expect(page, `${account} ${path}`).toHaveURL(/unauthorized/);
    }
    for (const path of [
      '/hr/employees',
      `/hr/employees/${staff('nasrin')}/salary`,
      `/payroll/runs/${september}`,
      `/payroll/runs/${september}/payslips/${staff('sadia')}`,
    ])
      expect((await answerOf(page, path)).status, `${account} ${path}`).toBe(403);
  }
  // Students and guardians have no work of their own here either.
  for (const [account, slug] of [
    ['usr_shirin', 'guardian'],
    ['usr_tahmid', 'student'],
  ] as const) {
    await signInAs(context, account);
    await page.goto(`/en/${slug}/my-work`);
    await expect(page).toHaveURL(/unauthorized/);
    expect((await answerOf(page, '/me/staff')).status).toBe(403);
  }
});

test('the books leave payroll out for somebody without a payroll permission', async ({
  page,
  context,
}) => {
  test.setTimeout(180_000);
  await setDemo(context, { account: 'usr_farhana' });
  await openReady(page, '/en/admin');
  type Role = { id: string; version: number; permissions: string[] };
  const { body: roles } = await answerOf<Role[]>(page, '/access/roles');
  const { version, permissions } = roles.find(({ id }) => id === 'finance')!;
  const changed = await page.request.put('/api/v1/access/roles/finance', {
    data: {
      version,
      permissions: permissions.filter((permission) => !permission.startsWith('payroll.')),
      reason: 'The second person of the office does not pay salaries',
    },
  });
  expect(changed.ok()).toBe(true);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  const books = [
    '/finance',
    '/finance/ledger',
    '/finance/ledger?tab=accounts',
    '/finance/reports?tab=statement',
  ];
  await signInAs(context, 'usr_jahangir');
  for (const [locale, note] of [
    ['en', 'Payroll is not included'],
    ['bn', 'বেতন ধরা হয়নি'],
  ] as const) {
    for (const path of books) {
      await openReady(page, `/${locale}${path}`);
      await expect(main(page).getByText(note), path).toBeVisible();
      for (const width of [1440, 1024, 768, 390, 360]) {
        await page.setViewportSize({ width, height: 900 });
        expect(await horizontalOverflow(page), `${path} ${width}`).toBeLessThanOrEqual(0);
      }
      await page.setViewportSize({ width: 1440, height: 900 });
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html}`)).toEqual([]);
    }
  }
  await openReady(page, '/en/finance/ledger?source=payroll');
  await expect(main(page).getByText(/PRL-|Salaries of/)).toHaveCount(0);
  await booksBalance(page);

  // The principal decides about payrolls, and reads the same books in full.
  await signInAs(context, 'usr_mahbub');
  const { body } = await answerOf<{ items: unknown[]; payrollIncluded: boolean }>(
    page,
    '/finance/journals?source=payroll',
  );
  expect(body.payrollIncluded).toBe(true);
  expect(body.items.length).toBeGreaterThan(0);
});

const pages = [
  ['/hr', 'usr_anis'],
  ['/hr/employees', 'usr_anis'],
  [`/hr/employees/${staff('nasrin')}?tab=attendance`, 'usr_anis'],
  [`/hr/employees/${staff('nasrin')}?tab=salary`, 'usr_anis'],
  ['/hr/duties', 'usr_anis'],
  ['/hr/attendance', 'usr_anis'],
  ['/hr/attendance?tab=month', 'usr_anis'],
  ['/hr/attendance/corrections', 'usr_anis'],
  ['/hr/attendance/events', 'usr_anis'],
  ['/hr/leave', 'usr_anis'],
  ['/hr/leave?tab=types', 'usr_anis'],
  ['/hr/payroll', 'usr_anis'],
  ['/hr/payroll/new', 'usr_anis'],
  [`/hr/payroll/${september}`, 'usr_anis'],
  [`/hr/payroll/${september}/payslips/${staff('nasrin')}`, 'usr_anis'],
  ['/hr/salary-setup', 'usr_anis'],
  ['/hr/rules', 'usr_anis'],
  ['/finance/salaries', 'usr_jahangir'],
  [`/finance/salaries/${september}`, 'usr_jahangir'],
  [`/leadership/payroll/${september}`, 'usr_mahbub'],
  ['/admin/payroll', 'usr_farhana'],
  ['/teacher/my-work', 'usr_nasrin'],
  ['/teacher/my-work/attendance', 'usr_nasrin'],
  ['/teacher/my-work/leave', 'usr_nasrin'],
  ['/teacher/my-work/tasks', 'usr_nasrin'],
  [`/teacher/my-work/payslips/${september}`, 'usr_nasrin'],
  ['/campus/my-work', 'usr_roksana'],
] as const;

for (const [path, account] of pages) {
  test(`${path} fits every screen and is accessible`, async ({ page, context }) => {
    test.setTimeout(120_000);
    await setDemo(context, { account });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const locale of ['en', 'bn']) {
      await openReady(page, `/${locale}${path}`);
      for (const width of [1440, 1024, 768, 390, 360]) {
        await page.setViewportSize({ width, height: 900 });
        expect(await horizontalOverflow(page), `${locale} ${width}`).toBeLessThanOrEqual(0);
        expect(await tablesTooWide(page), `${locale} ${width}`).toEqual([]);
      }
      await page.setViewportSize({ width: 1440, height: 900 });
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html}`)).toEqual([]);
    }
  });
}
