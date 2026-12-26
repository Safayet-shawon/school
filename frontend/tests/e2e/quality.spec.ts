import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { horizontalOverflow, setDemo } from './helpers';

const pages = [
  ['/login', null],
  ['/forgot-password', null],
  ['/session-expired', null],
  ['/unauthorized', 'usr_tahmid'],
  ['/admin', 'usr_farhana'],
  ['/admin/approvals', 'usr_farhana'],
  ['/admin/notices', 'usr_farhana'],
  ['/admin/institution', 'usr_farhana'],
  ['/admin/branding', 'usr_farhana'],
  ['/admin/preferences', 'usr_farhana'],
  ['/admin/campuses', 'usr_farhana'],
  ['/admin/setup', 'usr_farhana'],
  ['/admin/years', 'usr_farhana'],
  ['/admin/shifts', 'usr_farhana'],
  ['/admin/classes', 'usr_farhana'],
  ['/admin/subjects', 'usr_farhana'],
  ['/admin/rooms', 'usr_farhana'],
  ['/admin/calendar', 'usr_farhana'],
  ['/admin/policies', 'usr_farhana'],
  ['/admin/people', 'usr_farhana'],
  ['/admin/people/mbr_rajarbag_delwar', 'usr_farhana'],
  ['/admin/roles', 'usr_farhana'],
  ['/admin/access', 'usr_farhana'],
  ['/admin/imports', 'usr_farhana'],
  ['/admin/activity', 'usr_farhana'],
  ['/teacher', 'usr_nasrin'],
  ['/dev/components', 'usr_farhana'],
] as const;

for (const locale of ['en', 'bn']) {
  for (const [path, account] of pages) {
    test(`${locale}${path} is accessible and fits every width`, async ({ page, context }) => {
      if (account) await setDemo(context, { account });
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
