import { expect, test } from '@playwright/test';
import { horizontalOverflow, openReady, setDemo } from './helpers';
import { guardianJourney, studentJourney, tahmid } from './portal-journey';

test('the student portal works on a phone', async ({ page }) => {
  test.setTimeout(150_000);
  await studentJourney(page);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});

test('the guardian portal works on a phone', async ({ page }) => {
  test.setTimeout(150_000);
  await guardianJourney(page);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});

test('the bar at the foot leads to what a student opens every day', async ({ page, context }) => {
  await setDemo(context, { account: 'usr_tahmid' });
  await openReady(page, '/bn/student');
  const bar = page.locator('nav').filter({ visible: true }).last();
  await bar.getByRole('link', { name: 'রুটিন' }).tap();
  await expect(page).toHaveURL('/bn/student/routine');
  await bar.getByRole('link', { name: 'বাড়ির কাজ' }).tap();
  await expect(page).toHaveURL('/bn/student/homework');
});

const child = `/guardian/children/${tahmid}`;
for (const [path, account] of [
  ['/student', 'usr_tahmid'],
  ['/student/routine', 'usr_tahmid'],
  ['/student/attendance', 'usr_tahmid'],
  ['/student/results/exm_oct', 'usr_tahmid'],
  ['/student/reports', 'usr_tahmid'],
  ['/student/notifications', 'usr_tahmid'],
  ['/guardian', 'usr_shirin'],
  [`${child}/exams`, 'usr_shirin'],
  [`${child}/support`, 'usr_shirin'],
  ['/guardian/requests', 'usr_shirin'],
  ['/guardian/requests/new', 'usr_shirin'],
]) {
  test(`every control on ${path} is at least 44px tall`, async ({ page, context }) => {
    await setDemo(context, { account });
    await openReady(page, `/en${path}`);
    const small = await page
      .locator('header button, main button, main a, nav a, nav button')
      .evaluateAll((nodes) =>
        nodes
          .map((node) => ({ height: node.getBoundingClientRect().height, name: node.textContent }))
          .filter(({ height }) => height > 0 && height < 43.99)
          .map(({ height, name }) => `${name}: ${height}`),
      );
    expect(small).toEqual([]);
  });
}
