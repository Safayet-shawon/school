import { api } from '../client';
import type {
  AvailabilityInput,
  CoverCancellation,
  CoverRequest,
  CoverStatus,
  CurriculumApproval,
  CurriculumCreate,
  CurriculumUpdate,
  HomeworkState,
  HomeworkInput,
  HomeworkKind,
  HomeworkUpdate,
  LessonPlanInput,
  LessonPlanUpdate,
  PeriodTemplateInput,
  PeriodTemplateUpdate,
  PlanStatus,
  ProgressInput,
  SchedulingSettingsUpdate,
  PeriodTemplateStatusChange,
  PlanStatusChange,
  SuggestionRequest,
  TimetableCheckRequest,
  TimetableCreate,
  TimetablePublication,
  TimetableReview,
  TimetableState,
  TimetableUpdate,
  TimetableWithdrawal,
  WeeklyNeedUpdate,
} from '../types';

interface Paging {
  page: number;
  pageSize: number;
}

export interface OverviewQuery {
  yearId?: string;
  termId?: string;
  campusId?: string;
  shiftId?: string;
  classId?: string;
  groupId?: string;
  sectionId?: string;
}

export interface DayRange {
  from: string;
  to: string;
}

export interface ScheduleQuery extends DayRange {
  campusId?: string;
  shiftId?: string;
  classId?: string;
  sectionId?: string;
  teacherId?: string;
  roomId?: string;
}

export interface TimetableQuery extends Paging {
  yearId?: string;
  campusId?: string;
  shiftId?: string;
  classId?: string;
  sectionId?: string;
  state?: TimetableState;
}

export interface CoverQuery extends Paging {
  from?: string;
  to?: string;
  status?: CoverStatus;
}

export interface PlanQuery extends Paging {
  sectionId?: string;
  subjectId?: string;
  classId?: string;
  status?: PlanStatus;
  from?: string;
  to?: string;
}

export interface HomeworkQuery extends PlanQuery {
  kind?: HomeworkKind;
  /** How far the teacher is with looking at it. */
  followUp?: HomeworkState;
  lessonPlanId?: string;
}

export const academicOverviewService = {
  get: (query: OverviewQuery, signal?: AbortSignal) =>
    api.get('/academics/overview', { query, signal }),
};

/** Periods, required lessons, availability and the school's own preferences. */
export const periodsService = {
  templates: (yearId: string | undefined, signal?: AbortSignal) =>
    api.get('/period-templates', { query: { yearId }, signal }),
  createTemplate: (body: PeriodTemplateInput) => api.post('/period-templates', { body }),
  updateTemplate: (templateId: string, body: PeriodTemplateUpdate) =>
    api.put('/period-templates/{templateId}', { path: { templateId }, body }),
  setTemplateStatus: (templateId: string, body: PeriodTemplateStatusChange) =>
    api.post('/period-templates/{templateId}/status', { path: { templateId }, body }),
  settings: (signal?: AbortSignal) => api.get('/scheduling-settings', { signal }),
  saveSettings: (body: SchedulingSettingsUpdate) => api.put('/scheduling-settings', { body }),
  needs: (yearId: string | undefined, signal?: AbortSignal) =>
    api.get('/weekly-needs', { query: { yearId }, signal }),
  saveNeed: (mappingId: string, body: WeeklyNeedUpdate) =>
    api.put('/weekly-needs/{mappingId}', { path: { mappingId }, body }),
  availability: (signal?: AbortSignal) => api.get('/availability', { signal }),
  addAvailability: (body: AvailabilityInput) => api.post('/availability', { body }),
  removeAvailability: (availabilityId: string) =>
    api.delete('/availability/{availabilityId}', { path: { availabilityId } }),
};

const one = (timetableId: string) => ({ path: { timetableId } });

