# Product scope

Zerosoft26 School OS connects a school's academic, administrative, financial and operational work in one product. The launch client is Rajarbag Police Lines School & College. The product serves many institutions, so nothing in the code may assume that one.

## Phases

| Phase | Scope                                   | Status                         |
| ----- | --------------------------------------- | ------------------------------ |
| 00    | Foundation and design system            | Approved                       |
| 01    | School administration                   | Approved                       |
| 02    | Admission and student management        | Approved                       |
| 03    | Academic management                     | Approved                       |
| 04    | Teacher panel                           | Approved                       |
| 05    | Discipline management                   | Approved                       |
| 06    | Examination management                  | Approved                       |
| 07    | Student and guardian portals            | Approved                       |
| 08    | Finance and accounting                  | Approved and merged            |
| 09    | Inventory, procurement and POS          | Waiting for independent review |
| 10    | HR and staff management                 | Not started                    |
| 11    | Approved campus services                | Not started                    |
| 12    | AI features                             | Not started                    |
| 13    | Leadership and communication            | Not started                    |
| 14    | Zerosoft26 SaaS administration          | Not started                    |
| 15    | Final integration and quality assurance | Not started                    |

Each phase starts only after the previous one is approved. Modules not listed here need confirmation first.

## Excluded

These are not part of the system. They have no screens, navigation or sample records, and a unit test fails if one comes back.

- Transport management
- Library management
- Student transfer and transfer certificates
- Testimonials
- Certificates
- Student leave applications

Leave for **staff** stays, because it belongs to HR.

## People

Students, guardians, teachers, accountants, office staff, administrators and leadership. Some have little experience with software, so screens use familiar words, labelled icons, one clear main action and large touch targets.

## What Phase 09 contains

| Part       | What works                                                                                                               |
| ---------- | ------------------------------------------------------------------------------------------------------------------------ |
| Stock      | Items with codes and barcodes, stores, lots with their cost, a history nobody can change, warnings when goods run low    |
| Work       | Hand out, move between stores, count, report damage. A correction counts only after another person agrees                |
| Purchases  | Request, prices of several suppliers side by side, choice with a reason, order to print, goods in one or more parts      |
| Matching   | Order, accepted goods and invoice on one page. Every difference is settled by a person before anything is owed           |
| Payment    | The accountant pays approved invoices, in parts if needed. Goods sent back lower what is owed                            |
| Shop       | A counter for keyboard, scanner and thumb, sales to students and others, receipt for a small printer, goods brought back |
| Reports    | Value of the stock, spending by supplier, revenue, cost and gross profit, each beside the figure of the ledger           |
| Leadership | One list of everything that waits for a decision                                                                         |

It stops there on purpose. No payment service, scanner driver or printer driver is connected, and nothing is sent to a supplier. The register of assets belongs to Phase 11: it finds equipment that was handed out through one prepared list.

## What Phase 10 contains

| Part         | What works                                                                                                     |
| ------------ | -------------------------------------------------------------------------------------------------------------- |
| Directory    | Teachers and all other staff from the accounts the school has, with employment, contacts, schedules and duties |
| Attendance   | Days, months, late arrivals, missing punches and hours, separate from the attendance of students               |
| Devices      | An inbox of simulated punches with everything that can go wrong. No real device and no fingerprints            |
| Requests     | Corrections and leave of staff, each decided by another person                                                 |
| Payroll      | Salaries, a guided draft, reviewed deductions, approval, payslips and reversal                                 |
| Payout       | The accounts office records it, whole or in part, in the ledger of Phase 08                                    |
| Staff portal | Own duty, attendance, corrections, leave, tasks and payslips, made for a phone                                 |

It stops there on purpose. No money is sent, no device is connected, and the rules for attendance and pay are examples and not labour law. Tax, funds and bank files are not included.

## What Phase 08 contains

| Part           | What works                                                                                                        |
| -------------- | ----------------------------------------------------------------------------------------------------------------- |
| Dashboard      | Collected, due, overdue, today, income and expenses by month, what waits, with filters and a way to the records   |
| Fee set-up     | Kinds of fees, and structures by year, class, campus and group: every month, every term or once                   |
| Billing        | Whole classes after a preview, or one invoice by hand. Nobody is billed twice for the same                        |
| Desk           | Find the student, check the account, take cash or a simulated payment, print the receipt in English or Bangla     |
| Online payment | bKash, Nagad and bank as a simulation, with success, refusal, no answer, a second confirmation and another amount |
| Requests       | Discounts, scholarships, corrections and refunds, each decided by another person                                  |
| Books          | Chart of accounts, balanced entries that never change, income, expenses and reversals                             |
| Reconciliation | Statements of simulated providers, and a list of what does not fit                                                |
| Reports        | Daily collection, income and expenses by month and year, dues, discounts and refunds, to print or as CSV          |
| Families       | Fees and receipts for students, and for guardians also the simulated payment                                      |

