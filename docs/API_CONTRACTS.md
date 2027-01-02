# API contracts

[`contracts/openapi.yaml`](../contracts/openapi.yaml) is the agreement between frontend and backend. TypeScript types are generated from it, and unit tests check mock responses against it.

## Endpoints

All paths are under `/api/v1`.

| Method and path                         | Purpose                                      |
| --------------------------------------- | -------------------------------------------- |
| `GET /institution`                      | Branding and configuration                   |
| `POST /auth/login`, `POST /auth/logout` | Start and end a session                      |
| `GET /session`                          | The person, their membership and grants      |
| `POST /auth/recovery-requests`          | Send a one-time code                         |
| `POST /auth/password-resets`            | Set a new password with the code             |
| `GET /dashboard/summary`                | Student, staff and request totals            |
| `GET /dashboard/school-day`             | Periods, current time, uncovered classes     |
| `GET /dashboard/attendance`             | Twelve days and today by class, by shift     |
| `POST /cover-assignments`               | Send a teacher to a class                    |
| `GET /approvals`                        | Requests, by status and page                 |
| `POST /approvals/{approvalId}/decision` | Approve, or decline with a reason            |
| `GET /notices`, `POST /notices`         | Read (`view=received` or `managed`), publish |
| `GET /activity`                         | Recent actions                               |
| `GET /notifications`                    | A person's notifications                     |
| `POST /notifications/read`              | Mark them as read                            |

### Administration

| Path                                                                                                        | Purpose                                    |
| ----------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `/institution/settings`, `/profile`, `/branding`, `/preferences`, `/modules`                                | Read settings, change one part             |
| `/campuses`                                                                                                 | Campuses                                   |
| `/academics/{years, sessions, terms, shifts, classes, groups, sections, subjects, subject-mappings, rooms}` | Academic records                           |
| `/academics/reference`, `/academics/readiness`                                                              | Names for forms, and what is still missing |
| `/calendar/events`                                                                                          | Calendar                                   |
| `/dependencies`                                                                                             | What uses a record                         |
| `/policies`, `PUT /policies/{policyKind}`                                                                   | Policies and their versions                |
| `/members`, `/members/{memberId}`, `/status`, `/credential-resets`                                          | Accounts                                   |
| `/access/roles`, `/access/assignments`, `/access/preview`                                                   | Roles, access, and what a grant would do   |
| `/imports`, `/imports/preview`                                                                              | Check a file, add its good rows, history   |
| `GET /audit`                                                                                                | Activity history                           |

### Admission and students

| Path                                                                               | Purpose                                                       |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `GET /public/admissions`                                                           | What families can apply for. No account needed                |
| `POST /public/admissions/applications`, `/progress`, `/answers`                    | Apply, look up with reference and birthday, answer the school |
| `/admissions/cycles`, `/{cycleId}`, `/status`                                      | Admissions: draft, published, paused, closed                  |
| `GET /admissions/overview`                                                         | Counts of what waits, and seats by class                      |
| `/admissions/applications`, `/{applicationId}`                                     | List, read, correct                                           |
| `…/{applicationId}/review`, `/documents/{documentId}`, `/assessments`, `/decision` | The steps of a review                                         |
| `…/{applicationId}/enrollment`                                                     | `GET` suggests a place, ID and roll. `POST` enrolls           |
| `/enrollment-rules`                                                                | Form of student IDs, and where a roll may be used once        |
| `/students`, `/{studentId}`, `/status`, `/registration`, `/history`                | Directory, profile, status, printable confirmation, history   |
| `…/{studentId}/enrollments`, `/documents`, `/achievements`, `/guardian-links`      | Parts of a profile                                            |
| `/guardian-links`, `/{linkId}/verification`, `/revocation`, `/primary`             | Who may see a student                                         |
| `/promotions`, `/candidates`, `/{promotionId}`, `/confirmation`, `/cancellation`   | Drafts, their checks, and what was done                       |
| `GET /me/student`, `/me/children`, `/me/children/{studentId}`                      | Own records, by who is signed in                              |

### Academic management

| Path                                                                | Purpose                                                               |
| ------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `GET /academics/overview`                                           | What every section has and lacks, counted from the records            |
| `/period-templates`, `/{templateId}`, `/status`                     | Periods and breaks of a shift                                         |
| `/weekly-needs`, `/{mappingId}`                                     | Required and recommended lessons a week                               |
| `/availability`, `/{availabilityId}`                                | Times a teacher, room or section is not available                     |
| `/scheduling-settings`                                              | The school's rules for routines                                       |
| `/timetables`, `/{timetableId}`                                     | Versions of a section's routine. `PUT` saves a draft                  |
| `POST /timetables/check`, `/suggestions`                            | Conflicts of an unsaved week, and lessons that fit. Both save nothing |
| `GET /timetables/{timetableId}/occupancy`                           | When teachers and rooms are taken, without saying by whom             |
| `POST /timetables/{timetableId}/review`, `/withdrawal`              | Approve or return, and take back a version that has not started       |
| `POST /timetables/publications`                                     | Publish one or several sections from a date                           |
| `GET /schedule`                                                     | Lessons on real dates, at most 42 days                                |
| `GET /me/routine`                                                   | A teacher's own days, subjects and workload                           |
| `GET /me/students/{studentId}/routine`, `/homework`                 | Read by the portals of Phase 07                                       |
| `/cover-assignments`, `/day`, `/options`, `/{coverId}/cancellation` | Substitutes                                                           |
| `/curriculums`, `/{curriculumId}`, `/approval`, `/progress`         | Syllabus versions and progress                                        |
| `/lesson-plans`, `/homework`, each with `/{id}` and `/status`       | Plans                                                                 |
| `GET /planning/options`, `/planning/calendar`                       | What a teacher can plan for, and each day at a glance                 |

### Teaching and attendance

| Path                                                             | Purpose                                                         |
| ---------------------------------------------------------------- | --------------------------------------------------------------- |
| `GET /me/teaching-day`, `/me/classes`, `/me/classes/{sectionId}` | A teacher's day, sections, and one section                      |
| `GET /classroom/{lessonId}`, `PUT /classroom/{lessonId}/record`  | One lesson, and what was taught in it                           |
| `GET /attendance/sessions`                                       | Registers of at most 62 days, also those nobody has taken       |
| `/attendance/sessions/{sessionId}`                               | One register with the students of its date. `PUT` keeps a draft |
| `POST …/{sessionId}/submission`                                  | Makes it official                                               |
| `POST …/{sessionId}/corrections`                                 | Asks for a change                                               |
| `GET /attendance/corrections`, `POST /{correctionId}/decision`   | Requests, and approving or refusing one                         |
| `GET /attendance/daily`                                          | Every section on one date                                       |
| `GET /attendance/summary`, `/attendance/students/{studentId}`    | One section or one student over a range of dates                |
| `/homework/{homeworkId}/follow-up`                               | Who has done published work                                     |

