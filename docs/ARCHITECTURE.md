# Architecture

## Layers

```
frontend/
  src/
    app/            Routes only. Each page picks a screen and passes it data.
    sections/       One folder for each part of the software.
    shared/         Sign-in, shell, notices and demo tools, used by every section.
    platform/       Tenancy, session, permissions, navigation.
    design-system/  Tokens and components. Knows nothing about schools.
    api/            Contract types, HTTP clients, services, cache keys.
    mocks/          Mock API, access rules and fictional records.
    i18n/           Languages, formats, localised links.
    config/         Environment, demo cookies, preferences.
  messages/         en.json and bn.json, administration/ for /admin,
                    student-records/ for admission and students,
                    and academic-planning/ for routines, syllabus and plans
  scripts/          Performance measurement and the live-build check
  tests/            unit and e2e
backend/            Reserved. Same section names, no code yet.
contracts/          openapi.yaml, the source of all API types
docs/
```

Other paths on this page start from `frontend/`.

Three rules are enforced by ESLint:

- A section may not import from another section, and `shared` may not import from any section.
- `design-system` may not import from sections, shared, platform or API code.
- Only a few named files may import from `mocks`, so mock data cannot leak into screens.

## A request

A component calls a query hook. The hook calls a service, and the service calls the typed client in `src/api/client.ts`. It is an ordinary HTTP request to `/api/v1` in both modes. In mock mode a route on the Next.js server answers it with MSW handlers. In live mode the backend does, and no screen changes.

Errors arrive as one `Problem` shape with a stable `code`. Screens translate the code and never show server text. A 401 on any request leads to the session-expired page.

## Unsaved routines

The routine builder keeps unsaved work in the tab itself (`sessionStorage`), so a reload does not lose it. `frontend/src/platform/session/drafts.ts` holds the rules:

- The key names the school, the person and the routine. Nobody else's work can be opened with it.
- The version it was based on is kept with it. If the server has a newer one, the old work is not brought back, and the page says so.
- Saving, discarding and leaving on purpose remove it. Signing out removes everything, and so does somebody else signing in.
- It ends with the tab. It is a safety net, not a second place to save.

## Demo data

Mock mode keeps synthetic records on the Next.js server, so changes survive a reload and a change of account.

| Topic            | How it works                                                                                                              |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Where            | `.demo-data/<browser>/<school>.json`, ignored by Git. `DEMO_DATA_DIR` moves it                                            |
| Who shares it    | Nobody. Each browser gets a random ID in a cookie, and with it a copy of its own                                          |
| Relationships    | Records point at people and notices by ID. Names are looked up when an answer is built                                    |
| Schools          | One file each, with its own people. Only Farhana Sultana and Nasrin Jahan work at more than one school                    |
| Starting again   | Demo → Reset demo data. A changed format, or a damaged file, also starts again. Copies left alone for 30 days are removed |
| Live mode        | Has none of this. Files named `route.mock.ts` are not routes in a live build, and CI checks the build for demo records    |
| What not to type | Real names or details. The files are plain text, for development only                                                     |

The code is in `src/mocks/data`: `types` (records), `seed` (starting records), `storage` (files), `store` (read, change, reset) and `views` (records into API answers).

## Tenancy

The server resolves the institution before rendering, so the first paint already has the right name, emblem and colours. Four brand colours are written onto `<html>` as CSS variables, and components only use semantic tokens derived from them. Adding a school is a record, not a code change.

- Mock mode picks the school from a demo cookie.
- Live mode asks the backend, forwarding the host and cookies (`src/api/server-client.ts`). The backend decides which institution a host belongs to and must never trust an institution ID sent by the browser.

`themeIssues` checks a palette's contrast. Run it before accepting an institution's colours.

### One person, one school, everywhere

`contextKey` joins the institution and the person. The same value is used in three places:

- **Cache keys** all start with it, and records under any other key are removed when it changes.
- **Requests** carry it as `X-Expected-Context`. If the backend resolves someone else, because another tab signed in or changed school, it answers 409 `context_changed`, does nothing, and the page reloads. The header never selects a tenant and grants nothing.
- **Navigation** is built from the session's membership in that institution.

## Session and access

Today a cookie names a fictional account. Later the backend sets an `HttpOnly`, `Secure`, `SameSite` session cookie, and the browser never sees a token. Nothing about credentials is kept in browser storage.