export const timetablesService = {
  list: (query: TimetableQuery, signal?: AbortSignal) => api.get('/timetables', { query, signal }),
  get: (timetableId: string, signal?: AbortSignal) =>
    api.get('/timetables/{timetableId}', { ...one(timetableId), signal }),
  create: (body: TimetableCreate) => api.post('/timetables', { body }),
  save: (timetableId: string, body: TimetableUpdate) =>
    api.put('/timetables/{timetableId}', { ...one(timetableId), body }),
  discard: (timetableId: string) => api.delete('/timetables/{timetableId}', one(timetableId)),
  check: (body: TimetableCheckRequest, signal?: AbortSignal) =>
    api.post('/timetables/check', { body, signal }),
  suggest: (body: SuggestionRequest, signal?: AbortSignal) =>
    api.post('/timetables/suggestions', { body, signal }),
  occupancy: (timetableId: string, signal?: AbortSignal) =>
    api.get('/timetables/{timetableId}/occupancy', { ...one(timetableId), signal }),
  review: (timetableId: string, body: TimetableReview) =>
    api.post('/timetables/{timetableId}/review', { ...one(timetableId), body }),
  publish: (body: TimetablePublication) => api.post('/timetables/publications', { body }),
  withdraw: (timetableId: string, body: TimetableWithdrawal) =>
    api.post('/timetables/{timetableId}/withdrawal', { ...one(timetableId), body }),
};

export const schedulesService = {
  schedule: (query: ScheduleQuery, signal?: AbortSignal) => api.get('/schedule', { query, signal }),
  own: (query: DayRange, signal?: AbortSignal) => api.get('/me/routine', { query, signal }),
};

export const coversService = {
  list: (query: CoverQuery, signal?: AbortSignal) =>
    api.get('/cover-assignments', { query, signal }),
  day: (date: string, signal?: AbortSignal) =>
    api.get('/cover-assignments/day', { query: { date }, signal }),
  options: (lessonId: string, signal?: AbortSignal) =>
    api.get('/cover-assignments/options', { query: { lessonId }, signal }),
  assign: (body: CoverRequest) => api.post('/cover-assignments', { body }),
  cancel: (coverId: string, body: CoverCancellation) =>
    api.post('/cover-assignments/{coverId}/cancellation', { path: { coverId }, body }),
};

const syllabus = (curriculumId: string) => ({ path: { curriculumId } });

export const curriculumService = {
  list: (yearId: string | undefined, signal?: AbortSignal) =>
    api.get('/curriculums', { query: { yearId }, signal }),
  get: (curriculumId: string, signal?: AbortSignal) =>
    api.get('/curriculums/{curriculumId}', { ...syllabus(curriculumId), signal }),
  create: (body: CurriculumCreate) => api.post('/curriculums', { body }),
  save: (curriculumId: string, body: CurriculumUpdate) =>
    api.put('/curriculums/{curriculumId}', { ...syllabus(curriculumId), body }),
  discard: (curriculumId: string) =>
    api.delete('/curriculums/{curriculumId}', syllabus(curriculumId)),
  approve: (curriculumId: string, body: CurriculumApproval) =>
    api.post('/curriculums/{curriculumId}/approval', { ...syllabus(curriculumId), body }),
  progress: (curriculumId: string, sectionId: string, signal?: AbortSignal) =>
    api.get('/curriculums/{curriculumId}/progress', {
      ...syllabus(curriculumId),
      query: { sectionId },
      signal,
    }),
  saveProgress: (curriculumId: string, body: ProgressInput) =>
    api.post('/curriculums/{curriculumId}/progress', { ...syllabus(curriculumId), body }),
};

export const planningService = {
  options: (signal?: AbortSignal) => api.get('/planning/options', { signal }),
  calendar: (query: DayRange, signal?: AbortSignal) =>
    api.get('/planning/calendar', { query, signal }),
  lessonPlans: (query: PlanQuery, signal?: AbortSignal) =>
    api.get('/lesson-plans', { query, signal }),
  createPlan: (body: LessonPlanInput) => api.post('/lesson-plans', { body }),
  savePlan: (planId: string, body: LessonPlanUpdate) =>
    api.put('/lesson-plans/{planId}', { path: { planId }, body }),
  setPlanStatus: (planId: string, body: PlanStatusChange) =>
    api.post('/lesson-plans/{planId}/status', { path: { planId }, body }),
  homework: (query: HomeworkQuery, signal?: AbortSignal) => api.get('/homework', { query, signal }),
  createHomework: (body: HomeworkInput) => api.post('/homework', { body }),
  saveHomework: (homeworkId: string, body: HomeworkUpdate) =>
    api.put('/homework/{homeworkId}', { path: { homeworkId }, body }),
  setHomeworkStatus: (homeworkId: string, body: PlanStatusChange) =>
    api.post('/homework/{homeworkId}/status', { path: { homeworkId }, body }),
};
