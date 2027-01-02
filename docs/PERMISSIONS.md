# Permissions

> The frontend uses permissions to hide controls people cannot use. **This is not security.** Anyone can change what their browser does. The backend must check the session, institution, role, scope and record on every request.

## How access is described

```
Person
├── Membership in an institution (none, or one per institution)
│   ├── Assignments   role + scope, and an end date if delegated
│   └── Grants        permission + scope, worked out by the backend
└── Platform access   Zerosoft26 staff only
```

- **Membership.** A person can belong to several institutions, with a different title, ID and roles in each. Without an active membership nothing opens there.
- **Scope.** The part of the school a role reaches: the whole institution, one campus, one shift, one academic year, some classes, some sections, or one subject in some sections.
- **Grants.** The backend adds up the assignments and sends the result with the session. Screens read only grants and never ask which role someone has.
- **Platform access** is separate. Zerosoft26 staff hold no school permission, and no school role gives platform access.

## Roles

| Role              | Usual scope           | Workspace      |
| ----------------- | --------------------- | -------------- |
| `school_admin`    | Institution           | `admin`        |
| `delegated_admin` | Institution           | `admin`        |
| `principal`       | Institution           | `leadership`   |
| `assistant_head`  | One shift             | `leadership`   |
| `class_teacher`   | Their sections        | `teacher`      |
| `subject_teacher` | A subject in sections | `teacher`      |
| `exam_controller` | Institution           | `examinations` |
| `student`         | Institution           | `student`      |
| `guardian`        | Institution           | `guardian`     |
| `finance`         | Institution           | `finance`      |
| `inventory`       | Institution           | `inventory`    |
| `procurement`     | Institution           | `inventory`    |
| `cashier`         | Institution           | `inventory`    |
| `hr`              | Institution           | `hr`           |
| `campus_services` | Institution           | `campus`       |
| `general_staff`   | Institution           | `campus`       |

A person can hold several roles. Workspaces and roles are separate lists, so several roles can share a workspace. An institution can change what a role allows without affecting any other.

## Delegated administrators

An administrator hands over chosen permissions until a date.

- They receive only what is named, and only while the person who delegated still holds it.
- They can never pass it on: `access.delegate` and `members.manage` cannot be delegated.
- After the last day the access ends by itself. The longest delegation is one year.
- For part of the school, only `attendance.view`, `academics.view`, `academics.manage`, `cover.assign` and the permissions for discipline (except `discipline.override`), routines, syllabuses, planning, applications, students, documents, guardians, enrollment and promotion can be delegated. The other permissions mean the whole school, among them `admissions.configure` and `students.import`.

## Giving access

**Nobody gives a permission or a scope wider than their own.** The API checks it on every request, and the form shows its answer before anything is saved.

- `coversScope` in `frontend/src/platform/access/scopes.ts` compares what the giver holds with what is asked, using the school's sections. When it is unsure it refuses: a shift never counts as a whole class, because the class may gain a section in another shift.
- Nobody can give access to themselves, end their own, suspend themselves, or change a role in a way that widens their own access.
- The school's last person who can manage access cannot be suspended or lose it.
- Someone who holds access the administrator lacks is locked to that administrator.
- Full administrator, principal and delegated administrator are fixed. The other staff roles can be changed at each school. Student and guardian follow from admission and cannot be given.
- **A student or guardian account cannot receive a staff role or a delegation, whoever asks.** The kind of account decides, not the form. The preview and the request itself use the same rule, and a refusal saves nothing. If such a role is already in the records it gives nothing, is shown as paused, and can be taken back.
- Staff can also be parents. A staff account keeps its work and gets the guardian role through a verified link.
- Platform permissions are refused at a school.
- A delegation ends on a real calendar day, from today up to one year ahead.
- An account from another school can be linked only if the list of linkable people would offer it: active staff, at a school the same person administers. Students, guardians and inactive accounts are refused.

Reaching a record does not mean reaching everything it names. A subject plan often spans several shifts, so someone limited to one shift sees only that shift's sections and teachers in it, in lists, on its own address and in what a change returns. They cannot save a plan that also covers sections they cannot see.