A session holds the person, their membership in this institution, and separately any Zerosoft26 platform access. Frontend permission checks only hide controls. See [Permissions](PERMISSIONS.md).

## Rendering

The language, institution and session are per request, so every page is rendered on the server on demand. The overview arrives in two steps in one response: a skeleton at once, then the finished page as soon as its records are read. The browser needs no script to show it, and its cache starts out filled.

- A section lists its first records in a `reads.ts` file, and the page passes them to `Prefetched`. A read that fails is left out, and that card loads and reports the problem by itself.
- Dialogs, search and the demo controls are separate downloads. `whenOpened` fetches a dialog's code when it opens, or four seconds after the page loads.

## School administration

- `kit/` holds what every page shares: lists with search and filters, forms in a drawer, archiving, and error texts. A new kind of record needs columns and a form, not a new page design.
- Its texts are in `messages/administration/` and load only on its pages, so other workspaces do not carry them.
- Forms load when they open. The overview does not include them.
- Records point at each other by ID. `frontend/src/mocks/data/links.ts` knows every link, and answers "what uses this" for deleting and archiving.
- Rules both sides need, such as grade boundaries, scopes and import columns, are in `platform/` and are used by the screen and the mock API alike. The API's answer is the one that counts.

## Admission and students

```
Admission (cycle) ── offers ──> class, group, shifts, sections of one year
Application ── for ──> admission + class + shift + campus
     │ enrollment
     v
Person ── account (member, student ID, role) ── Student ── Enrollment ──> section, session, roll
                                                   ├── Guardian link ──> guardian's account, once verified
                                                   ├── Document record, Achievement
                                                   └── made by ── Promotion line
```

- **Nothing is kept twice.** A student's name belongs to the person and the student ID to the account, so the profile and the accounts of Phase 01 always agree. Year, class, group, shift and campus of an enrollment come from its section.
- **Rules** are in `src/mocks/rules` (`admissions`, `enrollment`, `promotion`, `student-imports`) and stand in for the backend. The steps every way into a class shares, such as opening and closing an enrollment, are in `src/mocks/data/lifecycle.ts`.
- **`shared/student-records`** holds what several sections show: the form for a student's details, choosing a document, and the read-only record. The student and guardian sections use it without importing the administration.
- **The public pages** are a section of their own, `public-admission`. They have no session, load none of the administration's code, and keep a half-written form only in the memory of the tab.
- **Texts** for all of this are loaded only on these pages.

## Academic management

```
Shift ── Period plan ── days ── periods
                 │
Section ── Routine version ── entries: weekday + period + subject + teacher + room
   │             │ effectiveFrom … effectiveTo
   │             └── on a date ── Substitute (lesson, date, teacher, reason)
   │
Class + subject + year ── Syllabus version ── chapters ── topics
   │                              │
   ├── Progress lines (section + chapter)
   ├── Lesson plan (section, subject, chapter, date, lesson)
   └── Homework or classwork ── amendments,  belongs to a lesson plan or not
```

- **Nothing is kept twice.** Sections, subjects, teachers, rooms, years and the calendar are those of Phase 01, and students those of Phase 02. Who teaches what is the subject plan. A routine stores only IDs, and an entry never repeats a time: that belongs to the period plan, which cannot change once a published routine uses it.
- **One way to substitute.** The cover assignments of the overview were extended by a date and a reason. Both screens write the same records.
- **`src/mocks/rules/scheduling.ts`** holds the conflicts and suggestions, `src/mocks/data/schedule.ts` turns a week into dates. They stand in for the backend, and the screens never decide on their own: the builder sends the unsaved week to `/timetables/check`.
- **`shared/academic-planning`** holds what administration and teachers both see: week, day and month views, printing, syllabus and plans. `shared/records` holds the lists and forms that were in the administration's kit.
- **The builder** keeps its steps in a reducer without any screen (`builder/board.ts`), so undo, redo, swapping and comparing are tested on their own. Dragging is one of three ways; every step also works with click and keyboard.

For a future PostgreSQL schema: `period_template`, `period`, `availability`, `weekly_need`, `timetable`, `timetable_entry`, `cover_assignment`, `curriculum`, `chapter`, `topic`, `progress_line`, `lesson_plan`, `homework`, `homework_amendment`, each with `institution_id`. An exclusion constraint on section and date range prevents two versions in force. Teachers and rooms across sections need a check in the same transaction with a lock for the year, because times come from another table. No database exists yet.

