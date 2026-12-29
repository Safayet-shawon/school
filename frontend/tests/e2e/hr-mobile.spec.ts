import { expect, test } from '@playwright/test';
import { choose, dialog, main, openAs } from './discipline-journey';
import { horizontalOverflow, openReady, setDemo } from './helpers';
import { sendForm } from './hr-journey';

test('a teacher sees the day, asks for leave and reads a payslip on a phone', async ({ page }) => {
  test.setTimeout(150_000);
  await openAs(page, 'usr_nasrin', '/en/teacher/my-work');
  await expect(main(page).getByText(/Duty today/)).toBeVisible();
  await openReady(page, '/en/teacher/my-work/leave');
  await main(page).getByRole('button', { name: 'Ask for leave' }).tap();
  await sendForm(page, 'Send request', async () => {
    await choose(page, 'Kind of leave', /Casual leave/);
    await dialog(page).getByLabel('First day').fill('2026-11-24');
    await dialog(page).getByLabel('Last day').fill('2026-11-24');
    await dialog(page).getByLabel('Reason').fill('A visit to the bank');
  });
  await expect(main(page).getByText('A visit to the bank')).toBeVisible();
  await openReady(page, '/en/teacher/my-work/payslips');
  await main(page)
    .getByRole('link', { name: /September 2026/ })
    .tap();
  await expect(main(page).getByRole('heading', { name: 'Payslip' })).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'Print' })).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});

for (const [path, account] of [
  ['/hr', 'usr_anis'],
  ['/hr/employees', 'usr_anis'],
  ['/hr/attendance', 'usr_anis'],
  ['/hr/leave', 'usr_anis'],
  ['/hr/payroll/prl_rajarbag_00001', 'usr_anis'],
  ['/finance/salaries/prl_rajarbag_00001', 'usr_jahangir'],
  ['/teacher/my-work', 'usr_nasrin'],
  ['/teacher/my-work/attendance', 'usr_nasrin'],
  ['/teacher/my-work/tasks', 'usr_nasrin'],
  ['/campus/my-work', 'usr_roksana'],
] as const) {
  test(`every control on ${path} is at least 44px tall`, async ({ page, context }) => {
    await setDemo(context, { account });
    await openReady(page, `/en${path}`);
    const small = await page
      // The whole line of a checkbox or a radio can be pressed, so its box may be smaller.
      .locator(
        'header button, main button:not([role=checkbox]):not([role=radio]), nav a, nav button',
      )
      .evaluateAll((nodes) =>
        nodes
          .map((node) => ({ height: node.getBoundingClientRect().height, name: node.textContent }))
          .filter(({ height }) => height > 0 && height < 43.99)
          .map(({ height, name }) => `${name}: ${height}`),
      );
    expect(small).toEqual([]);
  });
}
