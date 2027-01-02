import type { AiDraftQuery, AiInsightQuery, AiJobQuery, AiPeriodQuery } from './services/ai';
import type {
  AssignmentQuery,
  AuditQuery,
  ImportSubject,
  MemberQuery,
} from './services/administration';
import type { ApplicationQuery } from './services/admissions';
import type { ApprovalQuery } from './services/approvals';
import type { NoticeQuery } from './services/notices';
import type {
  CoverQuery,
  DayRange,
  HomeworkQuery,
  OverviewQuery,
  PlanQuery,
  ScheduleQuery,
  TimetableQuery,
} from './services/planning';
import type {
  CaseQuery,
  ClearanceQuery,
  CourseQuery,
  DisciplineReportQuery,
  MeetingQuery,
  TaskQuery,
} from './services/discipline';
import type {
  AdmitCardQuery,
  ExamQuery,
  ExamScheduleQuery,
  PaperQuery,
  QuestionQuery,
  RegisterListQuery,
  ResultCorrectionQuery,
  ResultQuery,
} from './services/examinations';
import type {
  ConcessionQuery,
  DuesQuery,
  EntryQuery,
  ExceptionQuery,
  FeeAccountQuery,
  FinanceScope,
  InvoiceQuery,
  JournalQuery,
  PaymentQuery,
  PeriodQuery,
  RefundQuery,
  ReminderQuery,
  SettlementQuery,
  StatementQuery,
  StructureQuery,
} from './services/finance';
import type { GuardianRequestQuery, OwnAttendanceQuery, OwnReportQuery } from './services/portal';
import type { RecordKey, RecordQuery } from './services/records';
import type {
  DeviceEventQuery,
  EmployeeQuery,
  PayableQuery,
  PayrollRunQuery,
  StaffDailyQuery,
  StaffMonthlyQuery,
  StaffRequestQuery,
  StaffTaskQuery,
} from './services/staff';
import type { GuardianQuery, PromotionQuery, StudentQuery } from './services/students';
import type { AttendanceQuery, CorrectionQuery, RegisterQuery } from './services/teaching';
import type { ShiftFilter } from './types';

/**
 * Every key starts with the institution and the person, so one person's cached
 * records can never be shown to another, or at another school.
 */
