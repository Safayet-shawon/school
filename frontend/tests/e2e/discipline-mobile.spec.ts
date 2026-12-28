import { expect, test } from '@playwright/test';
import { nextClass, wholeJourney } from './discipline-journey';
import { horizontalOverflow, openReady, setDemo } from './helpers';

test('the whole way of a case works on a phone', async ({ page }) => {
  test.setTimeout(150_000);
  await wholeJourney(page);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});

test('corrective work is reviewed with one thumb, in Bangla', async ({ page, context }) => {
  await setDemo(context, { account: 'usr_nasrin' });
  await openReady(page, `/bn/teacher/classroom/${nextClass}`);
  const open = page.getByRole('main').getByRole('button', { name: 'কাজ যাচাই করুন' });
  await open.tap();
  const form = page.getByRole('dialog');
  await form.getByRole('radio').first().tap();
  await form.locator('button[type=submit]').tap();
  await expect(form).toBeHidden();
  await expect(open).toHaveCount(0);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
});

for (const [path, account] of [
  ['/teacher/discipline', 'usr_nasrin'],
  ['/teacher/discipline?tab=verification', 'usr_nasrin'],
  ['/teacher/discipline/new', 'usr_nasrin'],
  ['/teacher/discipline/dcs_rajarbag_0005', 'usr_nasrin'],
  ['/leadership/discipline', 'usr_nurjahan'],
  ['/leadership/discipline/meetings', 'usr_nurjahan'],
  ['/leadership/discipline/reports', 'usr_nurjahan'],
  ['/leadership/discipline/clearance', 'usr_mahbub'],
  ['/guardian/messages', 'usr_shirin'],
]) {
  test(`every control on ${path} is at least 44px tall`, async ({ page, context }) => {
    await setDemo(context, { account });
    await openReady(page, `/en${path}`);
    const small = await page
      // The whole line of a checkbox can be pressed, so its box may be smaller.
      .locator('header button, main button:not([role=checkbox]), nav a, nav button')
      .evaluateAll((nodes) =>
        nodes
          .map((node) => ({ height: node.getBoundingClientRect().height, name: node.textContent }))
          .filter(({ height }) => height > 0 && height < 43.99)
          .map(({ height, name }) => `${name}: ${height}`),
      );
    expect(small).toEqual([]);
  });
}