### Examinations

| Path, below `/examinations`                                                                      | Purpose                                                   |
| ------------------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| `GET /overview`, `/options`, `/types`                                                            | Work that waits, choices for forms, kinds of examinations |
| `/exams`, `/exams/{examId}`, `…/cancellation`                                                    | Examinations                                              |
| `PUT …/schedule`, `POST …/schedule/check`, `…/schedule/publication`                              | A draft, what speaks against it, and publishing it        |
| `GET /schedule`                                                                                  | Sittings of all examinations                              |
| `/marks`, `/marks/{registerId}`                                                                  | Registers                                                 |
| `PUT …/draft`, `POST …/submission`, `…/verification`, `…/return`, `…/approval`                   | The way of a register                                     |
| `POST …/assignment`, `…/adjustments`, `…/adjustments/{adjustmentId}/decision`                    | Who enters marks, and moderation                          |
| `GET …/exams/{examId}/results`, `POST …/publication`, `…/export`, `…/corrections`                | Results                                                   |
| `/corrections`, `/corrections/{correctionId}/decision`                                           | Corrections of published results                          |
| `…/sessions/{sessionId}/seating`, `…/suggestion`, `…/publication`                                | Seating plans                                             |
| `…/exams/{examId}/duties`, `…/staff`, `…/publication`, `…/replacement`, `…/cancellation`         | Invigilators                                              |
| `…/exams/{examId}/admit-cards`, `…/{studentId}/reissue`                                          | Admit cards                                               |
| `/questions`, `/questions/{questionId}`, `…/status`                                              | Question bank                                             |
| `/question-papers`, `/{paperId}`, `…/submission`, `…/review`, `…/lock`, `…/revision`, `…/access` | Question papers                                           |

Outside of it: `GET /me/examinations` for a teacher, and `GET /me/results` and `/me/children/{studentId}/results` for families.

### Finance

| Path, below `/finance`                                                              | Purpose                                                    |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `GET /overview`, `/options`                                                         | Figures worked out from the records, and choices for forms |
| `/categories`, `/structures`, each with `/{id}` and `…/status`                      | What the school charges for, and how much each class pays  |
| `POST /invoice-batches/preview`, `/invoice-batches`                                 | Bill whole classes, after showing every invoice            |
| `/invoices`, `/invoices/{invoiceId}`, `…/cancellation`                              | Invoices                                                   |
| `GET /students`, `/students/{studentId}`                                            | The account of a student                                   |
| `/payments`, `/payments/{paymentId}`, `…/submission`, `…/check`, `…/cancellation`   | The desk, and simulated providers                          |
| `GET /receipts`, `/receipts/{receiptId}`                                            | Receipts, made only from confirmed payments                |
| `/concessions`, `…/{concessionId}/decision`, `…/reversal`                           | Discounts, scholarships and corrections                    |
| `/refunds`, `…/{refundId}/decision`, `…/payout`                                     | Refunds                                                    |
| `GET /dues`, `/reminders`, `POST /reminders/dispatch`                               | What is owed, and the queue of reminders                   |
| `/accounts`, `/journals`, `/journals/{journalId}/reversal`                          | Chart of accounts and ledger                               |
| `/entries`                                                                          | Income and expenses that are not fees                      |
| `/settlements`, `/exceptions`, `/exceptions/{exceptionId}/resolution`               | Statements of providers, and what does not fit             |
| `GET /reports/daily`, `/reports/statement`, `/reports/concessions`, `POST /exports` | Reports and CSV                                            |

Outside of it, for families: `GET /me/fees` for a student, `GET /me/children/{studentId}/fees` for a guardian, and `/me/children/{studentId}/payments` with `/{paymentId}`, `…/submission`, `…/check` and `…/cancellation` for a payment of a guardian.

Every kind of academic record works the same way: `GET` lists, `POST` creates, `PUT /{recordId}` changes, `DELETE /{recordId}` removes, and `POST /{recordId}/status` archives, restores or moves it on.

### Inventory, purchasing and the shop

| Path                                                                                             | Purpose                                                              |
| ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| `GET /inventory/overview`, `/approvals`, `/report`                                               | What runs low, what waits, and the value of the stock                |
| `/inventory/setup`, `/categories`, `/units`, `/locations`, each with `/{entryId}`                | The short lists                                                      |
| `/inventory/items`, `/{itemId}`                                                                  | The catalogue, with what there is in each store and each lot         |
| `GET /inventory/movements`                                                                       | Every change of the stock. There is no way to change or remove one   |
| `/inventory/issues`, `/transfers`, `/counts`                                                     | Goods handed out, moved between stores, counted                      |
| `/inventory/adjustments`, `/{adjustmentId}`, `…/decision`                                        | Corrections: asked for by one person, decided by another             |
| `GET /inventory/asset-references`                                                                | Equipment that was handed out, for the asset register of Phase 11    |
| `/procurement/requisitions`, `/{requisitionId}`, `…/submission`, `…/decision`, `…/cancellation`  | Purchase requests                                                    |
| `/procurement/quotation-requests`, `…/quotations`, `…/selection`, `…/decision`, `…/cancellation` | Prices of several suppliers, and the choice                          |
| `/procurement/orders`, `…/submission`, `…/decision`, `…/dispatch`, `…/cancellation`              | Purchase orders                                                      |
| `/procurement/deliveries`, `/procurement/returns`, `…/decision`                                  | Goods received, and goods sent back                                  |
| `/procurement/invoices`, `…/decision`, `…/payments`                                              | Supplier invoices: compared, approved, paid                          |
| `/procurement/payable-adjustments`, `…/decision`                                                 | A correction of what is owed                                         |
| `/procurement/suppliers`, `/{supplierId}`, `…/payment-information`                               | Suppliers, their account with the school, and their bank details     |
| `GET /procurement/report`, `/store/report`                                                       | Spending by supplier. Sales, cost and gross profit                   |
| `GET /store/catalog`, `/store/students`                                                          | What the counter needs to sell, and nothing more                     |
| `/store/sales`, `/{saleId}`, `…/payment`, `…/cancellation`, `…/returns`                          | Sales, the simulated answer of a payment service, goods brought back |
| `/store/returns`, `/{returnId}/decision`                                                         | Decisions about refunds of the shop                                  |

### Staff, payroll and the staff portal

