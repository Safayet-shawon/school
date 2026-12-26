import { activitySeeds, approvalSeeds, noticeSeeds, notificationSeeds } from '../fixtures/feeds';
import { peopleBySchool, personId, type PersonKey } from '../fixtures/people';
import { freeTeacherSeeds, lessonSeeds } from '../fixtures/school';
import type { Dataset } from './types';

/** Raise this when the shape changes. Saved data from another version is dropped. */
export const datasetVersion = 1;

/** The starting records of one school, with its own people in every record. */
export function createDataset(slug: string): Dataset {
  const names = peopleBySchool[slug]!;
  const keys = Object.keys(names) as PersonKey[];
  const id = (key: PersonKey) => personId(slug, key);
  const name = (key: PersonKey) => names[key];
  return structuredClone<Dataset>({
    version: datasetVersion,
    institution: slug,
    people: Object.fromEntries(keys.map((key) => [id(key), { id: id(key), name: name(key) }])),
    approvals: approvalSeeds.map(({ by, ...rest }) => ({ ...rest, requestedById: id(by) })),
    notices: noticeSeeds.map(({ by, ...rest }) => ({ ...rest, authorId: id(by) })),
    activity: activitySeeds(name).map(({ by, ...rest }) => ({ ...rest, actorId: id(by) })),
    notifications: notificationSeeds(name),
    reads: { [id('farhana')]: ['ntf_4'] },
    lessons: lessonSeeds.map(({ by, ...rest }) => ({ ...rest, teacherId: id(by) })),
    freeTeachers: freeTeacherSeeds.map(({ by, ...rest }) => ({ ...rest, teacherId: id(by) })),
    covers: [],
    failedLogins: {},
    created: 0,
  });
}
