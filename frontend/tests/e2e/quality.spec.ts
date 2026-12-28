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
  ['/admin/academics', 'usr_farhana'],
  ['/admin/timetables', 'usr_farhana'],
  ['/admin/timetables/routine-c11-a-1', 'usr_farhana'],
  ['/admin/timetables/routine-c9-b-2', 'usr_farhana'],
  ['/admin/routines', 'usr_farhana'],
  ['/admin/routines?sectionId=c9-b', 'usr_farhana'],
  ['/admin/routines?teacherId=usr_golam&view=day', 'usr_farhana'],
  ['/admin/routines?view=month', 'usr_farhana'],
  ['/admin/substitutes', 'usr_farhana'],
  ['/admin/substitutes?tab=history', 'usr_farhana'],
  ['/admin/syllabus', 'usr_farhana'],
  ['/admin/syllabus/syllabus-mathematics-c9-2', 'usr_farhana'],
  ['/admin/syllabus/syllabus-bangla-c9-1', 'usr_farhana'],
  ['/admin/planning', 'usr_farhana'],
  ['/admin/planning?tab=homework', 'usr_farhana'],
  ['/admin/planning?tab=calendar', 'usr_farhana'],
  ['/admin/periods', 'usr_farhana'],
  ['/admin/periods?tab=needs', 'usr_farhana'],
  ['/admin/periods?tab=availability', 'usr_farhana'],
  ['/admin/periods?tab=settings', 'usr_farhana'],
  ['/teacher/routines', 'usr_nasrin'],
  ['/teacher/syllabus/syllabus-mathematics-c9-2', 'usr_nasrin'],
  ['/teacher/planning', 'usr_nasrin'],
  ['/admission', null],
  ['/admission/apply', null],
  ['/admission/progress', null],
  ['/student/record', 'usr_tahmid'],
  ['/guardian/children', 'usr_shirin'],
  ['/guardian/children/std_rajarbag_tahmid', 'usr_shirin'],
  ['/teacher', 'usr_nasrin'],
  ['/teacher/classes', 'usr_nasrin'],
  ['/teacher/classes/c9-b', 'usr_nasrin'],
  ['/teacher/classes/c10-a', 'usr_nasrin'],
  ['/teacher/classroom/2026-11-17~routine-c9-b-2~c9-b-2-5', 'usr_nasrin'],
  ['/teacher/attendance', 'usr_nasrin'],
  ['/teacher/attendance/2026-11-17~routine-c9-b-2~c9-b-2-5', 'usr_nasrin'],
  ['/teacher/attendance/2026-11-17~routine-c9-b-2~c9-b-2-1', 'usr_nasrin'],
  ['/teacher/attendance/history', 'usr_nasrin'],
  ['/teacher/attendance/history?tab=reports', 'usr_nasrin'],
  ['/teacher/attendance/corrections', 'usr_nasrin'],
  ['/teacher/planning?tab=homework', 'usr_nasrin'],
  ['/admin/attendance', 'usr_farhana'],
  ['/admin/attendance?tab=reports', 'usr_farhana'],
  ['/admin/attendance?tab=registers', 'usr_farhana'],
  ['/admin/attendance/corrections', 'usr_farhana'],
  ['/teacher/discipline', 'usr_nasrin'],
  ['/teacher/discipline?tab=verification', 'usr_nasrin'],
  ['/teacher/discipline/new', 'usr_nasrin'],
  ['/teacher/discipline/dcs_rajarbag_0005', 'usr_nasrin'],
  ['/admin/discipline', 'usr_farhana'],
  ['/admin/discipline/dcs_rajarbag_0008', 'usr_farhana'],
  ['/admin/discipline/meetings', 'usr_farhana'],
  ['/admin/discipline/reports', 'usr_farhana'],
  ['/admin/students/std_rajarbag_tahmid?tab=discipline', 'usr_farhana'],
  ['/leadership', 'usr_nurjahan'],
  ['/leadership/notices', 'usr_nurjahan'],
  ['/leadership/discipline', 'usr_nurjahan'],
  ['/leadership/discipline/dcs_rajarbag_0009', 'usr_mahbub'],
  ['/leadership/discipline/meetings', 'usr_nurjahan'],
  ['/leadership/discipline/reports', 'usr_nurjahan'],
  ['/leadership/discipline/clearance', 'usr_mahbub'],
  ['/guardian/messages', 'usr_shirin'],
  ['/examinations', 'usr_rafiq'],
  ['/examinations/exams', 'usr_rafiq'],
  ['/examinations/exams/new', 'usr_rafiq'],
  ['/examinations/exams/exm_dec?tab=schedule', 'usr_rafiq'],
  ['/examinations/exams/exm_annual', 'usr_rafiq'],
  ['/examinations/exams/exm_dec/edit', 'usr_rafiq'],
  ['/examinations/schedule', 'usr_rafiq'],
  ['/examinations/schedule?view=calendar', 'usr_rafiq'],
  ['/examinations/schedule?view=timetable', 'usr_rafiq'],
  ['/examinations/marks', 'usr_rafiq'],
  ['/examinations/verification', 'usr_rafiq'],
  ['/examinations/approvals', 'usr_rafiq'],
  ['/examinations/results', 'usr_rafiq'],
  ['/examinations/results/exm_oct', 'usr_rafiq'],
  ['/examinations/results/exm_oct/print', 'usr_rafiq'],
  ['/examinations/corrections', 'usr_rafiq'],
  ['/examinations/seating?examId=exm_annual', 'usr_rafiq'],
  ['/examinations/invigilators?examId=exm_annual', 'usr_rafiq'],
  ['/examinations/admit-cards?examId=exm_annual', 'usr_rafiq'],
  ['/teacher/examinations', 'usr_nasrin'],
  ['/teacher/examinations/marks/mrk_exm_model_sub_model_c9_mathematics_c9-b', 'usr_nasrin'],
  ['/teacher/examinations/duties', 'usr_nasrin'],
  ['/teacher/examinations/results/exm_oct', 'usr_nasrin'],
  ['/teacher/examinations/questions', 'usr_nasrin'],
  ['/teacher/examinations/question-papers', 'usr_nasrin'],
  ['/teacher/examinations/question-papers/qpr_1', 'usr_nasrin'],
  ['/leadership/examinations', 'usr_mahbub'],
  ['/leadership/examinations/approvals', 'usr_mahbub'],
  ['/leadership/examinations/results/exm_oct', 'usr_mahbub'],
  ['/leadership/examinations/corrections', 'usr_mahbub'],
  ['/admin/examinations', 'usr_mahbub'],
  ['/admin/policies?tab=grading', 'usr_farhana'],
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