Each permission is checked on its own. `/dependencies` lists an item only if the caller could open it. `/dependencies` names the people whose access is limited to a record only to someone with `members.view` for the whole school. Reading every academic record is not enough. Such a record still cannot be removed, and the answer is the same 409 `in_use`.

Access that ended, expired or was paused stops counting at the next request, in the API and in pages. Answers carry `X-Access-Version`. When it changes, the open screen drops its cached records and asks for the session again, so nothing from the old access stays visible.

One set of saved records serves both the pages and the API: `frontend/src/mocks/data/sessions.ts` reads the same memberships and assignments the screens edit. **This shows how the rules behave. It does not protect anything.**

## Permissions

| Permission                           | Allows                              | Administrator, principal | Others                                           |
| ------------------------------------ | ----------------------------------- | ------------------------ | ------------------------------------------------ |
| `dashboard.view`                     | School figures                      | Yes                      | If delegated                                     |
| `attendance.view`                    | Registers and attendance            | Yes                      | Assistant head: shift. Teachers: see below       |
| `attendance.export`                  | Attendance download                 | Yes                      | Assistant head: shift                            |
| `approvals.view`, `approvals.decide` | See and decide requests             | Yes                      | If delegated                                     |
| `cover.assign`                       | Send a teacher to a class           | Yes                      | Assistant head: shift. Or if delegated           |
| `notices.view`                       | Read notices addressed to them      | Yes                      | Every member                                     |
| `notices.publish`                    | Publish, and see scheduled ones     | Yes                      | If delegated                                     |
| `notices.draft`                      | Write notices, see messages         | Yes                      | Assistant head: shift                            |
| `leadership.view`                    | Dashboard, reports, approval centre | Yes                      | Assistant head: shift                            |
| `settings.view`, `settings.manage`   | Institution, colours, campuses      | Yes                      | If delegated                                     |
| `academics.view`, `academics.manage` | Years, classes, subjects, rooms     | Yes                      | View: assistant head, class and subject teachers |
| `calendar.view`, `calendar.manage`   | Calendar                            | Yes                      | If delegated                                     |
| `policies.view`, `policies.manage`   | Policies                            | Yes                      | If delegated                                     |
| `members.view`                       | See accounts and access             | Yes                      | View: assistant head, class teacher              |
| `members.manage`                     | Accounts and what roles allow       | Yes                      | Never                                            |
| `access.delegate`                    | Give and end access                 | Yes                      | Never                                            |
| `imports.manage`                     | Import files                        | Yes                      | If delegated                                     |
| `audit.view`                         | Activity history                    | Yes                      | If delegated                                     |
| `platform.*`                         | Institutions, plans and billing     | No                       | Zerosoft26 staff                                 |

### Admission and students

Each is checked on its own. None includes another.

| Permission               | Allows                                                                 | Administrator, principal | Others                                   |
| ------------------------ | ---------------------------------------------------------------------- | ------------------------ | ---------------------------------------- |
| `admissions.view`        | See applications                                                       | Yes                      | Assistant head: shift. Admission officer |
| `admissions.configure`   | Admissions, and the rules for student IDs and rolls. Whole school only | Yes                      | If delegated                             |
| `admissions.review`      | Start a review, ask the family, plan and record an assessment, correct | Yes                      | Assistant head: shift. Admission officer |
| `admissions.decide`      | Accept, put on the waiting list, reject, reopen                        | Yes                      | If delegated                             |
| `enrollments.manage`     | Enroll, and correct a section or roll                                  | Yes                      | If delegated                             |
| `students.view`          | Directory and profile                                                  | Yes                      | Assistant head: shift                    |
| `students.manage`        | Correct details, change the status, add documents and achievements     | Yes                      | If delegated                             |
| `students.import`        | Import files about students. Whole school only                         | Yes                      | If delegated                             |
| `student_documents.view` | See which documents exist and their status, of applicants and students | Yes                      | Assistant head: shift. Admission officer |
| `guardians.view`         | See guardians and their contact details, of applicants and students    | Yes                      | Assistant head: shift. Admission officer |
| `guardians.manage`       | Add, verify and end guardian links                                     | Yes                      | If delegated                             |
| `promotions.manage`      | Prepare and confirm promotions, together with `students.view`          | Yes                      | If delegated                             |

