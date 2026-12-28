/**
 * The most that fits in each field of academic planning, and in the reasons and notes of
 * admissions and students. The forms, the mock API and the contract keep the same numbers,
 * and a test compares them. Nothing is ever cut to size.
 */
export const limits = {
  name: 120,
  /** Reasons and notes that stay in the history. */
  reason: 500,
  /** Why a teacher, a room or a section is not available. */
  absence: 300,
  objectives: 1000,
  activities: 2000,
  materials: 1000,
  planNotes: 1000,
  instructions: 2000,
  dayGroups: 7,
  periods: 30,
  chapters: 60,
  topics: 40,
  lessons: 200,
  routines: 60,
  files: 5,
  fileBytes: 5 * 1024 * 1024,
  /** What was taught, and the teacher's own notes about a lesson. */
  taught: 1000,
  lessonNotes: 1000,
  /** A word about one student in a register or beside a piece of homework. */
  studentNote: 200,
  /** Students in one register. */
  register: 300,
  /** What happened, as a teacher reports it. */
  incident: 1000,
  correctiveTask: 500,
  /** Where the school keeps a piece of evidence. Never a file or an address. */
  evidenceReference: 60,
  /** A question or its answer, one choice of it, and the notes for whoever marks it. */
  question: 2000,
  option: 300,
  guideline: 1000,
  /** What a guardian writes to the school. */
  request: 1000,
} as const;
