# Route map

Every address starts with a language: `/en` or `/bn`.

## Open to everyone

| Path               | Page                                       |
| ------------------ | ------------------------------------------ |
| `/`                | Sends people to their workspace or sign-in |
| `/login`           | Sign in                                    |
| `/forgot-password` | Request a code, then set a new password    |
| `/session-expired` | Shown when a session ends during use       |
| `/unauthorized`    | Shown when a role may not open a page      |

### Admission, for families

No account is needed. These pages know nothing about other applications.

| Path                  | Page                                                                 |
| --------------------- | -------------------------------------------------------------------- |
| `/admission`          | What is open, until when, and what to keep ready                     |
| `/admission/apply`    | The form. `?for=` names the admission and `?step=` the step          |
| `/admission/progress` | Status of one application, after its reference and the date of birth |

The answers of a form are never part of an address and are not kept in the browser.

## Workspaces

| Path                               | Role                              | Opens in | Now                                                          |
| ---------------------------------- | --------------------------------- | -------- | ------------------------------------------------------------ |
| `/admin`                           | School or delegated administrator | Phase 01 | Dashboard                                                    |
| `/admin/approvals`                 | School administrator              | Phase 01 | Working page                                                 |
| `/admin/*`                         | Depends on the page, see below    | Phase 01 | Working pages                                                |
| `/admin/notices`                   | School administrator              | Phase 01 | Working page                                                 |
| `/leadership`                      | Principal, assistant head         | Phase 13 | Working pages, see [Phase 13](PHASE_13_LEADERSHIP.md#routes) |
| `/leadership/discipline/*`         | Principal, assistant head         | Phase 05 | Working pages                                                |
| `/teacher`                         | Class or subject teacher          | Phase 04 | A teacher's day                                              |
| `/teacher/*`                       | Class or subject teacher          | Phase 04 | Working pages                                                |
| `/examinations`, `/examinations/*` | Examination controller            | Phase 06 | Working pages                                                |
| `/leadership/examinations/*`       | Principal, assistant head         | Phase 06 | Working pages                                                |
| `/student`, `/student/*`           | Student                           | Phase 07 | Working pages                                                |
| `/guardian`, `/guardian/*`         | Guardian                          | Phase 07 | Working pages                                                |
| `/guardian/messages`               | Guardian                          | Phase 05 | Messages and meetings                                        |
| `/finance`, `/finance/*`           | Accounts officer                  | Phase 08 | Working pages                                                |
| `/student/fees/*`                  | Student                           | Phase 08 | Own fees and receipts                                        |
| `/guardian/children/<id>/fees/*`   | Guardian                          | Phase 08 | Fees and payment                                             |
| `/inventory`, `/inventory/*`       | Inventory officer, buyer, cashier | Phase 09 | Working pages                                                |
| `/finance/payables/*`              | Accounts officer                  | Phase 09 | Working pages                                                |
| `/admin/purchasing/*`              | School administrator              | Phase 09 | Working pages                                                |
| `/leadership/purchasing/*`         | Principal                         | Phase 09 | Working pages                                                |
| `/hr`, `/hr/*`                     | HR officer                        | Phase 10 | Working pages                                                |
| `/<workspace>/my-work/*`           | Everybody who works here          | Phase 10 | Own work and payslips                                        |
| `/campus`                          | Campus services, general staff    | Phase 11 | The pages this person may open, and notices                  |
| `/<workspace>/assets/*`            | Campus services, administration   | Phase 11 | Working pages, see [Phase 11](PHASE_11_ASSETS.md)            |
| `/<workspace>/ai/*`                | Staff with a right to a tool      | Phase 12 | Working pages, see [Phase 12](PHASE_12_AI.md)                |
| `/platform`, `/platform/*`         | Zerosoft26 operators              | Phase 14 | Working pages, see [Phase 14](PHASE_14_PLATFORM.md#routes)   |
| `/<workspace>/notices`             | Every school workspace            |          | Notices, read only                                           |

No page is an introduction any more. `/campus` and the pages that several workspaces share, such as notices, own work and assets, are served by the dynamic route `[workspace]`.

A module that the school does not have, or has switched off, closes its pages too, also those inside other workspaces: fees and results of a student, `/finance/payables`, own payslips. They lead to `/unauthorized`. See [Modules](PERMISSIONS.md#modules).

Someone who opens a workspace that is not theirs, or a page without its permission, goes to `/unauthorized`. `/platform` has no notices or other school pages. A person with several roles can switch between their workspaces.

## School administration

Each page needs the permission for the whole school, unless it says _any part_. That page then shows only the part the person was given.

| Path                 | Page                                        | Permission                 |
| -------------------- | ------------------------------------------- | -------------------------- |
| `/admin/institution` | Profile                                     | `settings.view`            |
| `/admin/branding`    | Colours and logo preview                    | `settings.view`            |
| `/admin/preferences` | Language, academic preferences, work areas  | `settings.view`            |
| `/admin/campuses`    | Campuses                                    | `settings.view`            |
| `/admin/setup`       | What is still missing before a year can run | `academics.view`           |
| `/admin/years`       | Years, sessions and terms                   | `academics.view`           |
| `/admin/shifts`      | Shifts and attendance times                 | `academics.view`           |
| `/admin/classes`     | Sections, classes and groups                | `academics.view`, any part |
| `/admin/subjects`    | Subjects, and which class takes which       | `academics.view`, any part |
| `/admin/rooms`       | Rooms                                       | `academics.view`           |
| `/admin/calendar`    | Calendar                                    | `calendar.view`            |
| `/admin/policies`    | Policies                                    | `policies.view`            |
| `/admin/people`      | Accounts                                    | `members.view`             |
| `/admin/people/<id>` | One account: access held and ended          | `members.view`             |
| `/admin/roles`       | Roles, and a comparison of permissions      | `members.view`             |
| `/admin/access`      | Access given, and delegation                | `members.view`             |
| `/admin/imports`     | Imports                                     | `imports.manage`           |
| `/admin/activity`    | Activity history                            | `audit.view`               |

### Admission and students

These answer for one part of the school as well, unless it says _whole school_.

| Path                                         | Page                                    | Permission                               |
| -------------------------------------------- | --------------------------------------- | ---------------------------------------- |
| `/admin/admission`                           | What is waiting, and seats by class     | `admissions.view`                        |
| `/admin/admission/applications`              | Applications                            | `admissions.view`                        |
| `/admin/admission/applications/<id>`         | Review and decision                     | `admissions.view`, and one for each step |
| `/admin/admission/applications/<id>/enroll`  | Enrollment                              | `enrollments.manage`                     |
| `/admin/admission/settings`, `/new`, `/<id>` | Admissions, and rules for IDs and rolls | `admissions.configure`, whole school     |
| `/admin/students`                            | Student directory                       | `students.view`                          |
| `/admin/students/<id>`                       | Profile                                 | `students.view`, and one for some tabs   |
| `/admin/students/<id>/registration`          | Registration confirmation, for printing | `students.view`                          |
| `/admin/guardians`                           | Guardian links, those waiting first     | `guardians.view`                         |
| `/admin/promotions`, `/new`, `/<id>`         | Promotions, a new draft, one promotion  | `promotions.manage` and `students.view`  |
| `/admin/student-imports`                     | Student import                          | `students.import`, whole school          |

An address of a record outside the caller's part of the school answers as if the record did not exist.

Search, filters, order and page of these lists are in the address, so going back, reloading and sharing keep them. Tabs and the year are kept in the address, for example `/admin/subjects?tab=mappings`. `/admin/people?role=` filters by role and `/admin/activity?record=` shows one record.

## Academic management

All of these answer for one part of the school as well, unless it says _whole school_.

| Path                         | Page                                                    | Permission                                  |
| ---------------------------- | ------------------------------------------------------- | ------------------------------------------- |
| `/admin/academics`           | Overview: what is ready, what is missing, the next step | `timetables.view`                           |
| `/admin/timetables`          | Routine builder: drafts and versions                    | `timetables.manage` or `timetables.publish` |
| `/admin/timetables/<id>`     | One version: editor, check, review, publication         | the same                                    |
| `/admin/routines`            | Published routines by day, week or month                | `timetables.view`                           |
| `/admin/substitutes`         | Lessons of a day, and every assignment                  | `cover.assign`                              |
| `/admin/syllabus`, `/<id>`   | Syllabuses, and one version with progress               | `curriculum.view`                           |
| `/admin/planning`            | Lesson plans, homework and calendar                     | `planning.view`                             |
| `/admin/periods`             | Period plans, weekly lessons, availability, rules       | `timetables.manage`                         |
| `/teacher/routines`          | A teacher's own routine, and those of their sections    | `timetables.view`                           |
| `/teacher/syllabus`, `/<id>` | Syllabuses of their classes, and progress               | `curriculum.view`                           |
| `/teacher/planning`          | Their lesson plans, homework and calendar               | `planning.view`                             |

Filters, view and date of a routine are in the address: `/admin/routines?sectionId=&teacherId=&roomId=&view=day&date=`. The menus of campuses, shifts, classes, sections, rooms and people lead there.

## Teaching and attendance

A lesson has one address part, for example `2026-11-17~routine-c9-b-2~c9-b-2-5`: date, routine and place in the week. A register has the ID of its lesson, so there is never a second one.

| Path                              | Page                                               | Permission                                                                  |
| --------------------------------- | -------------------------------------------------- | --------------------------------------------------------------------------- |
| `/teacher`                        | Next class, today's lessons, what is still to do   | The teacher workspace                                                       |
| `/teacher/classes`                | Sections they lead or teach                        | `attendance.view`                                                           |
| `/teacher/classes/<sectionId>`    | One section: students, subjects, missing registers | `attendance.view` for that section or subject                               |
| `/teacher/classroom/<lessonId>`   | One lesson, before, during and after it            | The same                                                                    |
| `/teacher/attendance`             | Today's registers, and those still missing         | `attendance.view`                                                           |
| `/teacher/attendance/<sessionId>` | Take attendance, or read the summary               | `attendance.view`; `attendance.record` and `attendance.submit` to change it |
| `/teacher/attendance/history`     | Past registers, and `?tab=reports`                 | `attendance.view`                                                           |
| `/teacher/attendance/corrections` | Corrections they asked for or may see              | `attendance.view`                                                           |
| `/admin/attendance`               | A day by section, reports and registers            | `attendance.report`                                                         |
| `/admin/attendance/<sessionId>`   | One register                                       | `attendance.view`                                                           |
| `/admin/attendance/corrections`   | Requests to decide                                 | `attendance.report`; `attendance_corrections.decide` to decide              |

A register, lesson or section outside the caller's part answers as if it did not exist.

## Discipline and student support

Each page answers for the caller's part of the school. Filters and tabs are in the address.

| Path                                                      | Page                                                                      | Permission               | Usual scope                                               |
| --------------------------------------------------------- | ------------------------------------------------------------------------- | ------------------------ | --------------------------------------------------------- |
| `/teacher/discipline`, `?tab=verification`                | Cases, and corrective work to review                                      | `discipline.view`        | Sections led; own reports and tasks                       |
| `/teacher/discipline/new`                                 | Report an incident. `?section=&subject=&lesson=&date=` fills in the class | `discipline.report`      | Own sections and subjects, or a covered lesson on its day |
| `/teacher/discipline/<caseId>`                            | One case                                                                  | `discipline.view`        | The same as the list                                      |
| `/teacher/classroom/<lessonId>`                           | Now also corrective work to review in this lesson                         | As in Phase 04           |                                                           |
| `/leadership/discipline`, `/<caseId>`                     | Queue and case                                                            | `discipline.view`        | Assistant head: shift. Principal: school                  |
| `/leadership/discipline/meetings`                         | Guardian meetings                                                         | `discipline.meetings`    | The same                                                  |
| `/leadership/discipline/clearance`                        | Clearance review                                                          | `discipline.clearance`   | The same                                                  |
| `/leadership/discipline/reports`                          | Reports and download                                                      | `discipline.export`      | The same                                                  |
| `/admin/discipline`, `/<caseId>`, `/meetings`, `/reports` | The same for the office                                                   | As above                 | Whole school, or the part that was handed over            |
| `/admin/students/<id>?tab=discipline`                     | Short overview in the profile                                             | `discipline.view`        | Students in reach                                         |
| `/guardian/messages`                                      | Messages and meetings about linked children                               | `discipline.acknowledge` | Verified children only                                    |

A case outside the caller's part answers as if it did not exist.

## Examinations

Filters, tabs, the chosen examination and the chosen sitting are in the address.

| Path                                                            | Page                                                  | Permission                           |
| --------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------ |
| `/examinations`                                                 | What to do next, counted from the records             | `exams.view`                         |
| `/examinations/exams`, `?tab=types`                             | Examinations, and their kinds                         | `exams.view`, changes `exams.manage` |
| `/examinations/exams/new`, `/exams/<examId>/edit`               | Set-up                                                | `exams.manage`                       |
| `/examinations/exams/<examId>`, `?tab=schedule`, `?tab=history` | One examination, its schedule and history             | `exams.view`                         |
| `/examinations/schedule`, `?view=calendar`, `?view=timetable`   | Sittings of all examinations                          | `exams.view`                         |
| `/examinations/marks`, `/verification`, `/approvals`            | Registers: all, to check, waiting for approval        | `marks.verify`                       |
| `/examinations/marks/<registerId>`                              | One register                                          | `marks.verify`                       |
| `/examinations/results`, `/results/<examId>`, `?version=`       | Preview, publication and earlier versions             | `results.view`                       |
| `/examinations/results/<examId>/print`                          | Result sheet and marksheets                           | `results.view`                       |
| `/examinations/corrections`                                     | Corrections of published results                      | `results.publish`                    |
| `/examinations/seating`                                         | Seating plan, room plan and attendance list           | `seating.manage`                     |
| `/examinations/invigilators`                                    | Duties                                                | `invigilation.manage`                |
| `/examinations/admit-cards`                                     | Admit cards and clearance                             | `admit_cards.manage`                 |
| `/examinations/questions`                                       | Question bank                                         | `questions.manage`                   |
| `/examinations/question-papers`, `/new`, `/<paperId>`           | Question papers                                       | `papers.manage` or `papers.review`   |
| `/teacher/examinations`                                         | A teacher's registers, sittings and duties            | `exams.view`                         |
| `/teacher/examinations/marks/<registerId>`                      | Marks entry                                           | `marks.enter`, only when named       |
| `/teacher/examinations/duties`                                  | Own published duties                                  | `invigilation.own`                   |
| `/teacher/examinations/results`, `/<examId>`, `/print`          | Published results of the own section                  | `results.view`                       |
| `/teacher/examinations/corrections`                             | Ask for a correction, and follow it                   | `result_corrections.request`         |
| `/teacher/examinations/questions`, `/question-papers`           | Questions and papers of own subjects                  | `questions.manage`, `papers.manage`  |
| `/leadership/examinations`, `/admin/examinations`               | Overview for the principal, assistant head and office | `exams.view`                         |
| `…/approvals`, `…/marks/<registerId>`                           | Marks to approve                                      | `marks.approve`                      |
| `…/results`, `…/results/<examId>`, `…/print`                    | Results                                               | `results.view`                       |
| `…/corrections`                                                 | Corrections to decide about                           | `result_corrections.decide`          |

What somebody may not see answers as if it did not exist. The rules for grades are on `/admin/policies?tab=grading`.

## Student and guardian portals

| Student                               | Guardian, for one linked child                         | Purpose                                           |
| ------------------------------------- | ------------------------------------------------------ | ------------------------------------------------- |
| `/student`                            | `/guardian?child=`                                     | Today, what to do next, and the newest records    |
| `/student/record`                     | `/guardian/children`, `/guardian/children/[studentId]` | Official profile, read only                       |
| `/student/routine`                    | `…/routine`                                            | Lessons of a day or a week                        |
| `/student/subjects`                   | `…/subjects`                                           | Subjects and their teachers                       |
| `/student/homework`                   | `…/homework`                                           | Homework and class work                           |
| `/student/attendance`                 | `…/attendance`                                         | Percentage, how it is counted, and every register |
| `/student/exams`                      | `…/exams`                                              | Published schedules and seats                     |
| `/student/exams/admit-cards/[examId]` | `…/exams/admit-cards/[examId]`                         | An issued admit card, to print                    |
| `/student/results`, `/[examId]`       | `…/results`, `/[examId]`                               | Published results and the marksheet, to print     |
| `/student/support`                    | `…/support`                                            | Corrective tasks, warnings and history            |
| `/student/reports`                    | `…/reports`                                            | One week or month, to print                       |
| `/student/calendar`                   | `/guardian/calendar`                                   | Published school calendar                         |
| `/student/notifications`              | `/guardian/notifications`                              | Own notifications                                 |
| `/student/notices`                    | `/guardian/notices`                                    | School notices                                    |
|                                       | `/guardian/messages`                                   | Messages and meetings of Phase 05                 |
|                                       | `/guardian/requests`, `/new`                           | Appointments and complaints                       |

The office answers requests at `/admin/guardians/requests`, with `guardians.manage`. The address of a child who is not linked says that the page was not found, whether that student exists or not.

**Reserved for Phase 08**, without a page today: `/student/fees` and `/guardian/children/[studentId]/fees`.

## Finance

Filters, tabs and the chosen student are in the address.

| Path                                                      | Page                                        | Permission                                  |
| --------------------------------------------------------- | ------------------------------------------- | ------------------------------------------- |
| `/finance`                                                | Figures, trend, what waits, latest payments | `finance.view`                              |
| `/finance/collect`, `?studentId=`                         | The desk                                    | `finance.collect`                           |
| `/finance/invoices`, `/<invoiceId>`                       | Invoices                                    | `finance.view`, cancel `finance.bill`       |
| `/finance/invoices/new`, `/finance/invoices/batch`        | One invoice, or whole classes               | `finance.bill`                              |
| `/finance/payments`, `/<paymentId>`                       | Payments                                    | `finance.view`, refund `finance.adjust`     |
| `/finance/receipts/<receiptId>`                           | A receipt to print                          | `finance.view`                              |
| `/finance/students/<studentId>`                           | The account of a student                    | `finance.view`                              |
| `/finance/dues`                                           | Dues and reminders                          | `finance.view`, reminders `finance.bill`    |
| `/finance/requests`, `?tab=refunds`                       | Discounts, scholarships and refunds         | `finance.view`, payout `finance.collect`    |
| `/finance/fee-setup`                                      | Structures and kinds of fees                | `finance.view`, changes `finance.configure` |
| `/finance/entries`                                        | Income and expenses                         | `finance.view`, new `finance.account`       |
| `/finance/ledger`, `?tab=accounts`                        | Ledger and chart of accounts                | `finance.view`, new `finance.account`       |
| `/finance/reconciliation`, `?tab=settlements`             | Exceptions and statements                   | `finance.view`, steps `finance.reconcile`   |
| `/finance/reports`, `?tab=statement`, `?tab=concessions`  | Reports                                     | `finance.view`, CSV `finance.export`        |
| `/admin/finance`, `/leadership/finance`                   | Discounts and refunds to decide about       | `finance.approve`                           |
| `/student/fees`, `/receipts/<receiptId>`                  | Own fees                                    | Own record                                  |
| `/guardian/children/<studentId>/fees`, `/receipts/<id>`   | Fees of a child                             | Verified link                               |
| `/guardian/children/<studentId>/fees/pay`, `/<paymentId>` | The simulated payment                       | Verified link                               |

Students open the fees from their menu, guardians from the pages of each child. Both first pages lead there too.

## Inventory, purchasing and the shop

| Address, below `/inventory`                            | Page                                                             | Needs                                             |
| ------------------------------------------------------ | ---------------------------------------------------------------- | ------------------------------------------------- |
| `/`                                                    | What runs low, what comes, what waits. A cashier goes to `/sell` | `inventory.view`                                  |
| `/items`, `/<itemId>`                                  | Catalogue, and one item with its stores, lots and history        | `inventory.view`, changes `inventory.manage`      |
| `/movements`                                           | Every change of the stock                                        | `inventory.view`                                  |
| `/issues`, `?tab=moves`, `?tab=equipment`              | Goods handed out, moved, and equipment                           | `inventory.view`, new `inventory.manage`          |
| `/adjustments`, `/<adjustmentId>`                      | Counts and corrections                                           | `inventory.view`, decide `inventory.approve`      |
| `/setup`                                               | Stores, categories and units                                     | `inventory.view`, changes `inventory.manage`      |
| `/requisitions`, `/new?itemId=`, `/<id>`, `/<id>/edit` | Purchase requests                                                | `procurement.view`, write `procurement.request`   |
| `/quotations`, `/<requestId>`                          | Prices side by side, and the choice                              | `procurement.view`, write `procurement.manage`    |
| `/orders`, `/<orderId>`                                | Orders, to print. Receiving and invoices start here              | `procurement.view`, receive `procurement.receive` |
| `/deliveries`, `?tab=returns`                          | Goods received and sent back                                     | `procurement.view`                                |
| `/invoices`, `/<invoiceId>`                            | The comparison of three papers                                   | `procurement.view`                                |
| `/suppliers`, `/<supplierId>`                          | Suppliers and their account                                      | `procurement.view`                                |
| `/sell`                                                | The counter                                                      | `store.sell`                                      |
| `/sales`, `/<saleId>`                                  | Sales, receipts, goods brought back                              | `store.sell`                                      |
| `/reports`, `?tab=purchases`, `?tab=shop`              | Value of the stock, spending, revenue and profit                 | `inventory.view`                                  |

The same pages stand where other people work. `/finance/payables` holds the supplier invoices with `orders/<id>`, `suppliers` and `reports`, for `finance.view`. `/admin/purchasing` and `/leadership/purchasing` start with everything that waits for a decision and hold each paper, `returns`, `suppliers` and `reports`, for `procurement.approve`.

## Staff, payroll and the staff portal

Filters, tabs and months are in the address.

| Path                                                                          | Page                                                            | Permission                                                  |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------- |
| `/hr`                                                                         | Today, exceptions, what waits, payroll                          | `employees.view`                                            |
| `/hr/employees`, `/<employeeId>`, `?tab=`                                     | Directory; details, schedule, duties, attendance, leave, salary | `employees.view`, each tab with its own permission          |
| `/hr/duties`                                                                  | Duties and tasks                                                | `employees.view`, changes `employees.manage`                |
| `/hr/attendance`, `?tab=month`                                                | Daily and monthly report                                        | `staff_attendance.view`                                     |
| `/hr/attendance/corrections`                                                  | Corrections                                                     | `staff_attendance.view`, decision `staff_attendance.decide` |
| `/hr/attendance/events`                                                       | Device inbox, simulated                                         | `staff_attendance.view`, steps `staff_attendance.manage`    |
| `/hr/leave`, `?tab=types`                                                     | Leave requests and kinds of leave                               | `staff_leave.decide`, kinds `staff_leave.manage`            |
| `/hr/payroll`, `/new`, `/<runId>`                                             | Payrolls, a new one, one payroll                                | `payroll.prepare`                                           |
| `/hr/payroll/<runId>/payslips/<employeeId>`                                   | A payslip to print                                              | `payroll.prepare`                                           |
| `/hr/salary-setup`                                                            | What a salary is made of                                        | `salaries.view`, changes `salaries.manage`                  |
| `/hr/rules`                                                                   | Rules for attendance and pay                                    | `staff_attendance.view`, changes `staff_attendance.manage`  |
| `/admin/payroll`, `/leadership/payroll`, `/<runId>`, `/payslips/<employeeId>` | Payrolls to approve                                             | `payroll.approve`                                           |
| `/finance/salaries`, `/<runId>`                                               | Approved salaries to pay out                                    | `payroll.disburse`                                          |
| `/<workspace>/my-work`                                                        | Own day, month, tasks, leave, latest payslip                    | `staff.self`                                                |
| `/<workspace>/my-work/attendance`, `/leave`, `/tasks`                         | Own calendar and corrections, leave, tasks                      | `staff.self`                                                |
| `/<workspace>/my-work/payslips`, `/<runId>`                                   | Own published payslips                                          | `staff.self`                                                |

`<workspace>` is any workspace of staff: `admin`, `leadership`, `teacher`, `examinations`, `finance`, `inventory`, `hr` or `campus`.

## Internal

`/api/v1/*` and `/api/demo/*` exist only in mock mode.

`/manifest.webmanifest` carries the name, colours and emblem of the school for installing the app. `/offline.html` is the only page kept on a device, by `/sw.js`.

`/dev/components` is the component showcase. It returns 404 unless `NEXT_PUBLIC_DEMO_TOOLS=true`.