- **Two rights for some steps.** Checking an applicant's document needs `admissions.review` and `student_documents.view`, and a student's needs `students.manage` and `student_documents.view`. Working with guardian links needs `guardians.manage` and `guardians.view`. Importing students or enrollments also needs `enrollments.manage`, and importing guardian requests `guardians.manage`.
- **A decision needs more than the permission.** The admission names the roles that decide, and the person must hold one of them.
- **Scope.** An application belongs to the class, shift and campus it asks for. A student belongs to the section of the current enrollment. Outside that part, lists, counts, search, single records and changes all behave as if the record did not exist: 404, not 403.
- **Parts of a record.** Without `guardians.view` or `student_documents.view` those parts arrive as `null`, also inside an application, a profile, its history and a registration. Enrollments in sections the caller cannot see are left out, and the profile says that some are hidden.
- **Class teachers** get none of these. Phase 04 gives them the attendance of their section instead, with the name, roll and student ID of each student and nothing else. Applications, documents, guardians and contact details stay closed.

### Academic management

Each is checked on its own. All of them can be limited to a part of the school and can be delegated.

| Permission            | Allows                                             | Administrator, principal | Others                                                            |
| --------------------- | -------------------------------------------------- | ------------------------ | ----------------------------------------------------------------- |
| `timetables.view`     | Published routines                                 | Yes                      | Assistant head: shift. Class and subject teachers: their sections |
| `timetables.manage`   | Drafts, period plans, weekly lessons, availability | Yes                      | Assistant head: shift                                             |
| `timetables.publish`  | Review, return, publish, withdraw                  | Yes                      | If delegated                                                      |
| `curriculum.view`     | Approved syllabuses and progress                   | Yes                      | Assistant head, class and subject teachers                        |
| `curriculum.manage`   | Write drafts and new versions                      | Yes                      | If delegated                                                      |
| `curriculum.approve`  | Approve a draft                                    | Yes                      | If delegated                                                      |
| `curriculum.progress` | Record what was taught                             | Yes                      | Subject teachers: their subject and sections                      |
| `planning.view`       | Lesson plans, homework, calendar                   | Yes                      | Assistant head, class and subject teachers                        |
| `planning.manage`     | Write, publish and change them                     | Yes                      | Subject teachers: their subject and sections                      |

`cover.assign` can be limited to a part of the school now. The panel on the overview still needs it for the whole school.

- **Writing for a shift, a period plan or the rules** needs a scope that covers all of it. A period plan or the school rules reach further than one section.
- **A teacher** always sees the own lessons, also those covered for someone else. Of other sections only those they teach or look after. The own subject does not open another subject of the same section for changes.
- **Drafts** of routines and syllabuses are only shown to people who can work on them. A colleague's draft of a lesson plan is not shown to other teachers.
- **A conflict with something the caller may not see** says that the teacher or room is taken, and not by which section, subject or person. Totals, suggestions, filters and the reasons for a refusal follow the same rule. Outside the caller's part the answer is 404.
- **Why a teacher is not available** is only shown to those who manage availability. Lists of possible substitutes name only teachers who are free, and never why others are not. Whether someone is free is checked across the whole school, or they could be sent to two classes. The number of lessons, whether they teach the subject, and the order of the list count only sections the caller may see.
- **Students and guardians** get none of these permissions. `/me/students/{studentId}/routine` and `/homework` answer for the own record or a verified child, and only what is published.
- Who may review a draft can be limited further by the school: `separateReviewer` refuses the person who changed it last.

### Teaching and attendance

Each is checked on its own. The name of a role never opens anything.