export const queryKeys = (context: string) => {
  const dashboard = [context, 'dashboard'] as const;
  const approvals = [context, 'approvals'] as const;
  const notices = [context, 'notices'] as const;
  // The school's own records point at each other, so one change can touch several lists.
  const admin = [context, 'admin'] as const;
  return {
    dashboard: {
      all: dashboard,
      summary: [...dashboard, 'summary'] as const,
      schoolDay: [...dashboard, 'school-day'] as const,
      attendance: (shift: ShiftFilter) => [...dashboard, 'attendance', shift] as const,
      activity: [...dashboard, 'activity'] as const,
    },
    approvals: {
      all: approvals,
      list: (query: ApprovalQuery) => [...approvals, query] as const,
    },
    notices: {
      all: notices,
      list: (query: NoticeQuery) => [...notices, query] as const,
      preferences: [...notices, 'preferences'] as const,
    },
    admin: {
      all: admin,
      records: (key: RecordKey, query: RecordQuery) => [...admin, 'records', key, query] as const,
      dependencies: (resource: string, id: string) =>
        [...admin, 'dependencies', resource, id] as const,
      reference: [...admin, 'reference'] as const,
      readiness: [...admin, 'readiness'] as const,
      settings: [...admin, 'settings'] as const,
      policies: [...admin, 'policies'] as const,
      members: (query: MemberQuery) => [...admin, 'members', query] as const,
      member: (id: string) => [...admin, 'member', id] as const,
      linkable: [...admin, 'linkable'] as const,
      roles: [...admin, 'roles'] as const,
      assignments: (query: AssignmentQuery) => [...admin, 'assignments', query] as const,
      imports: (about: ImportSubject, page: number) => [...admin, 'imports', about, page] as const,
      audit: (query: AuditQuery) => [...admin, 'audit', query] as const,
      admissionOverview: (yearId: string | undefined) =>
        [...admin, 'admission-overview', yearId ?? null] as const,
      cycles: [...admin, 'cycles'] as const,
      applications: (query: ApplicationQuery) => [...admin, 'applications', query] as const,
      application: (id: string) => [...admin, 'application', id] as const,
      enrollmentOptions: (id: string) => [...admin, 'enrollment-options', id] as const,
      enrollmentRules: [...admin, 'enrollment-rules'] as const,
      students: (query: StudentQuery) => [...admin, 'students', query] as const,
      student: (id: string) => [...admin, 'student', id] as const,
      studentHistory: (id: string, page: number) =>
        [...admin, 'student', id, 'history', page] as const,
      registration: (id: string) => [...admin, 'student', id, 'registration'] as const,
      guardianLinks: (query: GuardianQuery) => [...admin, 'guardian-links', query] as const,
      guardianRequests: (query: GuardianRequestQuery) =>
        [...admin, 'guardian-requests', query] as const,
      promotions: (query: PromotionQuery) => [...admin, 'promotions', query] as const,
      promotion: (id: string) => [...admin, 'promotion', id] as const,
      candidates: (sectionId: string, toYearId: string) =>
        [...admin, 'candidates', sectionId, toYearId] as const,
      /** Routines, syllabuses and plans. They follow from the records above, so they share a root. */
      planning: {
        overview: (query: OverviewQuery) => [...admin, 'planning', 'overview', query] as const,
        templates: (yearId: string | undefined) =>
          [...admin, 'planning', 'templates', yearId ?? null] as const,
        settings: [...admin, 'planning', 'settings'] as const,
        needs: (yearId: string | undefined) =>
          [...admin, 'planning', 'needs', yearId ?? null] as const,
        availability: [...admin, 'planning', 'availability'] as const,
        timetables: (query: TimetableQuery) => [...admin, 'planning', 'timetables', query] as const,
        timetable: (id: string) => [...admin, 'planning', 'timetable', id] as const,
        check: (id: string, entries: string) =>
          [...admin, 'planning', 'timetable', id, 'check', entries] as const,
        suggestions: (id: string, entries: string, slot: string) =>
          [...admin, 'planning', 'timetable', id, 'suggestions', entries, slot] as const,
        occupancy: (id: string) => [...admin, 'planning', 'timetable', id, 'occupancy'] as const,
        schedule: (query: ScheduleQuery) => [...admin, 'planning', 'schedule', query] as const,
        ownRoutine: (query: DayRange) => [...admin, 'planning', 'own-routine', query] as const,
        covers: (query: CoverQuery) => [...admin, 'planning', 'covers', query] as const,
        coverDay: (date: string) => [...admin, 'planning', 'cover-day', date] as const,
        coverOptions: (lessonId: string) =>
          [...admin, 'planning', 'cover-options', lessonId] as const,
        syllabuses: (yearId: string | undefined) =>
          [...admin, 'planning', 'syllabuses', yearId ?? null] as const,
        syllabus: (id: string) => [...admin, 'planning', 'syllabus', id] as const,
        progress: (id: string, sectionId: string) =>
          [...admin, 'planning', 'syllabus', id, 'progress', sectionId] as const,
        options: [...admin, 'planning', 'options'] as const,
        calendar: (query: DayRange) => [...admin, 'planning', 'calendar', query] as const,
        lessonPlans: (query: PlanQuery) => [...admin, 'planning', 'lesson-plans', query] as const,
        homework: (query: HomeworkQuery) => [...admin, 'planning', 'homework', query] as const,
      },
      /** Attendance and what teachers do in class. They rest on the routine and the students. */
      teaching: {
        day: [...admin, 'teaching', 'day'] as const,
        classes: [...admin, 'teaching', 'classes'] as const,
        class: (sectionId: string) => [...admin, 'teaching', 'classes', sectionId] as const,
        classroom: (lessonId: string) => [...admin, 'teaching', 'classroom', lessonId] as const,
        followUp: (homeworkId: string) => [...admin, 'teaching', 'follow-up', homeworkId] as const,
        registers: (query: RegisterQuery) => [...admin, 'teaching', 'registers', query] as const,
        register: (sessionId: string) => [...admin, 'teaching', 'register', sessionId] as const,
        corrections: (query: CorrectionQuery) =>
          [...admin, 'teaching', 'corrections', query] as const,
        daily: (date: string) => [...admin, 'teaching', 'daily', date] as const,
        summary: (query: AttendanceQuery) => [...admin, 'teaching', 'summary', query] as const,
        student: (studentId: string, query: AttendanceQuery) =>
          [...admin, 'teaching', 'student', studentId, query] as const,
      },
      /** Cases rest on students, routines and policies, so a change of those reads them again. */
      discipline: {
        overview: [...admin, 'discipline', 'overview'] as const,
        courses: [...admin, 'discipline', 'courses'] as const,
        course: (sectionId: string, query: CourseQuery) =>
          [...admin, 'discipline', 'courses', sectionId, query] as const,
        cases: (query: CaseQuery) => [...admin, 'discipline', 'cases', query] as const,
        case: (id: string) => [...admin, 'discipline', 'case', id] as const,
        tasks: (query: TaskQuery) => [...admin, 'discipline', 'tasks', query] as const,
        meetings: (query: MeetingQuery) => [...admin, 'discipline', 'meetings', query] as const,
        report: (query: DisciplineReportQuery) =>
          [...admin, 'discipline', 'report', query] as const,
        clearance: (query: ClearanceQuery) => [...admin, 'discipline', 'clearance', query] as const,
        student: (id: string) => [...admin, 'discipline', 'student', id] as const,
      },
      /** Examinations rest on students, routines, policies and clearance, so they sit here too. */
      examinations: {
        overview: [...admin, 'examinations', 'overview'] as const,
        options: [...admin, 'examinations', 'options'] as const,
        types: [...admin, 'examinations', 'types'] as const,
        exams: (query: ExamQuery) => [...admin, 'examinations', 'exams', query] as const,
        exam: (id: string) => [...admin, 'examinations', 'exam', id] as const,
        schedule: (query: ExamScheduleQuery) =>
          [...admin, 'examinations', 'schedule', query] as const,
        registers: (query: RegisterListQuery) =>
          [...admin, 'examinations', 'registers', query] as const,
        register: (id: string) => [...admin, 'examinations', 'register', id] as const,
        results: (id: string, query: ResultQuery) =>
          [...admin, 'examinations', 'results', id, query] as const,
        corrections: (query: ResultCorrectionQuery) =>
          [...admin, 'examinations', 'corrections', query] as const,
        seating: (examId: string, sessionId: string) =>
          [...admin, 'examinations', 'seating', examId, sessionId] as const,
        duties: (id: string) => [...admin, 'examinations', 'duties', id] as const,
        dutyStaff: (id: string, sessionId: string) =>
          [...admin, 'examinations', 'duties', id, 'staff', sessionId] as const,
        admitCards: (id: string, query: AdmitCardQuery) =>
          [...admin, 'examinations', 'admit-cards', id, query] as const,
        questions: (query: QuestionQuery) =>
          [...admin, 'examinations', 'questions', query] as const,
        papers: (query: PaperQuery) => [...admin, 'examinations', 'papers', query] as const,
        paper: (id: string) => [...admin, 'examinations', 'paper', id] as const,
        own: [...admin, 'examinations', 'own'] as const,
      },
      /** Drafts become questions, papers and lesson plans, so they are read again with those. */
      ai: {
        overview: [...admin, 'ai', 'overview'] as const,
        options: [...admin, 'ai', 'options'] as const,
        usage: [...admin, 'ai', 'usage'] as const,
        settings: [...admin, 'ai', 'settings'] as const,
        jobs: (query: AiJobQuery) => [...admin, 'ai', 'jobs', query] as const,
        job: (id: string) => [...admin, 'ai', 'job', id] as const,
        drafts: (query: AiDraftQuery) => [...admin, 'ai', 'drafts', query] as const,
        draft: (id: string) => [...admin, 'ai', 'draft', id] as const,
        insights: (query: AiInsightQuery) => [...admin, 'ai', 'insights', query] as const,
        support: (query: AiPeriodQuery) => [...admin, 'ai', 'support', query] as const,
        conversations: (page: number) => [...admin, 'ai', 'conversations', page] as const,
        conversation: (id: string) => [...admin, 'ai', 'conversation', id] as const,
      },
      /** One payment touches invoices, the ledger and every report, so all of them sit together. */
      finance: {
        overview: (query: FinanceScope) => [...admin, 'finance', 'overview', query] as const,
        options: [...admin, 'finance', 'options'] as const,
        categories: [...admin, 'finance', 'categories'] as const,
        structures: (query: StructureQuery) => [...admin, 'finance', 'structures', query] as const,
        invoices: (query: InvoiceQuery) => [...admin, 'finance', 'invoices', query] as const,
        invoice: (id: string) => [...admin, 'finance', 'invoice', id] as const,
        students: (query: FeeAccountQuery) => [...admin, 'finance', 'students', query] as const,
        student: (id: string) => [...admin, 'finance', 'student', id] as const,
        payments: (query: PaymentQuery) => [...admin, 'finance', 'payments', query] as const,
        payment: (id: string) => [...admin, 'finance', 'payment', id] as const,
        receipt: (id: string) => [...admin, 'finance', 'receipt', id] as const,
        concessions: (query: ConcessionQuery) =>
          [...admin, 'finance', 'concessions', query] as const,
        refunds: (query: RefundQuery) => [...admin, 'finance', 'refunds', query] as const,
        dues: (query: DuesQuery) => [...admin, 'finance', 'dues', query] as const,
        reminders: (query: ReminderQuery) => [...admin, 'finance', 'reminders', query] as const,
        accounts: [...admin, 'finance', 'accounts'] as const,
        entries: (query: EntryQuery) => [...admin, 'finance', 'entries', query] as const,
        journals: (query: JournalQuery) => [...admin, 'finance', 'journals', query] as const,
        settlements: (query: SettlementQuery) =>
          [...admin, 'finance', 'settlements', query] as const,
        exceptions: (query: ExceptionQuery) => [...admin, 'finance', 'exceptions', query] as const,
        daily: (on?: string) => [...admin, 'finance', 'daily', on] as const,
        statement: (query: StatementQuery) => [...admin, 'finance', 'statement', query] as const,
        concessionReport: (query: PeriodQuery) =>
          [...admin, 'finance', 'concession-report', query] as const,
      },
      staff: {
        overview: [...admin, 'staff', 'overview'] as const,
        employees: (query: EmployeeQuery) => [...admin, 'staff', 'employees', query] as const,
        employee: (id: string) => [...admin, 'staff', 'employee', id] as const,
        month: (id: string, month: string) => [...admin, 'staff', 'month', id, month] as const,
        salary: (id: string) => [...admin, 'staff', 'salary', id] as const,
        tasks: (query: StaffTaskQuery) => [...admin, 'staff', 'tasks', query] as const,
        daily: (query: StaffDailyQuery) => [...admin, 'staff', 'daily', query] as const,
        monthly: (query: StaffMonthlyQuery) => [...admin, 'staff', 'monthly', query] as const,
        corrections: (query: StaffRequestQuery) =>
          [...admin, 'staff', 'corrections', query] as const,
        events: (query: DeviceEventQuery) => [...admin, 'staff', 'events', query] as const,
        leaves: (query: StaffRequestQuery) => [...admin, 'staff', 'leaves', query] as const,
        leaveTypes: [...admin, 'staff', 'leave-types'] as const,
        policy: [...admin, 'staff', 'policy'] as const,
        components: [...admin, 'staff', 'components'] as const,
        runs: (query: PayrollRunQuery) => [...admin, 'staff', 'runs', query] as const,
        run: (id: string) => [...admin, 'staff', 'run', id] as const,
        candidates: (month: string | undefined) =>
          [...admin, 'staff', 'candidates', month] as const,
        payslip: (runId: string, employeeId: string) =>
          [...admin, 'staff', 'payslip', runId, employeeId] as const,
        payables: (query: PayableQuery) => [...admin, 'staff', 'payables', query] as const,
        payable: (id: string) => [...admin, 'staff', 'payable', id] as const,
      },
      /** Goods, purchases and the shop. One change usually touches several of them. */
      inventory: {
        list: (name: string, query: object) => [...admin, 'inventory', name, query] as const,
        one: (name: string, id: string) => [...admin, 'inventory', name, 'one', id] as const,
      },
      /** What Zerosoft26 keeps about institutions. Nothing of a school stands under it. */
      platform: {
        list: (name: string, query: object) => [...admin, 'platform', name, query] as const,
        one: (name: string, id: string) => [...admin, 'platform', name, 'one', id] as const,
      },
      /** The register of assets and the work on them. */
      assets: {
        list: (name: string, query: object) => [...admin, 'assets', name, query] as const,
        one: (name: string, id: string) => [...admin, 'assets', name, 'one', id] as const,
      },
      /** Figures, decisions and notices of the heads. They follow every change elsewhere. */
      leadership: {
        list: (name: string, query: object) => [...admin, 'leadership', name, query] as const,
        one: (name: string, id: string) => [...admin, 'leadership', name, 'one', id] as const,
      },
    },
    /** What a student or a guardian reads. Never shares a key with what staff read. */
    own: {
      student: [context, 'own', 'student'] as const,
      children: [context, 'own', 'children'] as const,
      child: (id: string) => [context, 'own', 'child', id] as const,
      messages: [context, 'own', 'messages'] as const,
      results: [context, 'own', 'results'] as const,
      childResults: (id: string) => [context, 'own', 'child', id, 'results'] as const,
      childAiReports: (id: string) => [context, 'own', 'child', id, 'ai-reports'] as const,
      fees: [context, 'own', 'fees'] as const,
      childFees: (id: string) => [context, 'own', 'child', id, 'fees'] as const,
      childPayment: (id: string, paymentId: string) =>
        [context, 'own', 'child', id, 'fees', paymentId] as const,
      schoolDay: [context, 'own', 'school-day'] as const,
      calendar: (range: DayRange) => [context, 'own', 'calendar', range] as const,
      requests: [context, 'own', 'requests'] as const,
      /** What somebody who works here reads about themselves. */
      staff: {
        all: [context, 'own', 'staff'] as const,
        home: [context, 'own', 'staff', 'home'] as const,
        month: (month: string) => [context, 'own', 'staff', 'month', month] as const,
        corrections: [context, 'own', 'staff', 'corrections'] as const,
        leave: [context, 'own', 'staff', 'leave'] as const,
        tasks: [context, 'own', 'staff', 'tasks'] as const,
        payslips: [context, 'own', 'staff', 'payslips'] as const,
        payslip: (runId: string) => [context, 'own', 'staff', 'payslips', runId] as const,
      },
      /** Everything about one student stands under their own id, so children never share a record. */
      portal: (id: string) => {
        const about = [context, 'own', 'portal', id] as const;
        return {
          all: about,
          routine: (range: DayRange) => [...about, 'routine', range] as const,
          homework: [...about, 'homework'] as const,
          subjects: [...about, 'subjects'] as const,
          attendance: (query: OwnAttendanceQuery) => [...about, 'attendance', query] as const,
          exams: [...about, 'exams'] as const,
          admitCard: (examId: string) => [...about, 'exams', examId, 'admit-card'] as const,
          support: [...about, 'support'] as const,
          report: (query: OwnReportQuery) => [...about, 'report', query] as const,
        };
      },
    },
    notifications: [context, 'notifications'] as const,
  };
};

/** For pages without an account. They hold nothing about a person. */
export const publicKeys = (institutionId: string) => ({
  admissions: ['public', institutionId, 'admissions'] as const,
});

export type QueryKeys = ReturnType<typeof queryKeys>;