## Teaching and attendance

```
Published routine ── on a date ── Lesson ── Register ── entries (student, status, minutes, left at)
        │                           │           ├── policy revision it was taken by
        │                           │           ├── events: started, submitted, corrected
        │                           │           └── Correction ── changes, reason, decision
        │                           └── Lesson record ── chapter, topics, what was taught
Homework (Phase 03) ── follow-up ── student marks
```

- **Lessons are not saved.** They follow from the routine, as in Phase 03. A register or a lesson record is saved only once somebody writes it, under the ID of the lesson.
- **Nothing is kept twice.** Students come from the enrollments, plans and homework from Phase 03, times from the period plan. Dashboard, class, classroom and reports count the same registers.
- **Rules** are in `src/mocks/rules/attendance.ts` (counting) and `src/mocks/data/registers.ts` (steps, access, corrections). They stand in for the backend.
- **`shared/attendance`** holds taking, reading, correcting and reporting, for teachers and the office. **`shared/teaching`** holds reads and the homework follow-up. The pages of a teacher are in `sections/teacher`.
- **Unsaved marks** use the drafts of Phase 03: for one person at one school, in the memory of the tab, tied to the version they began with.
- **The figures on `/admin`** are still the prepared ones of Phase 00. `/admin/attendance` counts registers. A backend serves both from the registers.

For a future PostgreSQL schema: `attendance_session` (unique on lesson and date), `attendance_entry`, `attendance_event`, `attendance_correction`, `correction_change`, `lesson_record`, `homework_follow_up`, each with `institution_id`. Submitting and approving need one transaction, with a unique key for the submission and for each notice of guardian, student and date.

## Discipline and student support

```
Incident ── opens ── Case (level 1 to 4, open or resolved, review date)
   │                   ├── Corrective task ── lesson for the review ── verifications (never changed)
   └── corrections     ├── Support ── result
       (first words    ├── Message to guardians ── acknowledgements
        stay)          ├── Meeting ── requested, scheduled, confirmed, held
                       ├── Resolution 1, 2 … ── opened again
                       └── Events ── the history
Student ── active warning, clearance: worked out from the cases, with the policy in force
```

- **Two counts that mean different things.** The policy of Phase 01 counted incidents within some days and suggested a step. It works as before and decides nothing. The four levels are a new, optional part of the same versioned policy (`warnings`). A school whose policy has none cannot report yet, and older versions stay valid.
- **The warning is not saved.** It is the highest level among open cases, and those resolved within the days the policy names. The number of incidents only grows.
- **The class for a review** follows from the published routine and the calendar, asked again on every request. If that lesson is cancelled, falls on a day off or left the routine, the next lesson of the subject takes its place.
- **Rules** are in `src/mocks/data/discipline.ts`, figures and clearance in `src/mocks/data/discipline-reports.ts`. They stand in for the backend. The API says which steps are possible (`may`), and screens show only those.
- **`shared/discipline`** holds the pages for teachers, the office and leadership. The page for guardians is in `sections/guardian`.

For a future PostgreSQL schema: `discipline_incident`, `discipline_case`, `corrective_task`, `task_verification`, `case_event`, `intervention`, `guardian_contact`, `contact_acknowledgement`, `guardian_meeting`, `case_resolution`, `incident_correction`, `clearance_step`, `sent_request`, each with `institution_id`. Events, verifications and resolutions only ever get new rows; the database user may not change or delete them. Unique keys: the submission key for each institution, one open task and one waiting message for a case, one step to a level each time a case is opened, one notice for each guardian and message. Every step needs one transaction with a lock on the case and its audit record.

## Examinations

```
Examination ── policy revision ── subjects ── parts of a paper
   ├── schedule versions ── sittings ── seating versions, duties
   ├── Register (subject and section) ── submissions ── adjustments
   ├── Result versions (copies) ── corrections
   └── Admit cards
Question ── revisions ── pinned in ── Paper ── openings
```

- **`platform/examinations`** holds the calculation. It knows nothing of screens, records or the clock, so the backend can be tested against the same examples.
- **Stages are worked out** from the schedule, the registers and the results. They are not saved, so they cannot disagree with them.
- **Rules** are in `src/mocks/data/exam*.ts` and stand in for the backend. The API says what is possible (`may`), and screens show only that.
- **`shared/examinations`** holds registers, results and papers, which controllers, teachers and leadership share. Set-up, schedule, seating, duties and admit cards are in `sections/examinations`.