| Permission                       | Allows                                   | Administrator, principal | Others                                                                                          |
| -------------------------------- | ---------------------------------------- | ------------------------ | ----------------------------------------------------------------------------------------------- |
| `attendance.view`                | Read registers                           | Yes                      | Assistant head: shift. Class teacher: section. Subject teacher: their subject in their sections |
| `attendance.record`              | Mark, and save a draft                   | Yes                      | Class and subject teachers, as above                                                            |
| `attendance.submit`              | Make a register official                 | Yes                      | Class and subject teachers, as above                                                            |
| `attendance.report`              | The figures of a day, for the office     | Yes                      | Assistant head: shift                                                                           |
| `attendance.export`              | Download them                            | Yes                      | Assistant head: shift                                                                           |
| `attendance_corrections.request` | Ask for a change to a submitted register | Yes                      | Class and subject teachers, as above                                                            |
| `attendance_corrections.decide`  | Approve or refuse                        | Yes                      | Assistant head: shift                                                                           |
| `classroom.record`               | Write down what was taught               | Yes                      | Class and subject teachers, as above                                                            |

- **Three ways to a lesson.** The role covers the section or the subject in it. Or the published routine and the current subject plan both name the person. Or the person covers this one lesson, on its date only. When the plan, the cover or the role ends, the next request answers 404. That holds for a draft they had begun as well: a substitute whose substitution was cancelled can neither read nor submit it, and nobody else can submit it for a lesson that does not take place.
- **Class teacher and subject teacher.** A class teacher sees the attendance of the whole school day of the section. A subject teacher sees the lessons of the own subject.
- **A decision needs more than the permission.** The policy for corrections names the roles that may ask and the roles that may decide. Nobody decides about their own request.
- **Late submissions.** After the days the policy allows, only someone who may decide corrections can still submit.
- **Homework follow-up** needs `planning.manage` for the subject and section. Others see the work, not the students.
- **Guardians** are told about an absence, or about its correction, only while their link to that child is verified, their account is not suspended and they hold the guardian role. Another child of the same guardian does not count.
- **Reading and reporting are apart.** Someone who was only given `attendance.view` can open registers, and gets no page for the office.

### Discipline and student support

| Permission                | Allows                                                                   | Administrator, principal            | Others                                                                                        |
| ------------------------- | ------------------------------------------------------------------------ | ----------------------------------- | --------------------------------------------------------------------------------------------- |
| `discipline.view`         | Read cases                                                               | Yes                                 | Assistant head: shift. Class teacher: section. Subject teacher: cases they reported or review |
| `discipline.report`       | Report an incident                                                       | Yes, in classes they teach          | Class and subject teachers, and a substitute in the covered lesson on its day                 |
| `discipline.assign_tasks` | Give, move or cancel corrective work                                     | Yes                                 | Assistant head, class and subject teachers                                                    |
| `discipline.verify`       | Say whether work is completed                                            | Yes                                 | The same                                                                                      |
| `discipline.manage`       | Read all of a case, reviews, support, messages, decide about corrections | Yes                                 | Assistant head: shift. Class teacher: section                                                 |
| `discipline.escalate`     | Pass a case on to the next level                                         | Yes                                 | Assistant head, class and subject teachers                                                    |
| `discipline.meetings`     | Ask for, schedule and record meetings                                    | Yes                                 | Assistant head, class teacher                                                                 |
| `discipline.resolve`      | Resolve a case at the own level                                          | Yes                                 | Assistant head, class and subject teachers                                                    |
| `discipline.export`       | Reports page and download                                                | Yes                                 | Assistant head: shift                                                                         |
| `discipline.clearance`    | Clearance reviews                                                        | Yes                                 | Assistant head may review. The policy names who decides                                       |
| `discipline.override`     | Leave a level out, or clear against the usual decision                   | Yes, when the policy names the role | Nobody. It cannot be delegated for a part of the school                                       |
| `discipline.acknowledge`  | Answer messages and meetings                                             |                                     | Guardians, for verified children                                                              |

- **The permission is never enough.** Every step also asks for the scope, the level of the case, the role the policy names for that level, the state and the version of the record.
- **Limited reading.** A subject teacher follows the incident and the corrective work of an own report. Internal notes, support, messages to guardians and meetings are left out of the answer, not only of the screen (`limited: true`).
- **A second person** decides about a correction, never the one who asked.
- **Guardians** get what was sent to them, if they were verified when it was sent and are verified now. Each child is checked on its own. When a link ends, messages, meetings and notifications about that child are gone with the next request.
- **Notifications** say that a case waits. They never name the student.
- **Global search** finds pages, never cases or students.