It stops there on purpose. No real payment provider is connected, no money moves, and no number, PIN or password is ever asked for. Suppliers are paid in Phase 09 and salaries in Phase 10: the ledger has one prepared way in for each. The dashboards and the menu for families belong to Phase 07.

## What Phase 07 contains

| Part            | What works                                                                                                                                      |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Student portal  | Own day, routine, subjects and teachers, homework, attendance, exams, admit cards, results, support and tasks, reports, calendar, notifications |
| Guardian portal | The same pages for each linked child, with a child selector, and a first page about what needs an answer                                        |
| Requests        | A guardian asks for an appointment or complains, follows the answer, and can take it back. The office answers on one compact page               |
| Printing        | Admit card, marksheet and the weekly or monthly report                                                                                          |
| Fees            | What is due and paid, on both first pages. The pages behind it belong to Phase 08                                                               |

It stops there on purpose. All records come from Phases 02 to 06, and nothing is stored twice. There are no balances, invoices or receipts, no transport, library, certificates or testimonials, and no applications for leave. Homework is not handed in through the app, and files of homework are names only.

## What Phase 06 contains

| Part        | What works                                                                                                                                                    |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Set-up      | Own kinds of examinations, classes, subjects, parts of a paper with full marks, pass marks and weights                                                        |
| Schedule    | Sittings with rooms, checks for conflicts, publication, numbered versions, and list, calendar and timetable                                                   |
| Marks       | A teacher fills in the registers that name them, with the keyboard or one thumb. Drafts, a check before handing in, and a list of students that is then fixed |
| Checking    | Draft, handed in, checked, approved, published. Sending back needs a reason, and an adjustment keeps the teacher's mark                                       |
| Calculation | Exact, repeatable, and explained for each subject, with the version of the school's own rules                                                                 |
| Results     | Preview, publication, result sheet, marksheets, CSV, and corrections as a new version                                                                         |
| Exam day    | Seating plans, room plans, attendance lists, invigilators and admit cards                                                                                     |
| Questions   | A bank by subject, and papers with a review, a lock and a log of every opening                                                                                |

It stops there on purpose. Students and guardians have their two read-only answers in the API, and their pages come with Phase 07. Unpaid fees keep nobody from an examination: finance is Phase 08. No question is written by artificial intelligence, which is Phase 12.

## What Phase 05 contains

| Part             | What works                                                                                                                                                     |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reporting        | A teacher reports an incident for a student of an own class: when, in which lesson, what happened, where evidence is kept, a corrective task and a review date |
| Corrective tasks | Work with a reviewer and a class. It waits on the page of that lesson, and somebody says whether it is completed, not completed or reviewed later              |
| Four levels      | Subject teacher, class teacher, assistant head, principal. A case moves up only when a rule gives a reason and a person decides it                             |
| Support          | Counselling, mentoring, another seat, help with learning or a behaviour plan, with a result                                                                    |
| Guardians        | A message, an acknowledgement, and a meeting that is asked for, scheduled, confirmed, held and written down                                                    |
| Leadership       | Queues for the assistant head's shift and for the principal, with only the steps each may take                                                                 |
| History          | Every step with time, person, reason and old and new values. Decisions are numbered, and corrections keep the first words                                      |
| Reports          | A week, a month or own dates, by campus, shift, class, section, state and level, and a file for Excel                                                          |
| Clearance        | Which students need a second look before examinations. A person decides. Phase 06 reads the answer                                                             |

It stops there on purpose. A warning never suspends, excludes or keeps a student from an examination by itself. Examinations and admit cards belong to Phase 06, the full pages for students and guardians to Phase 07 and the dashboard for leadership to Phase 13. No SMS, email or file leaves or enters the app.

## What Phase 04 contains

| Part               | What works                                                                                                                                                             |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A teacher's day    | The next class with its countdown, today's lessons with breaks, free periods and covers, what is still to do, and a few figures. All of it is counted from the records |
| Classes            | The sections a teacher leads or teaches, with students, syllabus, last lesson, missing registers and, for a class teacher, students to talk to                         |
| Attendance         | Present, absent, late and excused, by touch or keyboard, a review before submitting, drafts that survive a reload, and a read-only summary afterwards                  |
| Corrections        | A teacher asks with a reason, somebody else approves or refuses, and the old values stay in the history                                                                |
| Reports            | A day by section, a week or month by student and by day, one student, and a file for Excel. Every percentage shows what it was counted from                            |
| Classroom          | One lesson on one page: last lesson, syllabus, plan, homework, attendance, and what was taught today                                                                   |
| Homework follow-up | Who has done published work, for teachers only. It is a note and not a grade                                                                                           |
| Notices of absence | A message in the app to each verified guardian. No SMS or email is sent                                                                                                |

