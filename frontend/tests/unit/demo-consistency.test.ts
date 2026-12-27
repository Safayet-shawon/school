// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { OwnRoutine, ScheduledLesson, SchoolDay } from '@/api/types';
import { isFree } from '@/mocks/data/covers';
import {
  calendarOn,
  coversLesson,
  findLesson,
  lessonsOn,
  periodOf,
  spanOf,
  templateBy,
} from '@/mocks/data/schedule';
import { createDataset } from '@/mocks/data/seed';
import { absenceOn, schoolDayView } from '@/mocks/data/views';
import { demoDate, demoNow } from '@/mocks/fixtures/school';
import { daysBetween, timesOverlap } from '@/shared/school-time';
import { setUpMockApi } from './mock-api';
import { admin, data, get, golam, guardian, nasrin, post, student } from './phase-03';

setUpMockApi();

const now = demoNow.slice(11, 16);
const today = `from=${demoDate}&to=${demoDate}`;
const lessons = async (query: string, caller = admin): Promise<ScheduledLesson[]> =>
  (await get(`/schedule?${today}${query}`, caller)).body.days[0].lessons;

describe.each(['rajarbag', 'shapla', 'meghna'])('the records of %s agree', (slug) => {
  const data = createDataset(slug);
  const by = <T extends { id: string }>(rows: readonly T[], id: string | null) =>
    rows.find((row) => row.id === id);

  it('has every routine in the shift, campus, room and subject plan of its section', () => {
    for (const row of data.timetables) {
      const section = by(data.sections, row.sectionId)!;
      const template = templateBy(data, row.templateId)!;
      const shift = by(data.shifts, section.shiftId)!;
      const at = `${row.id}`;
      expect(template.shiftId, at).toBe(section.shiftId);
      expect(template.yearId, at).toBe(section.yearId);
      expect([null, section.campusId], at).toContain(template.campusId);
      for (const entry of row.entries) {
        const period = periodOf(template, entry);
        expect(period?.kind, `${at} ${entry.id}`).toBe('lesson');
        expect(period!.startsAt >= shift.startsAt && period!.endsAt <= shift.endsAt).toBe(true);
        expect(data.settings.preferences.weekend).not.toContain(entry.weekday);
        const room = by(data.rooms, entry.roomId)!;
        expect(room.campusId, `${at} ${entry.id}`).toBe(section.campusId);
        expect(room.status).toBe('active');
        const mapping = data.mappings.find(
          (item) =>
            item.yearId === section.yearId &&
            item.classId === section.classId &&
            item.subjectId === entry.subjectId,
        );
        const teacher = mapping?.teachers.find((item) => item.sectionId === section.id);
        expect(teacher?.teacherId, `${at} ${entry.id}`).toBe(entry.teacherId);
      }
    }
  });

  it('never has a teacher or a room in two published lessons at once', () => {
    for (const day of daysBetween('2026-11-15', '2026-11-19')) {
      const all = lessonsOn(data, day);
      for (const [index, one] of all.entries()) {
        for (const other of all.slice(index + 1)) {
          if (!timesOverlap(one.period, other.period)) continue;
          expect(one.entry.teacherId, `${one.id} ${other.id}`).not.toBe(other.entry.teacherId);
          expect(one.entry.roomId, `${one.id} ${other.id}`).not.toBe(other.entry.roomId);
        }
      }
    }
  });

  it('sends substitutes to lessons that exist, and only someone who is free', () => {
    for (const cover of data.covers) {
      const lesson = lessonsOn(data, cover.date).find((item) =>
        coversLesson(cover, { ...item.entry, ...item.period, sectionId: item.section.id }),
      );
      expect(lesson?.entry.roomId, cover.id).toBe(cover.roomId);
      expect(calendarOn(data, cover.date).open, cover.id).toBe(true);
      const others = { ...data, covers: data.covers.filter((row) => row !== cover) };
      expect(isFree(others, cover.teacherId, cover), cover.id).toBe(true);
    }
  });

  it('shows classes without a teacher only while their shift is at school', () => {
    const day = schoolDayView(data);
    // Only the launch school has routines, and nobody can be missed where there is no lesson.
    expect(day.uncovered).toHaveLength(data.timetables.length > 0 ? 3 : 0);
    for (const record of data.lessons) {
      const section = by(data.sections, record.sectionId)!;
      const shift = by(data.shifts, section.shiftId)!;
      const lesson = absenceOn(data, record);
      expect(lesson.startsAt >= shift.startsAt && lesson.endsAt <= shift.endsAt).toBe(true);
      expect(lesson.startsAt <= now && now < lesson.endsAt).toBe(true);
      const mapping = data.mappings.find(
        (row) => row.classId === section.classId && row.subjectId === record.subjectId,
      );
      expect(
        mapping?.teachers.some(
          (row) => row.sectionId === section.id && row.teacherId === record.teacherId,
        ),
        record.id,
      ).toBe(true);
    }
    const atSchool = data.sections.filter((row) => {
      const shift = by(data.shifts, row.shiftId)!;
      const year = by(data.years, row.yearId)!;
      return year.status === 'active' && shift.startsAt <= now && now < shift.endsAt;
    });
    expect(day.lessonsScheduled).toBe(atSchool.length);
    expect(day.lessonsRunning).toBe(atSchool.length - day.uncovered.length);
  });

  it('offers only teachers who have no lesson, and is right about how long', () => {
    const day = schoolDayView(data);
    expect(day.availableTeachers.length > 0).toBe(data.timetables.length > 0);
    for (const teacher of day.availableTeachers) {
      expect(data.lessons.map((row) => row.teacherId)).not.toContain(teacher.id);
      const own = lessonsOn(data, demoDate).filter((item) => item.entry.teacherId === teacher.id);
      const next = own.find((item) => item.period.startsAt > now);
      expect(own.some((item) => item.period.startsAt <= now && now < item.period.endsAt)).toBe(
        false,
      );
      const detail = teacher.detail!.en;
      if (next) expect(detail).toContain(`free until ${next.period.startsAt}`);
      else
        expect(detail).toMatch(own.length > 0 ? /^\w+, free from now on$/ : /^\w+, free all day$/);
    }
  });

  it('plans lessons and homework for days and lessons that exist', () => {
    for (const plan of data.lessonPlans) {
      const lesson = findLesson(data, plan.lessonId!)!;
      expect(lesson, plan.id).toMatchObject({
        date: plan.date,
        section: { id: plan.sectionId },
        entry: { subjectId: plan.subjectId, teacherId: plan.teacherId },
      });
    }
    for (const work of data.homework) {
      expect(calendarOn(data, work.assignedOn).open, work.id).toBe(true);
      expect(calendarOn(data, work.dueOn).open, work.id).toBe(true);
    }
    for (const row of data.curriculums) {
      for (const chapter of row.chapters) {
        const term = by(data.terms, chapter.termId)!;
        expect(chapter.targetDate >= term.startsOn!, chapter.id).toBe(true);
        expect(chapter.targetDate <= term.endsOn!, chapter.id).toBe(true);
      }
    }
  });

  it('keeps versions of a routine from overlapping', () => {
    const published = data.timetables.filter((row) => row.status === 'published');
    for (const row of published) {
      for (const other of published) {
        if (row === other || row.sectionId !== other.sectionId) continue;
        const [a, b] = [spanOf(data, row), spanOf(data, other)];
        expect(a.to < b.from || b.to < a.from, `${row.id} ${other.id}`).toBe(true);
      }
    }
  });
});