### Examinations

| Permission                   | Allows                                                           | Administrator, principal                 | Others                                                                      |
| ---------------------------- | ---------------------------------------------------------------- | ---------------------------------------- | --------------------------------------------------------------------------- |
| `exams.view`                 | Overview and published schedules                                 | Yes                                      | Controller, assistant head: shift, class and subject teachers: own sections |
| `exams.manage`               | Kinds of examinations, set-up, schedule drafts, who enters marks | Yes                                      | Controller                                                                  |
| `exams.publish`              | Publish a schedule, cancel an examination                        | Yes                                      | Controller                                                                  |
| `marks.enter`                | Fill in a register, only as the teacher named in it              | Yes, when named                          | Class and subject teachers, when named                                      |
| `marks.verify`               | Check marks, send them back, propose an adjustment               | Yes                                      | Controller                                                                  |
| `marks.approve`              | Approve marks, decide about adjustments                          | Yes, when the policy names the role      | Assistant head: shift, when the policy names the role                       |
| `results.view`               | Result sheets and marksheets                                     | Yes                                      | Controller, assistant head: shift, class teacher: section, once published   |
| `results.publish`            | Publish results                                                  | Yes                                      | Controller                                                                  |
| `results.export`             | Download as CSV                                                  | Yes                                      | Controller                                                                  |
| `result_corrections.request` | Ask for a change of a published mark                             | Yes, when the policy names the role      | Class and subject teachers, when the policy names the role                  |
| `result_corrections.decide`  | Decide about it                                                  | Yes, in the order of the approval policy | Nobody                                                                      |
| `seating.manage`             | Seating plans                                                    | Yes                                      | Controller                                                                  |
| `invigilation.manage`        | Give, replace, cancel and publish duties                         | Yes                                      | Controller                                                                  |
| `invigilation.own`           | See own published duties                                         | Yes                                      | Class and subject teachers                                                  |
| `admit_cards.manage`         | Issue and print admit cards                                      | Yes                                      | Controller                                                                  |
| `questions.manage`           | The question bank of a subject                                   | Yes                                      | Controller, subject teacher: own subjects                                   |
| `papers.manage`              | Write question papers                                            | Yes                                      | Controller, subject teacher: own subjects                                   |
| `papers.review`              | Review, lock and open every paper                                | Yes                                      | Controller                                                                  |

- **Four eyes.** Whoever handed marks in can neither check nor approve them, whoever checked them cannot approve them, whoever approved marks does not publish the results, whoever proposed an adjustment does not decide about it, and whoever asked for a correction does not decide about that. One person with two roles does not get past this.
- **Being named.** A teacher sees only registers that name them. Teaching the subject is not enough.
- **Question papers** are for their author and the reviewers. A colleague of the same subject gets 404, as if the paper did not exist. An answer key comes only when it is asked for, and every opening is written down with the person and the time.
- **Questions that move.** When the controller moves a question to another subject or class, its teachers see only the revisions written there. The old ones stay with those who reach the old subject. An open paper leaves out a question that went to a subject its author does not reach. A paper that was handed in keeps its fixed revisions.
- **Families** read `/me/results` and `/me/children/{studentId}/results`: the newest published version, for verified children only. Nothing about marks in progress, adjustments or the people involved.
- **Notifications** say that something waits. They never carry a mark, a child's name or a word of a question. **Global search** finds pages, never papers or students.

### Finance

| Permission          | Allows                                                           | Administrator, principal | Accounts officer |
| ------------------- | ---------------------------------------------------------------- | ------------------------ | ---------------- |
| `finance.view`      | Every page of the office, invoices, payments, ledger and reports | Yes                      | Yes              |
| `finance.configure` | Kinds of fees and fee structures                                 | Yes                      | Yes              |
| `finance.bill`      | Issue and cancel invoices, queue and send reminders              | Yes                      | Yes              |
| `finance.collect`   | Take payments, pay approved refunds out                          | Yes                      | Yes              |
| `finance.adjust`    | Ask for a discount, scholarship, correction or refund            | Yes                      | Yes              |
| `finance.approve`   | Decide about them, reverse a concession                          | Yes                      | No               |
| `finance.account`   | Income and expenses, journal entries, reversals, new accounts    | Yes                      | Yes              |
| `finance.reconcile` | Statements of providers, settling exceptions                     | Yes                      | Yes              |
| `finance.export`    | Download as CSV                                                  | Yes                      | Yes              |

