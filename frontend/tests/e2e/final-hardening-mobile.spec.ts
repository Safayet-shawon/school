import { expect, test } from '@playwright/test';
import {
  doubleText,
  horizontalOverflow,
  openReady,
  setDemo,
  watchMovement,
  workspaceAccounts,
} from './helpers';

/** One page for every kind of part that once was too wide: pages of a list, dates, badges, forms. */
const more: Record<string, string[]> = {
  admin: ['/admin/access', '/admin/activity', '/admin/attendance', '/admin/calendar'],
  examinations: ['/examinations/seating', '/examinations/invigilators'],
  platform: ['/platform/tickets'],
  inventory: ['/inventory/requisitions'],
};

for (const [workspace, account] of workspaceAccounts)
  for (const locale of ['en', 'bn'])
    test(`/${locale}/${workspace} stays on a phone of 390px with text at twice its size`, async ({
      page,
      context,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await setDemo(context, { account });
      const movement = await watchMovement(page);
      for (const path of [`/${workspace}`, ...(more[workspace] ?? [])]) {
        await openReady(page, `/${locale}${path}`);
        expect(await movement(), path).toBeLessThanOrEqual(0.1);
        await doubleText(page);
        expect(await horizontalOverflow(page), path).toBeLessThanOrEqual(0);
        // Nothing may be cut off to reach that.
        const hidden = await page.evaluate(() =>
          [document.documentElement, document.body, document.querySelector('main')!]
            .map((node) => getComputedStyle(node).overflowX)
            .filter((value) => value !== 'visible'),
        );
        expect(hidden, path).toEqual([]);
      }
      // Every item of the bar at the foot can still be seen and pressed.
      const items = page.locator('nav.fixed').locator('a, button');
      for (const box of await items.evaluateAll((nodes) =>
        nodes.map((node) => node.getBoundingClientRect().toJSON() as DOMRect),
      )) {
        expect(box.left).toBeGreaterThanOrEqual(0);
        expect(box.right).toBeLessThanOrEqual(390);
        expect(box.height).toBeGreaterThanOrEqual(44);
      }
    });
