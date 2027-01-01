import { beforeEach, describe, expect, it, vi } from 'vitest';
import { contextKey } from '@/platform/access/context';
import { dropDraft, dropDrafts, findDraft, keepDraft } from '@/platform/session/drafts';
import { isBoard } from '@/sections/school-administration/planning/builder/board';

const isText = (value: unknown): value is string => typeof value === 'string';
const who = (institutionId: string, userId: string) =>
  contextKey({ institutionId, user: { id: userId } } as Parameters<typeof contextKey>[0]);
const farhana = { context: who('inst-1', 'usr_farhana'), record: 'timetable/a' };
const draft = { version: 3, at: Date.now(), value: 'work' };

beforeEach(() => sessionStorage.clear());

describe('work that was not saved yet', () => {
  it('is found again by the same person, at the same school, for the same record', () => {
    expect(keepDraft(farhana, draft)).toBe(true);
    expect(findDraft(farhana, isText)).toEqual(draft);
    for (const other of [
      { ...farhana, context: who('inst-2', 'usr_farhana') },
      { ...farhana, context: who('inst-1', 'usr_lutfor') },
      { ...farhana, record: 'timetable/b' },
    ]) {
      expect(findDraft(other, isText)).toBeUndefined();
    }
    dropDraft(farhana);
    expect(findDraft(farhana, isText)).toBeUndefined();
  });

  it('is gone for everybody after signing out, and nothing else is touched', () => {
    keepDraft(farhana, draft);
    keepDraft({ ...farhana, record: 'timetable/b' }, draft);
    sessionStorage.setItem('something-else', 'stays');
    dropDrafts();
    expect(sessionStorage).toHaveLength(1);
    expect(sessionStorage.getItem('something-else')).toBe('stays');
  });

  it('is removed when somebody else signs in, but waits while the same person changes school', () => {
    const atShapla = { ...farhana, context: who('inst-2', 'usr_farhana') };
    keepDraft(farhana, draft);
    keepDraft(atShapla, draft);
    dropDrafts('usr_farhana');
    expect(findDraft(farhana, isText)).toEqual(draft);
    expect(findDraft(atShapla, isText)).toEqual(draft);
    dropDrafts('usr_lutfor');
    expect(sessionStorage).toHaveLength(0);
  });

  it.each(['{', 'null', '{"version":"3","at":1,"value":"x"}', '{"version":3,"at":1,"value":7}'])(
    'throws away what cannot be read: %s',
    (text) => {
      const name = `zs-draft:${farhana.context}:${farhana.record}`;
      sessionStorage.setItem(name, text);
      expect(findDraft(farhana, isText)).toBeUndefined();
      expect(sessionStorage.getItem(name)).toBeNull();
    },
  );

  it('says so when the browser has no room or refuses', () => {
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    expect(keepDraft(farhana, draft)).toBe(false);
    full.mockRestore();
  });

  it('is a board only when every lesson is whole', () => {
    const entry = {
      id: 'a',
      weekday: 0,
      periodId: 'p1',
      subjectId: 'maths',
      teacherId: null,
      roomId: 'r1',
    };
    const board = { templateId: 't', entries: [entry] };
    expect(isBoard(board)).toBe(true);
    for (const wrong of [
      null,
      { ...board, templateId: 1 },
      { ...board, entries: {} },
      { ...board, entries: [null] },
      { ...board, entries: [{ ...entry, weekday: 7 }] },
      { ...board, entries: [{ ...entry, teacherId: undefined }] },
    ]) {
      expect(isBoard(wrong)).toBe(false);
    }
  });
});