For a future PostgreSQL schema, each with `institution_id`: `exam_type`, `exam`, `exam_subject`, `exam_component`, `exam_schedule_version`, `exam_session`, `exam_session_room`, `marks_register`, `marks_submission`, `marks_entry`, `mark_adjustment`, `register_approval`, `exam_result_version`, `exam_result`, `result_correction`, `seating_version`, `seat`, `invigilation_duty`, `admit_card`, `question`, `question_revision`, `question_paper`, `paper_question`, `paper_access`, `exam_event`. Versions, submissions, events and openings only ever get new rows. Marks are `numeric`, never floating point.

| One transaction                          | What it holds                                                                                           |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Handing in marks                         | Lock on the register, the list of students, the marks, the state, the audit record                      |
| Checking, approving, sending back        | Lock on the register, the person compared with everybody before, the state, the audit record            |
| Publishing results                       | Lock on the examination and all its registers, the copy, the states, notices, the audit record          |
| Approving a correction                   | Lock on the correction and the newest version, the new version, notices, the audit record               |
| Publishing a schedule, seating or duties | Lock on the examination and on the rooms and people of those hours, the checks asked again, the version |

Unique keys: one register for an examination, subject and section; one seat for a sitting, room, row and column; one seat for a sitting and student; one submission key for an institution. Rooms and invigilators need an exclusion constraint on the time as well, because two examinations can be published at the same moment. Question papers belong in their own schema with a database role of its own, encrypted where they are kept.

## Student and guardian portals

- Both portals share the pages in `src/shared/portal`. `src/sections/student` and `src/sections/guardian` add only what differs: whose record it is, the first page, and requests.
- Every record of a student is cached under the session **and** the student, so two children never share an entry. Nothing is written to the browser's storage.
- The guardian's frame shows the child selector only for a linked child. The layout checks the link before any page is drawn.
- `FeeSlot` in `src/shared/portal/fee-slot.tsx` shows the fees of the reader or of the chosen child, with `useFamilyFees` and `FeeSummary` of `src/shared/finance`. A note about money is addressed to a guardian **and** a child, so it goes away with the link.
- For a future PostgreSQL schema, one new table with `institution_id`: `guardian_request`, with an append-only `guardian_request_event`.

## Finance

```
Category ── Structure ── Invoice ── lines, adjustments
                            └── allocations ── Payment ── events, receipt ── Refund
Concession ── invoice, or a category for a year
Everything that moves money ── Journal ── lines ── Account
Provider statement ── Settlement ── Exception
```

- **`platform/finance`** holds money and rules: reading and writing taka digit by digit, allocation, states and balance. It knows nothing of screens or records, so the backend can be tested against the same examples.
- **One way into the ledger.** `src/mocks/data/ledger.ts` has the only function that adds an entry. It refuses what does not balance, and the source and its ID name the entry, so the same event is never posted twice.
- **One order for every change** in `src/mocks/handlers/finance-commands.ts`: who asks, the form of the request, may this person see it, was it sent before, is it possible now, the version, and only then the change.
- **Providers** are in `src/mocks/data/provider.ts`. They keep their own record, and a payment is confirmed by asking there. A real provider would take the place of this file on the server and never reach the browser.
- **Sums are worked out** from invoices, allocations and the ledger. None is saved, so a dashboard cannot disagree with the list it leads to.
- **`shared/finance`** holds what the office, leadership and families share. The rest is in `sections/finance`.

**For Phase 09 and Phase 10.** `platform/finance/ledger-boundary.ts` names the way in for goods, suppliers and the shop, and for salaries: a balanced posting with its source, such as `supplier_payment` or `payroll`, and the ID of the record there. Accounts 2000 and 2010 are ready for them. Handing over the same payment twice gives back the first entry. Those phases keep their own records and approvals.

For a future PostgreSQL schema, each with `institution_id`: `fee_category`, `fee_structure`, `fee_structure_item`, `invoice`, `invoice_line`, `invoice_adjustment`, `payment`, `payment_allocation`, `payment_event`, `receipt`, `concession`, `refund`, `fee_reminder`, `ledger_account`, `journal`, `journal_line`, `money_entry`, `settlement`, `settlement_line`, `finance_exception`, `sent_request`. Amounts are `bigint` in poisha. The database user may only add to journals, their lines, receipts and events. A deferred constraint checks that every journal balances.

