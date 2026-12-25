import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { horizontalOverflow, useDemo } from './helpers';

const pages = [
  ['/login', null],
  ['/forgot-password', null],
  ['/session-expired', null],
  ['/unauthorized', 'usr_student'],
  ['/admin', 'usr_admin'],
  ['/admin/approvals', 'usr_admin'],
  ['/admin/notices', 'usr_admin'],
  ['/teacher', 'usr_teacher'],
  ['/dev/components', 'usr_admin'],
] as const;

for (const locale of ['en', 'bn']) {
  for (const [path, account] of pages) {
    test(`${locale}${path} is accessible and fits every width`, async ({ page, context }) => {
      if (account) await useDemo(context, { account });
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(`/${locale}${path}`);
      await page.waitForLoadState('networkidle');
      if (path.startsWith('/admin')) {
        await expect(page.locator('main [role="status"][aria-label]')).toHaveCount(0);
      }
      for (const width of [360, 390, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        expect(await horizontalOverflow(page), `overflow at ${width}px`).toBeLessThanOrEqual(0);
        if (width === 390 || width === 1440) {
          const { violations } = await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
            .analyze();
          expect(
            violations.map(({ id, nodes }) => [id, nodes.map((node) => node.html.slice(0, 160))]),
          ).toEqual([]);
        }
      }
      expect(errors).toEqual([]);
    });
  }
}