- **Four eyes.** Nobody decides about their own request, not even the principal. The API checks the person, not the role.
- **Nobody else** has any of these: teachers, heads of a shift, the controller, students and guardians get 403.
- **Families** reach only `/me/fees` and `/me/children/{studentId}/fees`. A student reads. A guardian with a verified link can also start a simulated payment. Neither can change an invoice, a receipt or the ledger.
- **A link that ended** closes the fees, the payments and the receipts at the next request, also when an earlier request is sent again.
- **Payments of others.** One guardian does not see an online payment that another guardian started. Both see the receipt.
- **Reasons and notes** of staff never reach a family. An invoice shows what was taken off, not why.

### Inventory, purchasing and the shop

| Permission            | Allows                                                               | Administrator, principal | Inventory officer | Buyer | Cashier |
| --------------------- | -------------------------------------------------------------------- | ------------------------ | ----------------- | ----- | ------- |
| `inventory.view`      | Items, stock, movements and the value of the stock                   | Yes                      | Yes               | Yes   | No      |
| `inventory.manage`    | Items and lists, hand out, move, count, ask for a correction         | Yes                      | Yes               | No    | No      |
| `inventory.approve`   | Decide about corrections of the stock                                | Yes                      | No                | No    | No      |
| `procurement.view`    | Requests, prices, orders, deliveries, invoices, suppliers            | Yes                      | Yes               | Yes   | No      |
| `procurement.request` | Ask for goods                                                        | Yes                      | Yes               | Yes   | No      |
| `procurement.manage`  | Suppliers, prices, orders, invoices as they arrive                   | Yes                      | Yes               | Yes   | No      |
| `procurement.receive` | Receive goods, ask to send goods back                                | Yes                      | Yes               | No    | No      |
| `procurement.approve` | Decide about requests, choices, orders, invoices and goods sent back | Yes                      | No                | No    | No      |
| `suppliers.payment`   | See and change the bank details of suppliers                         | Yes                      | No                | No    | No      |
| `store.sell`          | Sell, and see the own sales                                          | Yes                      | Yes               | No    | Yes     |
| `store.authorize`     | Larger discounts, decide about refunds                               | Yes                      | No                | No    | No      |
| `store.report`        | All sales of the shop, and its reports                               | Yes                      | Yes               | No    | No      |

**The accountant** has none of these and keeps the permissions of finance: `finance.view` reads purchases, suppliers and reports, `finance.account` pays an approved invoice, asks to correct what is owed and sees bank details, `finance.approve` decides about such a correction.

- **Four eyes, by person.** Nobody decides about their own request, choice, order, invoice, correction or refund, whatever their role. The answer is 422 with `decision: self`.
- **Approving and paying are two people.** Whoever approved an invoice cannot pay it (`self_payment`), also when one person holds both permissions.
- **A cashier** sees only the own sales. Another one answers 404. Up to 10% discount needs nobody else; more needs `store.authorize`, and every discount needs a reason.
- **Looking for a student** at the counter answers with name, ID and section, from two letters on. No guardian, no fees, no address.
- **Cost and ledger entries** of a sale are left out for people who may not see them.
- **Every check is in the handler.** `steps` and `mayDecide` in an answer only help the page to leave a button out.
- **Teachers, students, guardians** and every other role get 403. An ID of another school answers 404, like one that does not exist.

### Staff and payroll