| One transaction        | What it holds                                                                              |
| ---------------------- | ------------------------------------------------------------------------------------------ |
| Issuing invoices       | Unique charge for each student, the invoices, the ledger entries, the audit record         |
| Confirming a payment   | Lock on the payment and its invoices, allocation, receipt number, ledger entry, event      |
| Approving a concession | Lock on the request and the invoice, the person compared, the adjustment, the ledger entry |
| Paying a refund out    | Lock on the refund and the payment, what is left to refund, the ledger entry               |
| Settling a statement   | Lock on the payments of that provider, the lines, the exceptions, the ledger entry         |

Unique keys: one charge for a student, category and period; one receipt for a payment; one transaction number for a provider; one entry for a source and its ID; one reversal for an entry; one submission key for a person.

## Inventory, purchasing and the shop

- **`platform/inventory`** holds the arithmetic without records or screens: `costing` (lots, shares of a value, discounts) and `rules` (what a next step may be). `asset-boundary` names what the asset register of Phase 11 may read.
- **`mocks/data/stock`, `procurement`, `stock-work`** are the operations. A handler checks who asks and calls one of them. The demo records go through the same operations, so figures and ledger agree from the first day.
- **One way into the ledger.** Every operation hands a finished posting to `ledger-boundary`. No file of this phase writes a journal row, and a unit test reads the code to make sure.
- **All or nothing.** An operation runs on a copy of the records and is saved only if it ends without a refusal. Stock, papers, ledger and audit are never half done.
- **`sections/inventory`** holds the pages once, for three workspaces. `paths.ts` knows the address of a paper in each.
- **The counter** keeps the cart in the browser and sends items, quantities and the prices it showed. The API prices, checks and books. Each customer starts with a new submission key, so pressing twice sells once and two equal sales stay two.
- **A scanner** types like a keyboard: the code and Enter. No driver and no hardware is involved.

For a future PostgreSQL schema, each with `institution_id`: `stock_item`, `stock_category`, `stock_unit`, `stock_location`, `stock_lot`, `stock_movement`, `stock_movement_lot`, `stock_issue`, `stock_transfer`, `stock_count`, `stock_adjustment`, `supplier`, `supplier_payment_information`, `requisition`, `quotation_request`, `quotation`, `purchase_order`, `goods_received`, `purchase_return`, `supplier_invoice`, `supplier_payment`, `payable_adjustment`, `store_sale`, `store_sale_lot`, `store_return`, and lines where a paper has them. The database user may only add to movements.

| One transaction        | What it holds                                                                                   |
| ---------------------- | ----------------------------------------------------------------------------------------------- |
| Receiving goods        | Lock on the order lines, the delivery, new lots without value, movements                        |
| Approving an invoice   | Lock on the order lines and the lots, the person compared, cost of the lots, the ledger entry   |
| Paying a supplier      | Lock on the invoice, the person compared with the approver, the balance, the payment, the entry |
| Selling                | Lock on the lots in their order, price and discount, the sale, movements, receipt, both entries |
| Approving a refund     | Lock on the sale, what is left to bring back, original cost of the lots, both entries           |
| Approving a correction | Lock on the lots, the person compared, movements, the ledger entry                              |

## Staff, payroll and the staff portal

```
Account (people) ── Employment details ── Schedules, by date
      │
      ├── Device events ── workday ── status, hours ── Correction
      ├── Leave request ── workday
      └── Salary, by month ── Payroll line ── Payroll ── approved copy ── Journal (accrual)
                                                              └── Payout ── Journal (payout)
```