| Path                                                                                     | Purpose                                                    |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `GET /hr/overview`                                                                       | Today, exceptions and what waits                           |
| `/hr/employees`, `/{employeeId}`, `…/schedules`                                          | Directory, employment details, schedules by date           |
| `GET /hr/employees/{employeeId}/attendance`                                              | One month of one person, day by day                        |
| `/hr/employees/{employeeId}/salary`                                                      | Salary and its history. In no other answer about a person  |
| `/hr/tasks`, `/{taskId}/status`                                                          | Duties and tasks                                           |
| `GET /hr/attendance/daily`, `/monthly`                                                   | Reports                                                    |
| `/hr/attendance/corrections`, `/{correctionId}/decision`                                 | Corrections, with the day before and after                 |
| `/hr/attendance/events`, `/{eventId}/decision`                                           | Inbox of simulated device events                           |
| `/hr/leave/requests`, `/{leaveId}/decision`, `/hr/leave/types`                           | Leave of staff                                             |
| `/hr/policy`, `/hr/pay-components`                                                       | Rules for attendance and pay, and what a salary is made of |
| `POST /hr/exports`                                                                       | CSV. Each list needs the permission of its own page        |
| `GET /payroll/candidates`, `/payroll/runs`, `/{runId}`                                   | Who can be paid for a month, and payrolls                  |
| `/payroll/runs/{runId}/lines/{employeeId}`, `…/refresh`                                  | Review one person, work everything out again               |
| `/payroll/runs/{runId}/submission`, `…/decision`, `…/publication`                        | The steps                                                  |
| `/payroll/runs/{runId}/cancellation`, `…/reversal`                                       | Drop a draft, take an approval back                        |
| `GET /payroll/runs/{runId}/payslips/{employeeId}`                                        | A payslip, for those who prepare or approve                |
| `/payroll/payables`, `/{runId}`, `…/settlements`, `/payroll/settlements/{id}/reversal`   | What the accounts office pays. Net amounts only            |
| `/me/staff`, `…/attendance`, `…/corrections`, `…/leave`, `…/tasks`, `…/payslips/{runId}` | The person who asks, and nobody else                       |

### Student and guardian portals

| Path                                                                                           | Purpose                                              |
| ---------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `GET /me/school-day`                                                                           | The school's date and time                           |
| `GET /me/calendar`                                                                             | Published events of a range of days                  |
| `GET /me/students/{studentId}/subjects`, `/attendance`, `/examinations`, `/support`, `/report` | One student, for that student and verified guardians |
| `GET /me/students/{studentId}/examinations/{examId}/admit-card`                                | An issued admit card. 404 until it is issued         |
| `GET /me/requests`, `POST /me/children/{studentId}/requests`                                   | A guardian's own requests, and a new one             |
| `POST /me/requests/{requestId}/withdrawal`                                                     | Take one back                                        |
| `GET /guardian-requests`, `POST /guardian-requests/{requestId}/answer`                         | The office reads and answers                         |