describe('every screen of the launch school tells the same story', () => {
  it('finds each class without a teacher in the published routine of that hour', async () => {
    const day: SchoolDay = (await get('/dashboard/school-day')).body;
    const seen = await lessons('');
    for (const item of day.uncovered) {
      const lesson = seen.find(
        (row) =>
          row.section.name.en === item.className.en && row.startsAt <= now && now < row.endsAt,
      );
      expect(lesson, item.className.en).toMatchObject({
        subject: { name: item.subject },
        teacher: { name: item.absentTeacher },
        cover: null,
      });
      expect(lesson!.room!.name.en).toContain(item.room);
    }
  });

  it('gives teacher, student and guardian the lessons the office sees', async () => {
    const mine: OwnRoutine = (await get(`/me/routine?${today}`, nasrin)).body;
    expect(mine.days[0]!.lessons).toEqual(await lessons('&teacherId=usr_nasrin'));
    const child = data().students.find((row) => row.memberId === 'mbr_rajarbag_tahmid')!;
    const ofSection = await lessons('&sectionId=c9-b');
    expect(ofSection.length).toBeGreaterThan(0);
    for (const caller of [student, guardian]) {
      const { body } = await get(`/me/students/${child.id}/routine?${today}`, caller);
      expect(body.days[0].lessons).toEqual(ofSection);
    }
  });

  it('shows a substitute sent from the overview everywhere at once', async () => {
    const before: SchoolDay = (await get('/dashboard/school-day')).body;
    const sent = await post('/cover-assignments', { lessonId: 'l1', teacherId: 'usr_golam' });
    expect(sent.status).toBe(200);
    expect(sent.body.lessonsRunning).toBe(before.lessonsRunning + 1);
    const covered = (await lessons('&sectionId=c8-b')).filter((row) => row.cover);
    expect(covered).toMatchObject([{ startsAt: '10:15', cover: { teacher: { id: 'usr_golam' } } }]);
    const routine: OwnRoutine = (await get(`/me/routine?${today}`, golam)).body;
    expect(routine.days[0]!.lessons).toContainEqual(covered[0]);
    const board = (await get(`/cover-assignments/day?date=${demoDate}`)).body;
    expect(board.lessons).toContainEqual(covered[0]);
    // And nobody else can be sent there a second time from the page of substitutes.
    const again = { lessonId: covered[0]!.id, teacherId: 'usr_habibur', reason: 'Ill' };
    expect((await post('/cover-assignments', again)).status).toBe(409);
  });
});
