import { http, HttpResponse } from 'msw';
import type { AcademicOverview } from '@/api/types';
import { can, scopesOf } from '@/platform/access/permissions';
import { reachesSection } from '@/platform/access/scopes';
import { today } from '../clock';
import { approvedOf, sameCourse, type Course } from '../data/curriculum';
import { yearClosed } from '../data/links';
import { reachesCourse, sectionRef, seesDrafts, stateOf, subjectRef } from '../data/schedule';
import { reachesPlace, seated } from '../data/students';
import { openDraft, timetableSummary } from '../data/timetables';
import { missing, open, queryOf, url } from '../http';
import { coursesOf, isHistory } from '../rules/scheduling';

export const academicOverviewHandlers = [
  http.get(url('/academics/overview'), async (info) => {
    const context = await open(info, 'academics.view', { everywhere: false });
    if (context instanceof Response) return context;
    const data = context.read();
    const { session } = context;
    const params = queryOf(info.request);
    const yearId =
      params.get('yearId') ?? data.years.find((row) => row.status === 'active')?.id ?? null;
    const year = data.years.find((row) => row.id === yearId);
    if (yearId && !year) return missing();
    const term = data.terms.find((row) => row.id === params.get('termId'));

    // The routine that counts is the one of today, or of the nearest day inside the chosen term.
    const span = term ?? year;
    const day = !span
      ? today()
      : span.startsOn > today()
        ? span.startsOn
        : span.endsOn < today()
          ? span.endsOn
          : today();

    const scopes = scopesOf(session, 'academics.view');
    const level = (id: string) => data.classes.find((row) => row.id === id)?.level ?? 0;
    const sections = data.sections
      .filter(
        (row) =>
          !context.empty &&
          row.yearId === yearId &&
          row.status === 'active' &&
          (['campusId', 'shiftId', 'classId', 'groupId'] as const).every(
            (key) => !params.get(key) || row[key] === params.get(key),
          ) &&
          (!params.get('sectionId') || row.id === params.get('sectionId')),
      )
      .map((section) => ({
        section,
        whole: scopes.some((scope) => reachesSection(scope, section)),
        courses: coursesOf(data, section.id).filter((course) =>
          scopes.some((scope) => reachesSection(scope, section, course.subjectId)),
        ),
      }))
      .filter((item) => item.whole || item.courses.length > 0)
      .sort(
        (a, b) =>
          level(a.section.classId) - level(b.section.classId) ||
          a.section.code.localeCompare(b.section.code),
      );

    const syllabuses: Course[] = [];
    const rows = sections.map(({ section, whole, courses }) => {
      const own = courses.map((course) => ({
        yearId: section.yearId,
        classId: section.classId,
        subjectId: course.subjectId,
      }));
      for (const course of own) {
        if (!syllabuses.some((item) => sameCourse(item, course))) syllabuses.push(course);
      }
      const published = data.timetables.filter(
        (row) => row.sectionId === section.id && row.status === 'published',
      );
      const routine = reachesCourse(session, 'timetables.view', section)
        ? (published.find((row) => stateOf(data, row, day) === 'running') ??
          published.find((row) => stateOf(data, row, day) === 'upcoming'))
        : undefined;
      const draft = seesDrafts(session, section) ? openDraft(data, section.id) : undefined;
      return {
        section: sectionRef(data, section.id),
        classId: section.classId,
        shiftId: section.shiftId,
        room: whole ? (data.rooms.find((row) => row.id === section.roomId)?.name ?? null) : null,
        students: reachesPlace(session, 'students.view', section)
          ? seated(data, section.id).length
          : null,
        courses: courses.length,
        withoutTeacher: courses.filter((course) => course.teacherIds.length === 0).length,
        routine: routine ? timetableSummary(data, session, routine) : null,
        draft: draft ? timetableSummary(data, session, draft) : null,
        syllabuses: own.length,
        syllabusesApproved: own.filter((course) => approvedOf(data, course)).length,
      };
    });

    const seen = new Set(sections.map((item) => item.section.id));
    const sum = (key: 'courses' | 'withoutTeacher') =>
      rows.reduce((total, row) => total + row[key], 0);
    const body: AcademicOverview = {
      yearId,
      counts: {
        sections: rows.length,
        published: rows.filter((row) => row.routine).length,
        drafts: rows.filter((row) => row.draft).length,
        withoutRoutine: rows.filter((row) => !row.routine).length,
        courses: sum('courses'),
        coursesWithoutTeacher: sum('withoutTeacher'),
        syllabuses: syllabuses.length,
        syllabusesApproved: syllabuses.filter((course) => approvedOf(data, course)).length,
      },
      sections: rows,
      missingTeachers: sections.flatMap(({ section, courses }) =>
        courses
          .filter((course) => course.teacherIds.length === 0)
          .map((course) => ({
            mappingId: course.mapping.id,
            section: sectionRef(data, section.id),
            subject: subjectRef(data, course.subjectId),
          })),
      ),
      attention:
        !yearId || yearClosed(data, yearId)
          ? []
          : data.timetables
              .filter((row) => seen.has(row.sectionId) && !isHistory(data, row))
              .map((row) => timetableSummary(data, session, row))
              .filter((row) => row.blocking > 0),
      events:
        context.empty || !can(session, 'calendar.view')
          ? []
          : data.events
              .filter(
                (row) =>
                  row.status === 'scheduled' &&
                  row.yearId === yearId &&
                  row.endsOn >= day &&
                  (!term || row.startsOn <= term.endsOn),
              )
              .sort((a, b) => a.startsOn.localeCompare(b.startsOn))
              .slice(0, 5)
              .map((row) => ({ ...row, dependents: 0, locked: yearClosed(data, row.yearId) })),
    };
    return HttpResponse.json(body);
  }),
];