The requests of later phases are listed with their own documents: [school assets](PHASE_11_ASSETS.md), [AI workspace](PHASE_12_AI.md), [leadership, approvals and communications](PHASE_13_LEADERSHIP.md#requests), and [platform](PHASE_14_PLATFORM.md#api).

## Rules

- **Modules.** The addresses and rights of a module that is not in `enabledWorkspaces` answer 403 `forbidden`. See [Modules](PERMISSIONS.md#modules).
- **Errors** use one shape, `Problem`, with a stable `code`. The interface translates the code.
- **Names and text for people** come in both languages: `{ "en": "…", "bn": "…" }`. A new notice is submitted in one language, and the mock returns that text for both. Administration forms ask for both.
- **Times** are ISO 8601 with an offset. Days are `YYYY-MM-DD` in the institution's time zone.
- **Lists** use `page` and `pageSize`, and return `pageInfo`. The API filters before it cuts a list into pages, so a screen never leaves out rows by itself. `/members?assignable=true`, for example, lists only people a role can be given to. A `page` or `pageSize` that is no whole number from 1 to 999999 is refused with 422 and the code `number`. More than 100 on a page gives 100.
- **A body that cannot be read**, or that holds a value of the wrong kind, is refused with 422 before anything is looked up, and the fields are named. A body above 4 MiB gets 413.
- **Nothing of an answer is kept** by a browser or a cache in between: `Cache-Control: private, no-store`.
- **The institution** is never a request parameter. The server works it out from the host and session. `X-Expected-Context` only says who the screen was drawn for; a mismatch returns 409 `context_changed`.
- **Recovery** gives the same answer whether or not the ID exists.
- **A decision made twice** returns 409.
- **Fields left out**: `approvals` is missing from the summary for people without `approvals.view`.
- **Mark as read** is all or nothing: one ID that is not the person's own returns 404.

- **Changes carry `version`.** A change made from an old copy returns 409 `stale_record`, and the form offers the latest one.
- **A record in use** cannot be deleted or archived: 409 `in_use`. `/dependencies` says what uses it.
- **Dates** must exist in the calendar, so 31 November is refused. A term stays inside its session, or inside its year if it has no session. A session begins inside its year and may end after it. Changing a year or a session is refused with `cuts_records` if something in it would fall outside. An archived record passes the same checks before it comes back.
- **A refused request saves nothing.**
- **A finished year** is closed: 409 `record_locked`.
- **Access wider than one's own** returns 403 `escalation`. So does a staff role or a delegation for the account of a student or a guardian, with the reason `account_not_eligible`. `/access/preview` applies exactly the same rules as `/access/assignments` and then lists no grants.
- **Fields that are wrong** come back in `fields`, as a code for each field.

## Admission and students: the rules

**States.** Every other step answers 409 `conflict`.

```
Admission    draft → published ⇄ paused,  published | paused → closed
                         closed → published (opened again, with a reason)
Application  submitted → under_review ⇄ needs_information
                         under_review ⇄ assessment_pending
                         under_review → accepted | waitlisted | rejected
                         waitlisted → accepted | rejected
                         accepted | waitlisted | rejected → under_review (reopened, with a reason)
                         accepted → enrolled
Student      active ⇄ inactive,  active ⇄ completed ⇄ alumni
Enrollment   upcoming → active → completed | ended
Guardian     pending → verified | rejected,  verified → revoked
Promotion    draft → confirmed | cancelled
```

- **Applying.** The form sends a `submissionKey`. The same key returns the same receipt and creates nothing. The same child for the same admission and class answers 409. An admission that is not open answers 409, also for a form opened before.
- **Looking up.** Needs the reference and the date of birth. The answer to either being wrong is the same 404. It holds no names of guardians, no notes, no score and no reason.
- **Accepting** is refused while needed documents are unchecked, the assessment is unfinished or no seat is free. `exceptional: true` with a reason goes ahead and is marked in the history. An accepted applicant holds a seat.
- **Enrolling** is one transaction: account, role, student, enrollment, guardian requests, document records, application and history. If any check fails, nothing is saved. It works once.
- **Checks on a place.** The year must not be finished. Class, group, shift, campus and session must belong to the section, and match the application. The section needs a free seat, and the roll must be free under the school's rule. The student ID must be free at the school.
- **One open enrollment** for a student in a year. A correction stays inside the same year and class. A finished enrollment never changes.
- **Promotion** keeps every old enrollment as it was and adds a new one. A draft may hold conflicts, a confirmation may not: all lines or none. The server checks again at that moment. The mock knows no results, so it never says who has passed.
- **Documents** are described by kind, type and size. Files are not sent or kept yet. One application or answer holds at most 12. More answer 422 with `documents: too_many_documents`, and none is dropped.
- **The file name of an import** has at most 120 letters. A longer one answers 422 with `fileName: too_long`, in the preview as well, and is never shortened.
- **Reasons, notes and messages** hold at most 500 letters, counted as they were sent. A longer one answers 422 `validation_failed` with `too_long`, and one that is no text with `malformed`. The field is `reason`, `note` or `message`, or `lines.3.note` for one student of a promotion. Nothing is shortened and nothing of the request is saved. This is said only to someone who may change the record.

## Academic management: the rules

**States.** Every other step answers 409.

```
Routine      draft → reviewed → published,  reviewed → draft (returned, with a reason)
                         published → withdrawn (only before it starts)
Syllabus     draft → approved → superseded (by the next approved version)
Chapter      not_started | in_progress | completed | needs_revision, in any order
Plan         draft → published → archived,  draft → archived → draft
Substitute   assigned → cancelled (with a reason)
```

- **A week and its dates.** A routine describes a week. `/schedule` turns it into dates: it takes the version in force on each date, leaves out weekends, holidays and closures, and adds substitutes. Yesterday therefore still shows yesterday's routine.
- **Which version is in force** follows from `effectiveFrom`. A new version ends the one before it on the day before. Two versions of a section never overlap. Publishing starts today at the earliest, inside the academic year.
- **Several versions can be planned ahead,** each from a later day than the one before. Without a chosen date a draft is checked for the first day it could begin, which is after the last planned version begins.
- **Withdrawing a version** gives its days back to the one before it, until the day before the next published version. The later version keeps its dates and its substitutes. If a teacher, a room or a substitute of the earlier version is taken in just those days, the answer is 409 and nothing changes. The withdrawn version stays readable with its dates.
- **Real times are compared,** not period numbers, because two shifts can overlap. 08:15 to 08:55 and 08:55 to 09:35 do not.
- **Conflicts that stop a publication:** a teacher, section or room used twice, also in another section's published routine; no teacher, an inactive one, or one who is not assigned to the subject; a teacher, room or section that is not available; a room with too few seats or on another campus; a lesson in a break, on a weekly holiday or outside the shift; a subject the section does not take; fewer lessons than required; another version starting on or after the date.
- **Recommendations** never stop anything: more lessons in a day, in a row or in a week than recommended, a time better avoided, no room yet, a subject twice on a day, a collision with a draft.
- **A draft may hold conflicts.** It can be saved and shows them. Reviewing and publishing cannot. The server checks again at both moments, whatever the screen said.
- **Publishing several** is one transaction. They are checked against each other as well. If one is unknown, stale or has a conflict, nothing is published. At most 60 fit in one request. A longer or malformed request answers 422 as a whole and is never shortened.
- **Substitutes after a routine changes,** by a publication or a withdrawal, stay only with exactly the same lesson: the same section, subject and regular teacher, from the same minute to the same minute. If the lesson is longer, shorter, later or gone, the substitution is cancelled with a record and the substitute is told, because they were only checked for the old time. The check says how many before it happens. A lesson that only moves to another room keeps its substitute. What has already been taught is never changed.
- **Suggestions** follow a fixed order and pass every rule that stops a publication. The same week always gives the same answer. They are proposals, not the best possible routine.
- **A substitute** is an exception for one date and changes no routine. The teacher must be active, have no lesson and no other substitution at that time, and be available. This is checked again on saving. A reason is required and kept.
- **Progress** counts lessons: `(all planned lessons of completed chapters + the taught ones of the others, at most as many as planned) ÷ all planned lessons`. What should be done by today is the share of chapters whose target date has passed. Nothing is estimated.
- **Progress is a list of lines.** A change adds a line and never rewrites one. It belongs to a section and a chapter and stays when a new version of the syllabus keeps that chapter.
- **A published homework** can be changed with a reason. The old title, text and due date stay readable.
- **Files** of homework are described by name, type and size only.

**Limits.** A request that goes over one, or has the wrong shape, answers 422 `validation_failed` and names each field, for example `days.0.periods`. It is refused as a whole before anything is read from the records, and nothing is ever shortened, converted or saved in part. Texts are counted as they were sent, spaces included. Permission is checked first, so a stranger learns nothing from the answer.

| What                                         | At most                      |
| -------------------------------------------- | ---------------------------- |
| Names and titles                             | 120 letters in each language |
| Reasons, and the note of a publication       | 500 letters                  |
| Reason of an unavailable time                | 300 letters                  |
| Objectives, materials and notes of a plan    | 1000 letters each            |
| Activities, and the instructions of homework | 2000 letters                 |
| Groups of days in a period plan              | 7                            |
| Periods and breaks in one group              | 30                           |
| Chapters in a syllabus, topics in a chapter  | 60, 40                       |
| Lessons in a week of a routine               | 200                          |
| Routines in one publication                  | 60                           |
| Files of one homework                        | 5, of 5 MB each              |

The codes are `required`, `malformed`, `number`, `too_long`, `twice` for something repeated inside one request, and `too_many_*`. The numbers are in the contract, in `frontend/src/shared/academic-planning/limits.ts` for the forms, and in the mock, and a test compares them. A body that is no JSON object answers with the field `body`.

**Assumptions to confirm with the school.** The required lessons, all limits, and the three rules (a review is required, the reviewer may be the author, no lessons on examination days) are samples, marked as such on the page.

### What the backend has to prove

The interface and the mock are ready for these, but none of them is real yet. Before academic management goes live, the backend needs a test for each line.

| Area            | Accepted when                                                                                                                                                                                                                                       |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Signing in      | Sessions come from the server, end on the server, and carry grants worked out there. A changed cookie or header gives no access                                                                                                                     |
| Permissions     | Every row of [Permissions](PERMISSIONS.md#academic-management) is enforced in the query itself, for lists, counts, options, conflicts and errors                                                                                                    |
| Input           | Every limit above is enforced on the server, with the boundary and one more tested. A refused request leaves records, versions, history and messages as they were                                                                                   |
| Transactions    | Publishing, withdrawing and what follows for substitutes happen completely or not at all. Of two people who publish at the same moment, or send the same teacher to two classes, one gets 409. The database prevents it, not only a check before it |
| Versions        | A change from an old `version` answers 409 `stale_record` and writes nothing                                                                                                                                                                        |
| History         | The record of a change is written in the same transaction and cannot be edited                                                                                                                                                                      |
| Files           | Files of homework are stored privately, checked by content and size, scanned, and read only through a permission check. Today only name, type and size are kept, and the page says so                                                               |
| Handing in work | Not part of the contract. It needs a decision of the school first                                                                                                                                                                                   |
| Messages        | A message about a routine or a substitute is sent after the change is saved, once, and a failed one is tried again. Today a message exists only inside the app                                                                                      |
| Time            | "Today" and "over" follow the clock of the server in the school's time zone                                                                                                                                                                         |

## Audit records

The backend has to write these itself, in the same transaction as the change. The browser never sends one.

- Each record has the actor, action, resource, record name at that time, institution, time, a list of `{ field, before, after }`, and a reason where one was asked for.
- There is no endpoint to change or delete one. The database user of the application should not be able to either.
- Passwords, codes and tokens are never written, only that a reset happened.
- Refused attempts to widen access should be recorded too. The demo does not do this.
- How long records are kept, and who may export them, are decisions for the school.

## Teaching and attendance: the rules

**States.** Every other step answers 409.

```
Register     scheduled → draft → submitted
Correction   requested → approved | rejected
Homework     assigned → pending → recorded → reviewed
```

- **One register for a lesson.** It has the lesson's ID. Which lessons ask for one follows from the published routine and the policy: the first lesson of the day, the first after the break, or every lesson. If the usual lesson is not held, the next one takes its place. A second register for the same check is refused with `duplicate`.
- **Who is on it** follows from the enrollments on that date. A draft reads them again each time; a submitted register keeps the students it had, whatever happens to them later.
- **Submitting** needs a status for everybody. Unmarked students come back in `fields`, and nothing is saved. An old `version` answers 409 `stale_record`.
- **Sending a submission again.** What was first sent with a `submissionKey` is kept in one fixed form and never changes, also not by a correction. The same person sending the same key, version and entries again gets the register as it is now, and nobody is told twice. The order of the entries and spaces around a note do not matter. Anything else with that key, for example a student named twice, one left out or a changed mark, answers 409 with `submitted`, and nothing is saved.
- **A lesson that no longer takes place.** Every request checks the lesson again. When a substitution is cancelled or a new routine replaces the lesson, its draft can still be read by those who reach the section, but writing to it answers 409 with `lesson_gone`, and it does not block the lesson that takes its place. The former substitute gets 404. On a date the school closes, a substitute lesson without a routine answers `paused` like every other. A submitted register stays as it is, with its history.
- **Late** may name the minutes. Fewer than the policy's limit count as on time and are refused, and so are as many as count as absent. Leaving early is kept beside the status and does not change it.
- **A correction** names students, new values and a reason. Approving changes the register, writes the history with old and new values and tells those concerned, all in one step. Refusing needs a reason. One request may be open for a register.
- **Messages to guardians** go to verified links, once for a guardian, child and date, from registers that count for the day. The link to that child, the account and the guardian role are checked again for every message, also for one about a correction, so someone who heard of an absence but is no longer that child's guardian hears nothing more. They appear in the app only.
- **Homework follow-up** can be marked reviewed only when no student is pending. `assigned`, `pending`, `recorded` and `reviewed` are worked out from the marks and the due date.
- **A lesson record** never changes the syllabus. Progress is saved on its own address, and the form only suggests values.

### How attendance is counted

| Basis     | One mark for each      | From                                              |
| --------- | ---------------------- | ------------------------------------------------- |
| `day`     | student and school day | The official register of the day                  |
| `session` | student and check      | The official register and the one after the break |
| `lesson`  | student and lesson     | Submitted registers of one subject                |

Percentage = attended ÷ counted. The answer always holds both numbers, and `null` instead of a percentage when nothing was counted.

- Present counts as attended. Late counts as attended or not, and excused is left out or counted as absent, as the policy in force **on that date** says.
- Never counted: holidays and closures, days before a student joined or after they left, students nobody marked, and registers nobody submitted. Missing registers are named beside the figure.
- Early exits, and lessons missed on a day a student was present, are shown apart.

## Discipline and student support: the rules

**States.** Every other step answers 409.

```
Task       assigned → awaiting review → verified completed | verified incomplete
                    ↘ rescheduled ↗    (or cancelled)
Case       open, level 1 → 2 → 3 → 4, resolved from any level, opened again
Message    waiting → acknowledged | no answer by the date
Meeting    requested → scheduled → confirmed → completed | not attended   (or cancelled, or another time)
Clearance  clear | review required → decision pending → clear | restricted | cleared by override
```

- **Reporting** checks the class of the caller, the student's enrollment on that day, the lesson, the year and the policy. The day has to lie between the first and the last day of the academic year, also while a year past its end is still marked active (`outside_year`). The same person cannot record the same incident twice (`already_reported`). Evidence is a reference to where something is kept. There is no upload and no address of a file.
- **Sending again.** Every change carries a `submissionKey`. The same person sending the same content gets the first answer again. The same key with other content, or from somebody else, answers 409 with `used_for_other_content`.
- **Verification** is possible from the day of the review lesson, by its reviewer or somebody who manages the case. A task nobody looked at stays `awaiting_review` for as long as it takes and is never counted as not completed. A review can be put off as often as the policy says, with a reason.
- **Moving up** needs a reason from the policy: work verified as not completed, a review date that passed, or support that did not help. Only what happened at the present level counts. One step at a time. Leaving a level out needs `discipline.override`, a policy that allows it and a role it names, and is marked in the history and the audit.
- **Guardians** can be written to from the level the policy names. An open meeting and support without a result, from any level, keep a case from being resolved, and so does an open task while the policy asks for verification. This answers 409 and changes nothing. No answer and nobody coming are written down and change nothing for the student.
- **Resolving** closes the case and adds a numbered decision. The warning then runs for the days the policy names. `recorded_in_error` ends it at once. Nothing is removed, also not when a case is opened again.
- **Corrections** need another person. The incident then shows the new words beside the first ones.
- **Clearance** is worked out: at the level the policy names, a student needs a review. A review and a decision hold for exactly the active cases they were made for. After a new or higher case, a cleared student needs a review again. A review that was begun and a restriction do so after any change of these cases, also when they have ended: a restriction is never carried over to new cases and never lifted without a person. Earlier decisions stay in the history. `restricted` needs an approved policy that allows it, which a sample policy never is, and a decision with a reason. Phase 06 should read this state and still leave the last word to a person.
- **Reports** count events within the dates. `open` counts cases still open at the end of them, whatever month they began in. `completionPercent` is `null` when nothing was verified. Sections come by name, never by number.
- **Exports** are `POST`, follow the caller's scope and write an audit record.

## Examinations: the rules

**States.** Every other step answers 409.

```
Register    not started → draft → submitted → verified → approved → published
                            ↖ returned, with a reason, until results are published
Adjustment  proposed → approved | rejected
Correction  requested → approved (a new version) | rejected
Seating, duties   draft → published → changed → published again
Paper       draft → in review → approved → locked     (a revision begins a new draft)
```

- **Grades** come from the grading policy of the school: bands, pass mark, fractions, absence, exemption, parts that have to be passed, optional subjects, the way to a GPA, and who approves. An examination keeps the revision it was set up with. The values here are samples and say so on every page that uses them. None is an official rule of a board or the government. A school whose policy has no such part cannot set up an examination.
- **Calculation** uses fractions of whole numbers and rounds once, at the end. As long as one subject is open, the result is `incomplete` and has no GPA. Each subject names the reasons for its grade.
- **Missing and absent.** A mark nobody entered is `not_entered` and never zero. An absence is `absent` and never a number. What it means, a fail, a zero that is named as one, or an open result, is a choice in the policy.
- **Schedules** are checked for sections and rooms in use twice, also by other examinations, for closed days, the dates of the examination and the year, and subjects without a sitting. These are `blocking` and stop the publication. A room that is too small or missing, or hours outside the shift, is a `warning`, and a person decides. A change after it needs a reason, makes a new version and tells the people concerned.
- **Handing in** needs every student complete. It fixes the list of students and the marks. When the class list of that day changes afterwards, the register has to go back before it can go on.
- **Adjustments** stand beside the teacher's mark and count only once another person approved them.
- **Publishing results** needs every register approved, and somebody who approved none of them. A student whose result is still open is named in a warning and does not hold up the school. It copies marks, rules, names and results into a version that nothing saved later can reach. A correction makes the next version, under the rules of the first.
- **Seating** is suggested by fixed rules, in the order of rolls or with the sections in turn. The same request gives the same plan. Nobody is left out in silence: students without a place are named, and stop the publication.
- **Duties** are checked when they are given and again when they are published: own lessons, cover lessons, other duties, and hours somebody cannot come.
- **Admit cards** are held back only by a restriction that a person decided with a reason, that an approved policy allows, and that still fits the present cases. A warning, `review_required` and `decision_pending` never do that. A card says when it is out of date after a new schedule.
- **Papers** keep the revision of each question from the review on. A locked paper does not change any more. Opening one is a `POST`, so that it is written down and has no address to pass on.
- **Sending again** works as for discipline: the same `submissionKey` and content finds the first record again. It is shown as a normal read would show it now: whoever may no longer see it gets 404, and no second record is made. Every change also names the `version` it was made for.

## Student and guardian portals: the rules

- **Who asks** comes from the session. The student ID in an address is only looked up among the caller's own record and verified children. Anything else is 404, the same answer as for a student who does not exist.
- **Every request is checked again**, also a repeated one. After a link is revoked, sending the same request with the same key is refused.
- **Nothing early.** Drafts of schedules, unpublished results and seats, and cards that were not issued are left out, and nothing says that they exist.
- **Dates for the staff**, such as "question papers due" (`important_date`), are left out of `/me/calendar`, `/me/school-day` and `/me/students/{studentId}/routine`. Staff calendars keep them.
- **Notes about a child**, such as a result, a receipt, a refund or a fee reminder, are addressed to a guardian and a child. `GET /notifications` leaves them out as soon as the link is not in force.
- **One figure.** Percentages come from the same functions the staff pages use.
- **Sending twice** with one `Idempotency-Key` makes one request.
- **The activity history** says that a guardian wrote, never what.

## Finance: the rules

**Money** is a whole number of poisha, in fields that end in `Minor`. 1,500.50 taka is `150050`. No amount is ever a number with a decimal point, in the contract, in the ledger or on the way to the screen.

**An invoice.** `grossMinor` is what the lines add up to. `adjustedMinor` is what approved concessions take off, and `billedMinor = grossMinor − adjustedMinor`. `paidMinor` counts confirmed payments, less what a refund made due again. `dueMinor = billedMinor − paidMinor`. `pendingMinor` is on its way with a provider: it is not paid, and it cannot be paid a second time. The lines of an invoice never change.

| Invoice          | When                                                      |
| ---------------- | --------------------------------------------------------- |
| `unpaid`         | Nothing is paid, and the due date has not passed          |
| `partially_paid` | Something is paid, and the due date has not passed        |
| `overdue`        | Something is due, and the due date has passed             |
| `paid`           | Nothing is due                                            |
| `cancelled`      | Taken back before anything was paid. It stays in the list |

```
Payment     initiated → pending → confirmed | failed       refunded: confirmed, and all of it paid back
Concession  requested → approved | rejected                approved → reversed
Refund      requested → approved → paid | rejected
```

Every other step answers 409. States of invoices are worked out and never saved.

- **Confirmation.** Cash at the desk is confirmed at once. Every other payment is confirmed only by an answer that is checked against the provider's own record: the same payment, the same amount. No request of a browser can say "paid", and coming back to a page changes nothing.
- **A second confirmation** of the same transaction is written down and ignored. **Another amount** confirms nothing and becomes an exception for the office. **No answer** leaves the payment `pending` until it is checked again.
- **Allocation.** A payment fills the chosen invoices by due date, the oldest first, then by number. The page shows the result before anything is sent. More than is due answers 422.
- **One receipt** belongs to one confirmed payment, with a number of its own. It keeps saying what it said; `refundedMinor` is added beside it.
- **Billing.** One student is billed once for a category and period. A batch leaves out who already has the invoice and says how many. Concessions for a category apply to new invoices only.
- **Concessions** never take off more than is still due. Reversing one makes the amount due again.
- **Refunds** belong to a confirmed payment, and together never exceed it, waiting ones included. `due_again` makes the invoice due again. `written_off` lowers what was billed, so the family owes nothing more; it appears as `refund_write_off` among the adjustments. The money leaves with the payout, not with the approval.
- **Four eyes.** Whoever asked for a concession or a refund never decides about it, whatever their role.
- **Ledger.** Fees are income on the day they are billed. Every entry balances, and none is changed or removed. Entries and postings by hand can be reversed once, with a second entry. Everything else is put right where it began, for example with a refund.
- **Settlements** compare a provider's statement with the payments: matched, mismatched, twice, unconfirmed or unknown. Only matched money moves to the bank account. The rest waits as an exception until a person settles it with a note.
- **Sending again** with the same `submissionKey` and content finds the first record, writes no second receipt or entry, and shows it only to somebody who may still see it. The same key with other content answers 409. Changes also name the `version`.
- **A refusal saves nothing.** Every check comes before the first change.

**For families.** `/me/fees` and `/me/children/{studentId}/fees` return the same shape:

| Field                                                  | Meaning                                                              |
| ------------------------------------------------------ | -------------------------------------------------------------------- |
| `studentId`, `student`, `currency`, `asOf`             | The student whose record it is, `BDT`, and the day it was worked out |
| `billedMinor`, `paidMinor`, `dueMinor`, `overdueMinor` | Sums of the invoices below. Cancelled ones do not count              |
| `pendingMinor`                                         | On its way with a provider                                           |
| `invoices`                                             | The same invoices and IDs as in the office, without staff notes      |
| `receipts`                                             | Confirmed payments only, with the IDs and numbers of the office      |
| `payments`                                             | Only online payments the reader started. Empty for students          |
| `canPay`                                               | True for a guardian with a verified link. Students only read         |

## Inventory, purchasing and the shop: the rules

**Stock** is the sum of movements, and movements are never changed. A mistake gets a second movement. Every movement names one item, one store, the lots it touched and the paper behind it. No store and no lot can fall below zero.

| Number      | What it counts                                                              |
| ----------- | --------------------------------------------------------------------------- |
| `onHand`    | Everything that lies in the store                                           |
| `notValued` | Of it, goods that were accepted but whose invoice is not approved           |
| `reserved`  | Of it, goods held for a sale whose payment is not confirmed                 |
| `available` | `onHand − notValued − reserved`. Only this can be sold, handed out or moved |

**Cost is first in, first out, and nothing else.** Each delivery makes its own lot. The oldest lot is used first, by the time it was received, then by its number. Moving goods between stores keeps cost and age.

- A lot holds a whole number of poisha for all its pieces, not a price for one. Taking `n` pieces takes the share of the pieces so far, rounded half up, less what was taken before. The last piece takes whatever is left, so a lot always ends at exactly zero.
- Goods brought back return to the lots they came from, at the cost that was booked for them. Bringing back two and then one restores the same amount as bringing back three.
- A discount is spread over the lines of a sale by their value, and the last line takes the rest. The same rule gives the refund of a part of a line.

**Accepting goods is not knowing their cost.** A delivery puts goods into the store as a lot without a value. They are counted, and they are not for sale. Approving the invoice gives the lot its cost, for the approved quantity.

```
Request      draft → submitted → approved | rejected          draft, submitted, approved → cancelled
Prices       open → selection_submitted → approved | open     open → cancelled
Order        draft → submitted → approved → sent → partially_received → completed      what did not come → cancelled
Invoice      waiting → approved | rejected                    approved: unpaid → partially_paid → paid
Sale         pending → completed | failed | cancelled         cash: completed at once
Correction, return, refund    requested → approved | rejected
```

- **An order never changes the stock.** Only accepted goods do. Rejected and damaged goods are written down and never become stock.
- **A delivery** cannot bring more than is still to come. The number on the delivery note is accepted once for each supplier.
- **An invoice** is compared line by line with the order and with accepted goods that were not invoiced yet. It may be saved with a difference, but it is owed only after a person decided the quantity and the price of every line, with a reason. More than was accepted cannot be approved, so the same goods are never invoiced twice. The number of an invoice is accepted once for each supplier.
- **Paying** is a second step by a second person, in parts if needed, and never above what is due or what the account holds.
- **Sending goods back** takes the lots of that delivery at their own cost. The amount is set off against the invoice of these goods first, then against the oldest open one. It does not reopen the order.
- **A sale in cash** is completed at once. **Every other payment** starts as `pending`: the goods are held, nothing is sold, nothing is in the ledger and there is no receipt. Confirmed, it sells. Refused or cancelled, it lets the goods go. Nobody lets go of forgotten ones: the backend has to end a pending sale after a time the school chooses.
- **The price** comes from the catalogue. The browser sends the price it showed, and another one now answers 422 with `price_changed`.
- **Taking back** starts from the sale, never above what was sold less what came back, waiting requests included. Damaged goods do not go back into stock, and their cost stays an expense. Undoing a whole sale is possible on the same day only. The money goes back the way it came.
- **A sale to a student** names the student. It is no school fee: it appears in no invoice of the family.

**The ledger** is the one of finance. Each step hands over one balanced posting, and the pair of source and ID can exist only once.

| Step                       | Debit                     | Credit                  | Source and ID                         |
| -------------------------- | ------------------------- | ----------------------- | ------------------------------------- |
| Stock at the start         | 1200 Inventory            | 3000 Opening balance    | `stock_opening`                       |
| Goods accepted             | nothing                   | nothing                 |                                       |
| Invoice approved           | 1200 Inventory            | 2000 Owed to suppliers  | `supplier_invoice`, the invoice       |
| Supplier paid              | 2000 Owed to suppliers    | 1000 Cash or 1010 Bank  | `supplier_payment`, the payment       |
| Goods sent back            | 2000 Owed to suppliers    | 1200 Inventory          | `purchase_return`, the return         |
| Less, or more, to pay      | 2000, or 5210 Adjustments | 5210, or 2000           | `supplier_adjustment`, the correction |
| Handed out                 | 5220 Supplies used        | 1200 Inventory          | `stock_issue`, the issue              |
| Stock corrected: less      | 5210 Adjustments          | 1200 Inventory          | `stock_adjustment`, with `:loss`      |
| Stock corrected: more      | 1200 Inventory            | 5210 Adjustments        | `stock_adjustment`, with `:found`     |
| Sold: money                | 1000 Cash or 1010 Bank    | 4200 Sales of the shop  | `store_sale`, with `:revenue`         |
| Sold: goods                | 5200 Cost of goods sold   | 1200 Inventory          | `store_sale`, with `:cost`            |
| Brought back: money        | 4200 Sales of the shop    | 1000 Cash or 1010 Bank  | `store_return`, with `:refund`        |
| Brought back in good order | 1200 Inventory            | 5200 Cost of goods sold | `store_return`, with `:cost`          |

The reports work the figures out from the papers and show the ledger beside them, with `agrees`. The ledger page of finance cannot reverse these entries: that would leave the stock behind.

**What the backend has to prove**

- Every permission, the comparison of persons, and the school of every ID, again and on its own.
- One transaction for each step, with locks on the lots, the order lines and the invoice it touches. Two counters must not sell the last piece twice.
- Unique keys: source and ID in the ledger; supplier with invoice number; supplier with delivery note; person with `submissionKey`.
- An end for pending sales, and an answer of a payment service that is checked with the service itself.
- Bank details of suppliers encrypted, with a record of who read them.

## Staff and payroll: the rules

All figures below are **example rules of the demonstration**, kept in `/hr/policy` with a first day and a reason. They are not labour law.

**A day**

| Status         | When                                                                        |
| -------------- | --------------------------------------------------------------------------- |
| `off`          | No duty: weekend, holiday, or no schedule for that weekday                  |
| `scheduled`    | The duty is not over, and nobody has come yet                               |
| `working`      | An arrival without its departure, and the duty is not over                  |
| `present`      | Every arrival has its departure                                             |
| `late`         | The same, but arrived after the minutes that are allowed (10)               |
| `incomplete`   | The duty is over and an arrival or a departure is missing                   |
| `absent`       | The duty is over and nothing arrived                                        |
| `on_leave`     | Approved leave                                                              |
| `not_recorded` | Before the school began to record attendance. Counts for and against nobody |

Hours are the sum of complete pairs. A device that sends no direction gets one from the order of the day, and the day says so. Early departure is measured but never leads to a deduction.

**An event** is kept whatever becomes of it: `accepted`, `duplicate` (same ID, same content), `conflicting` (same ID, other content), `unknown_employee`, `unknown_device`, `wrong_school`, `invalid_time`, `clock_difference` (more than 10 minutes, waits for a person) or `dismissed`. Only `accepted` ones count, sorted by their own time, so an event that arrives late still finds its place. Accepting a held event never changes its time.

**Corrections and leave**

- A request shows the day before and after. If the day changed meanwhile, the decision answers 409 and it is asked for again.
- **Nobody decides about themselves**, nor about a request they made for somebody else. The person is compared, not the role.
- Leave counts days with duty only. It may not overlap a waiting or approved request, belongs to one calendar year, and cannot exceed what is left, waiting requests included.
- An approved leave turns its duty days into `on_leave` at once. A half-worked day is not split.

**Salary.** Base, allowances and withheld amounts, valid from a month. A new one never changes an old one. Nobody sets their own.

```
gross      = base + allowances + additions
not earned = applied attendance deductions + deductions by hand
withheld   = deductions of the salary, such as a provident fund
net        = gross − not earned − withheld
```

One day is `base ÷ 30`, rounded to the nearest poisha. Attendance only **suggests** a deduction: it shows the days, the base and the divisor, and takes nothing until HR has applied it. Leaving it out needs a reason. An undecided one stops the payroll from being submitted, and so does a net amount below zero.

**A payroll**

```
draft ⇄ submitted → approved → published          draft, returned → cancelled
          └→ returned → submitted                  approved, published → reversed
Settlement, beside it:  unpaid → partly_paid → paid
```

- One person is in one live payroll of a month. Only months that are over can be paid.
- A draft says `outdated` when attendance, leave, a salary or the rules changed. It has to be worked out again before it goes on.
- Whoever prepared, reviewed or submitted it does not approve it. Neither does anybody who got an adjustment in it, or was spared a deduction. Neither those who prepared it nor whoever approved it pay it out, and whoever approved it does not reverse it.
- **Approval keeps a copy** with a revision number. Nothing changes it later. It says that money is owed, never that it was paid.
- A payslip appears for its person with `published`. It shows the reason of every deduction.
- A payout names people and amounts, up to what is left for each and what the account holds. Nobody pays themselves. It can be reversed by somebody else, and a payroll can be reversed once no payout stands.

**In the ledger**, always through `postFromOutside` with the source `payroll`:

| Event              | Source ID                                  | Debit                             | Credit                                                            |
| ------------------ | ------------------------------------------ | --------------------------------- | ----------------------------------------------------------------- |
| Approval           | `payroll:<runId>:accrual`                  | 5300 Salaries: gross − not earned | 2010 Salaries payable: net, 2020 Withheld from salaries: withheld |
| Payout             | `payroll:<settlementId>:payout`            | 2010 Salaries payable             | 1000 Cash or 1010 Bank                                            |
| Reversal of either | `payroll:<runId or settlementId>:reversal` | The opposite of the entry         |                                                                   |

The entry of an approval carries the last day of its month. The same ID with the same content gives back the first entry. The same ID with other content answers 409 and saves nothing. **Who reads it.** `/finance/accounts`, `/finance/journals`, `/finance/reports/statement`, the `ledger` of `/finance/overview` and the files `ledger` and `statement` leave payroll out for somebody without a payroll permission. What remains is balanced, because every payroll entry is. `payrollIncluded` says which of the two an answer is, and a file says it in its last line. Filters and search find nothing of payroll then, and reversing a payroll entry answers 404 like an unknown one. Whether an account holds enough money is always checked against the whole ledger.

**Paying out of an account that is not seen in full.** Somebody without a payroll permission sees too much money in an account that salaries were paid from. A refusal for lack of money would tell them how much too much. So every request of theirs that takes money out of such an account answers 409 with `balance_hidden`, whatever the amount is, and saves nothing: an expense, a journal, turning an entry round, a cash refund, a supplier payment, and a refund of the shop. Accounts without payroll entries, and money that comes in, are not affected. For everybody else the check is the one from before, `not_enough_money`.

Handing the withheld amounts on to a fund is not part of this phase, so 2020 keeps its balance.

## Imports

The browser reads the CSV and sends rows, at most 500. Columns that look like passwords are dropped on reading, and the API refuses any column that is not in the template. `/imports/preview` saves nothing. `/imports` checks every row again before adding the good ones, each on its own.

For students, a repeated row is found by its student ID, or by name and date of birth, so sending a file twice adds nothing the second time. Guardian rows only ask for a link and never give access. Cells are treated as text. In files the app writes, a cell that begins like a formula gets a leading apostrophe, also behind blanks and invisible signs. Reading such a file takes off that one apostrophe, so a file that was exported can be imported again.

## Changing the contract

1. Edit `contracts/openapi.yaml`.
2. In `frontend`, run `corepack pnpm api:types`.
3. Update the service in `frontend/src/api/services` and the handler in `frontend/src/mocks/handlers`.
4. Run `corepack pnpm check`.

## Connecting the real backend

Set `NEXT_PUBLIC_API_MODE=live`, `NEXT_PUBLIC_DEMO_TOOLS=false` and `API_ORIGIN`. Serve the API from the same site as the frontend, or set `NEXT_PUBLIC_API_BASE_URL` and allow credentials. A build that has both `live` and demo tools stops with an error. What the backend has to do about cross-site requests, CORS, passwords, limits and sessions is in [the hardening notes](PHASE_15_HARDENING.md#what-the-backend-has-to-do).

## Mock API

MSW handlers answer on the Next.js server, through `frontend/src/app/api/v1/[...path]/route.mock.ts`. Nothing of the mock reaches the browser except the demo account list. Records are saved per browser and per institution; see [Architecture](ARCHITECTURE.md#demo-data). `POST /api/demo/reset` is a demo tool and not part of this contract. The clock is fixed at Tuesday 17 November 2026, 10:42 in Dhaka, so screens and tests always match. Demo → Network makes it slow, failing or empty.