- **One register of people.** An employee is the account that Phase 01 already keeps. HR adds employment details beside it, under the same ID. Name, ID, position and department stay in the account, so timetables, classes and roles never point to a second person.
- **`platform/staff`** holds the rules as pure functions: `attendance.ts` counts a workday, `payroll.ts` works out a line. They know nothing of screens or records.
- **A workday** carries the date its duty starts on, in Asia/Dhaka. A duty that ends at or before its start ends on the next date and still belongs to the first one. A punch up to four hours before a duty belongs to it.
- **Hours come only from pairs**: an arrival and its own departure. A missing punch gives the day the status `incomplete` and adds no minutes. Nothing is ever filled in. A correction adds its punches beside those of the device, marked as coming from a person.
- **Nothing is saved twice.** Statuses, hours, leave balances and what is still to pay are worked out from the records at every request. An approved payroll is the one exception: it keeps a full copy of its lines, so that later changes never reach it.
- **Payroll and ledger.** `src/mocks/data/payroll.ts` uses `postFromOutside` of Phase 08 and never touches a journal itself. It compares the content before it posts: the same source with other amounts is refused, not ignored.
- **Who reads payroll in the books** is decided in one place, `booksFor` in `src/mocks/data/ledger-access.ts`. It takes payroll entries out before anything is counted, so no total can give them away. Every finance answer that counts the ledger starts from it. A backend does the same with a row policy on the journal, not with a filter in each query.
- **Who may take money out** is decided beside it, by `cannotTake`. It answers `balance_hidden` before it looks at the amount, and otherwise compares the amount with the whole ledger. A new way of paying has to ask it. A payment to a supplier and a refund of the shop ask `balanceHidden` first, because they count the money together with the goods.
- **`shared/staff`** and **`shared/my-work`** hold what several workspaces open: calendars, a payroll, a payslip, and the staff portal. The rest is in `sections/hr`, and the payout in `sections/finance`.
- **The staff portal** is one folder, `[workspace]/my-work`, that answers in every workspace of staff. The API reads only from the session whose record it is; no address names a person.

### From a fingerprint device to a workday, later

```
Device ── trusted adapter ── signed event ── API: check, replay protection ── inbox ── workday
```

Today only the inbox and what follows exist, with events the HR office makes up on a page that says so. An event holds: event ID, school, device, employee reference, time, direction where known, time sent, time received and what became of it. **There are no fingerprints, no templates and no device credentials anywhere, and no field for them.** Comparing fingerprints stays inside the device.

The backend still has to build: authentication of each device or adapter with its own key and a way to withdraw it, signatures, a window against replays, a unique key for school, device and event, clock synchronisation and an alarm when a clock drifts, a queue for devices that were offline, a written purpose and period of keeping for punches, and a decision of the school about consent. The rules here (duplicate, unknown, wrong clock) are an example, not a security control.

### For the backend

Tables: `employment`, `duty_schedule`, `duty_day`, `staff_task`, `device`, `device_event`, `attendance_correction`, `staff_leave_type`, `staff_leave`, `staff_policy`, `pay_component`, `salary`, `salary_line`, `payroll_run`, `payroll_line`, `payroll_approval`, `payroll_payout`, `payroll_payout_line`. Every table carries the school. Salaries and payroll belong in a schema of their own, with a database role that no other module uses, and reading them is worth a log entry.

| One transaction       | What it holds                                                                             |
| --------------------- | ----------------------------------------------------------------------------------------- |
| Receiving an event    | Unique key for the event, the event, what became of it                                    |
| Deciding a correction | Lock on the request, the day compared with the one that was shown, the punches, the audit |
| Approving a payroll   | Lock on the payroll, persons compared, the copy of the lines, the accrual entry           |
| Recording a payout    | Lock on the payroll and the money account, what is left for each person, the entry        |
| Reversing either      | Lock, the opposite entry, the state                                                       |

Unique keys: one live payroll line for a person and month; one entry for a source and its ID; one payroll component name for a school.

## Boundaries prepared for the backend

| Concern           | Where it connects                                                                       |
| ----------------- | --------------------------------------------------------------------------------------- |
| Authentication    | `/auth/*` and `/session` in the contract; `platform/session`                            |
| Tenant isolation  | `/institution`; the backend scopes every query by the resolved tenant                   |
| Authorisation     | 403 with code `forbidden`; the backend decides                                          |
| Audit logging     | The backend writes records with each change; `/audit` lists them                        |
| Files             | Not started. Plan: private storage with short-lived links                               |
| Guardian identity | `POST /guardian-links/{linkId}/verification` records a decision a person made           |
| Messages          | None leaves the app. Guardians read about an absence, a message or a meeting in the app |

## Conventions

- Files use `kebab-case`, components `PascalCase`, hooks `use-*`.
- Money, dates and numbers are formatted with `useFormat`, never by hand.
- Every visible string is in both message files. A test compares them.
- Comments explain why, not what.