| Permission                | Allows                                                | Administrator, principal | HR officer | Accounts officer | Other staff |
| ------------------------- | ----------------------------------------------------- | ------------------------ | ---------- | ---------------- | ----------- |
| `staff.self`              | Their own duty, attendance, leave, tasks and payslips | Yes                      | Yes        | Yes              | Yes         |
| `employees.view`          | Directory, details, contacts, duties                  | Yes                      | Yes        | No               | No          |
| `employees.manage`        | Change details, schedules, duties and tasks           | Yes                      | Yes        | No               | No          |
| `staff_attendance.view`   | Reports, corrections, inbox and rules                 | Yes                      | Yes        | No               | No          |
| `staff_attendance.manage` | Held events, simulated events, rules                  | Yes                      | Yes        | No               | No          |
| `staff_attendance.decide` | Decide about corrections                              | Yes                      | Yes        | No               | No          |
| `staff_leave.manage`      | Kinds of leave                                        | Yes                      | Yes        | No               | No          |
| `staff_leave.decide`      | See and decide about leave requests                   | Yes                      | Yes        | No               | No          |
| `salaries.view`           | Salaries and their history                            | Yes                      | Yes        | No               | No          |
| `salaries.manage`         | Set salaries and what they are made of                | Yes                      | Yes        | No               | No          |
| `payroll.prepare`         | Draft, review, submit, publish                        | Yes                      | Yes        | No               | No          |
| `payroll.approve`         | Approve, return, reverse                              | Yes                      | No         | No               | No          |
| `payroll.disburse`        | See net amounts to pay, record and reverse a payout   | Yes                      | No         | Yes              | No          |

- **Three people for one payroll.** Holding all three permissions is not enough: the API compares the persons, so whoever prepared a payroll neither approves it nor pays it out, and whoever approved it does not pay it out.
- **Own record.** Nobody changes their own employment, schedule or salary, reviews their own line, decides about their own request or pays themselves.
- **Salaries** are only in `/hr/employees/{employeeId}/salary`, `/payroll` and the own payslips. The directory, people, search, overview without `payroll.prepare`, notifications and audit records carry no amount. Under `/payroll`, the accounts office gets net amounts, not how they came about.
- **The books and payroll.** `finance.view` alone does not open payroll. Without `payroll.prepare`, `payroll.approve` or `payroll.disburse`, every finance answer is worked out without payroll entries: entries, balances, statement, overview and CSV. Hiding only the lines would not be enough, because a payroll can be about one person and a total gives the rest away. The answer says `payrollIncluded: false`, and the page says it in words.
- **Paying out.** Money leaves an account that salaries were paid from only through somebody who sees all of it. Without one of the three permissions the answer is always the same refusal, `balance_hidden`, so nobody finds the real balance by trying amounts. Every role that pays today has one of them. It matters when a school makes a role that pays suppliers or expenses and must not see salaries: give it an account of its own that no salary is paid from.
- **With one of the three** the ledger is complete. Whoever keeps the books therefore sees what a payroll cost and what was withheld in one sum. For a payroll of one person, that is this person's.
- **`staff.self`** means the person of the session. No address or field takes another person, and a payslip that is not published answers 404, the same as one that does not exist.
- **Students and guardians** have none of these. A parent who also works here has them through the role as staff.
- **The history** names whose record it was only for the full administrator and the principal.
- These checks run in a simulated API. They show the rules and are not the security of a production system.

### Students and guardians

Ownership is separate from the permissions above, and no staff permission is involved.

| Rule                                   | How it works                                                                                                           |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| A student sees one record              | `GET /me/student` takes no ID. It answers from the signed-in membership                                                |
| A guardian sees verified children only | `GET /me/children/{studentId}` answers 404 for every other ID, whether that student exists or not                      |
| A link starts without any access       | It comes from an application, an import or the office, and stays `pending` until a person verifies it                  |
| What counts as proof                   | Seen in person with papers, school records, or a court order. The system never decides from a name, phone, email or ID |
| An existing account                    | Is found only by its exact ID. A different name needs an explanation. Nobody can verify their own account              |
| Ending access                          | Needs a cause and an explanation, and counts from the next request. The last link that ends also ends the role         |
| What they do not see                   | Staff notes, reasons, decisions, documents, and who else asked to be linked                                            |

The portals of Phase 07 add no permission. Every address under `/me` checks ownership in the handler, and the page checks it again. A student cannot change, hide or delete an official record. A guardian writes only three things: an answer to a message or a meeting, a request, and its withdrawal. Requests are answered with `guardians.manage`.

