import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { horizontalOverflow, setDemo, tablesTooWide } from './helpers';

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
  ['/admin/admission', 'usr_farhana'],
  ['/admin/admission/applications', 'usr_farhana'],
  ['/admin/admission/applications/apl_rajarbag_3', 'usr_farhana'],
  ['/admin/admission/applications/apl_rajarbag_7/enroll', 'usr_farhana'],
  ['/admin/admission/settings', 'usr_farhana'],
  ['/admin/admission/settings/admission-2027', 'usr_farhana'],
  ['/admin/admission/settings/new', 'usr_farhana'],
  ['/admin/students', 'usr_farhana'],
  ['/admin/students/std_rajarbag_tahmid', 'usr_farhana'],
  ['/admin/students/std_rajarbag_tahmid?tab=guardians', 'usr_farhana'],
  ['/admin/students/std_rajarbag_tahmid?tab=documents', 'usr_farhana'],
  ['/admin/students/std_rajarbag_tahmid?tab=history', 'usr_farhana'],
  ['/admin/students/std_rajarbag_tahmid/registration', 'usr_farhana'],
  ['/admin/guardians', 'usr_farhana'],
  ['/admin/promotions', 'usr_farhana'],
  ['/admin/promotions/new', 'usr_farhana'],
  ['/admin/student-imports', 'usr_farhana'],
  ['/admission', null],
  ['/admission/apply', null],
  ['/admission/progress', null],
  ['/student/record', 'usr_tahmid'],
  ['/guardian/children', 'usr_shirin'],
  ['/guardian/children/std_rajarbag_tahmid', 'usr_shirin'],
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
        expect(await tablesTooWide(page), `tables at ${width}px`).toEqual([]);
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