It stops there on purpose. The classroom page puts existing records together by fixed rules; there is no artificial intelligence, which belongs to Phase 12. "Excused" is a mark in a register and not a request for leave. Staff attendance and staff leave belong to Phase 10, discipline to Phase 05, examinations to Phase 06, and what students and guardians see beyond a notice to Phase 07.

## What Phase 03 contains

| Part                      | What works                                                                                                                                                                                                   |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Academic overview         | What each section has and what is missing: teachers, routine, syllabus, conflicts, coming events. Every number is counted from the records, and each leads to the next step                                  |
| Periods and rules         | Period plans for each shift with breaks and other times for some days, required and recommended lessons for each subject, times when a teacher, room or section is not available, and the school's own rules |
| Routine builder           | A week to click, drag or edit with the keyboard, a day view on phones, undo and redo, suggestions for free places, and an explanation of every conflict                                                      |
| Publication               | Draft, reviewed, published, with return for correction, a start date, versions and a history. Several sections can be published together, all or none                                                        |
| Routines                  | By day, week and month for the school or any part of it, a teacher or a room, and on paper                                                                                                                   |
| Teachers                  | Their own routine, next class, free periods and workload, their sections' syllabus, lesson plans and homework                                                                                                |
| Substitutes               | For one lesson on one date, only from teachers who are free, with a record of every assignment and cancellation                                                                                              |
| Syllabus                  | Chapters and topics by term, planned lessons and target dates, versions, and progress for each section                                                                                                       |
| Lesson and homework plans | Written by hand, tied to chapter, lesson and date, with a record of later changes, and a calendar of everything planned                                                                                      |

It stops there on purpose. Attendance and what happens in the classroom belong to Phase 04, handing in homework to a later phase, examinations to Phase 06 and the student and guardian portals to Phase 07. The contract already has read-only addresses for those portals, and no screen uses them yet. Suggestions follow fixed rules; there is no artificial intelligence.

## What Phase 02 contains

| Part               | What works                                                                                                                                                     |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Admission settings | Admissions for a year: dates, classes, groups, shifts, sections, questions, documents, assessment, waiting list, who decides. Draft, published, paused, closed |
| Public application | A form in five short steps for families without an account, a reference, and a progress page that needs the reference and the date of birth                    |
| Review             | Overview of what waits, applications with search and filters, documents, questions to the family, assessment, decision with reasons, exceptions, reopening     |
| Enrollment         | An accepted applicant becomes a student in one step: account, student ID, class, roll and guardian requests. A printable registration confirmation             |
| Students           | Directory, and a profile with personal details, guardians, enrollments, documents, achievements, and a history of every change                                 |
| Guardians          | Requests, verification by a person, ending access with a reason, several children for one guardian                                                             |
| Own records        | A student reads the own record. A verified guardian reads the linked children. The full portals stay in Phase 07                                               |
| Import             | Students, enrollments and guardian requests from CSV, on the import of Phase 01                                                                                |
| Promotion          | A draft for a section, a decision for each student, every conflict shown, all or nothing, and a history. Completing school and former students                 |

It stops there on purpose. Attendance, marks, results, fees, discipline cases and messages belong to later phases. The profile names them as "not in this profile yet" and shows no invented figures.

## What Phase 01 contains

| Part              | What works                                                                                                                                       |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Institution       | Profile, campuses, colours with a live preview and contrast check, language, time zone, academic preferences and which work areas are on         |
| Academic setup    | Years, sessions, terms, shifts, classes, optional groups, sections, subjects, subject plans with teachers, rooms, and a guide to what is missing |
| Calendar          | Month and list views, events, holidays, closures, examination periods and important dates                                                        |
| Policies          | Attendance, grading, discipline, approvals and record corrections, each with versions. All starting values are marked as samples                 |
| People and access | Accounts, roles, scoped access, delegation with an end date, suspension and the full record of who gave what                                     |
| Imports           | Classes, sections, subjects, rooms and staff accounts from CSV, with matching, checking and a history                                            |
| Activity history  | Who changed what, when, from which value to which, and why                                                                                       |

It stops there on purpose. Timetables, marks, examination schedules, discipline cases and payroll belong to later phases. Policies are recorded here, and the phases that use them will apply them.

## What Phase 00 contains

- Sign-in, password recovery, session-expired and no-access screens
- A desktop and mobile application shell with search, notifications, language and workspace switching
- One representative dashboard for School Administration, with approvals and notices pages behind it
- The design system and an internal component showcase
- A typed API client, an OpenAPI contract and a mock API
- Three institution configurations: the launch client's branding, plus two fictional schools

The other workspaces have an address and a short page naming the phase that opens them. They have no features.