All of these are assumptions for the prototype. The school has to confirm its own rules. An import also needs the permission for the records it adds: `members.manage` for accounts, `academics.manage` for school setup, and those named above for students.

## Modules

A module is a workspace an institution can have: `enabledWorkspaces`. It is open when it is part of what Zerosoft26 agreed with the school **and** the school has not switched it off. `admin` is always open.

| Module         | Rights that go with it                                                                                                                               |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `examinations` | `exams.*`, `marks.*`, `results.*`, `result_corrections.*`, `seating.*`, `invigilation.*`, `admit_cards.*`, `questions.*`, `papers.*`, `ai.questions` |
| `finance`      | `finance.*`                                                                                                                                          |
| `inventory`    | `inventory.*`, `procurement.*`, `suppliers.*`, `store.*`                                                                                             |
| `hr`           | `employees.*`, `staff_attendance.*`, `staff_leave.*`, `salaries.*`, `payroll.*`                                                                      |
| `campus`       | `assets.*`                                                                                                                                           |
| `leadership`   | `leadership.*`                                                                                                                                       |
| `guardian`     | `discipline.acknowledge`                                                                                                                             |
| `hr`, `campus` | `staff.self` stays while one of the two is open. Duty, leave, tasks and payslips need `hr`, own assets need `campus`                                 |

- **For everybody.** An administrator loses the rights of a closed module as well.
- **A role whose workspace is closed gives nothing.** A teacher who is also a guardian keeps the teacher's rights when the guardian portal closes. The role stays in the session and counts again when the module opens.
- **It counts for everybody involved, not only for who asks.** A delegated right rests while the person who delegated it cannot use it. Notices, their recipients, simulated messages and another attempt at them leave out whoever could not open them.
- **Some requests start from no such right.** Fees, results and payslips of one's own, and supplier invoices read by accounts, are refused by their address.
- **Nothing else changes.** Records stay. What one module records in another goes on, for example an asset that came from a delivery.
- The refusal is 403 `forbidden`. Where a request names a student, it can be 404, as for any student somebody may not ask about.

In code: `frontend/src/platform/access/modules.ts` says which right belongs where. The demo applies it in `frontend/src/mocks/data/modules.ts`, where rights, roles and recipients are worked out, and `frontend/src/mocks/rules/modules.ts`. A page without a right of its module calls `requireModule`, a part of a page `useHasModule`, and a menu entry names its `module`.

## Notices and notifications

- A reader receives notices for everyone and for their own groups (students, guardians, staff), from the publication date onwards.
- People with `notices.publish` can list every notice, and scheduled ones are marked. Their notifications follow the same rule as everyone else's.
- Read status belongs to one person at one institution.
- Marking a notification the person never received answers 404 and changes nothing, including the valid IDs in the same request.

## In code

- Reading grants: `frontend/src/platform/access/permissions.ts`
- In a component: `const can = useCan(); can('notices.publish')`. It is true only for the whole institution. Use `reachesShift` where a smaller scope is enough.
- In a page: `await requireSession('approvals.view')`
- Navigation: a rule in `nav-items.ts` names the permission it needs
- For part of the school: `useCanAnywhere`, and the API returns only that part
- Rules used by the demo, standing in for the backend: `frontend/src/mocks/access.ts` and `frontend/src/mocks/rules/access.ts`

## For the backend

- Work out grants on the server and send them with the session, without those of closed modules. Check the module again with every request.
- Scope by record as well: a guardian sees only verified children, a student only the own record, a teacher only the own classes.
- Scope the query itself, not its result. Totals, search, suggestions, exports and error texts must not show that a record outside the scope exists.
- Limit how often the public admission addresses can be called, by network address and by reference. Use the same answer and the same time for a wrong reference and a wrong birthday.
- Verify guardians with a real process. Messages, one-time codes and identity services are not connected.
- Record who approved, declined, published, assigned or delegated, and when. See [Audit records](API_CONTRACTS.md#audit-records).
- Check a grant and save it in one transaction, so two administrators cannot remove each other as the last one.
