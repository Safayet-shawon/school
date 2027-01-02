# Phase log

## Phase 15: Final hardening

Status: **on `phase/15-final-hardening`, from `main` at `0647fa7`. Waiting for review.** Not merged, not deployed.

Fixes for an independent audit: signing out, passwords in memory, a strict Content Security Policy, layout shift and large text on phones. The contract is unchanged. Changes, figures and what the backend has to do are in [their own document](PHASE_15_HARDENING.md).

## Phase 15: Final integration, checks and handoff

Status: **merged** into `main` at `0647fa7`. Not deployed.

- The gap of Phase 14 is closed: a module that is switched off is refused by the API, its pages and the portals, not only left out of the menu.
- The app can be installed. It stores one page that says there is no connection, and never a record.
- The contract is 0.17.1. Only its description changed.

What is ready, what is simulated, the limits and the results of the checks are in [the handoff](PHASE_15_HANDOFF.md).

## Phase 13: Leadership, analytics, central approvals and communications

Status: **approved and merged** into `main` at `0154e9e`. Not deployed. What it does, its rules and its limits are in [its own document](PHASE_13_LEADERSHIP.md). Joined with Phase 14 the contract became 0.17.0.

## Phase 09 and Phase 10 together

Status: **approved and merged** into `main` at `d0e7806` and `ac7eab0`. Not deployed. They were joined on `phase/10-hr-payroll-staff`, with `origin/phase/09-inventory-procurement-pos` at `4215633` merged into Phase 10 at `26601d5`.

### How the conflicts were resolved

28 files had conflicts, and both sides were kept in every one of them. The table also names files that git joined by itself and that were read again. A script then compared both branches with the result: every line either phase had added is still there, except the ones changed on purpose below.

| Files                                                      | Resolution                                                                                        |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `contracts/openapi.yaml`, `src/api/schema.gen.ts`          | Both sets of paths, schemas and permissions, version 0.13.0. The types are generated, not merged  |
| `mocks/data/{seed,types,names,audit}.ts`, `handlers.ts`    | Both kinds of records. Goods are added first, then staff, on the finance records of Phase 08      |
| `mocks/access.ts`, `permission-groups.ts`                  | All permissions and roles                                                                         |
| `ledger-boundary.ts`, `mocks/fixtures/finance.ts`          | All accounts and sources, one way in for each phase, one ledger                                   |
| `nav-items.ts`, `workspaces.ts`, `notification-center.tsx` | Menus and notifications of both                                                                   |
| `i18n/*`, `messages/*`, `use-error-text.ts`                | Words of both in both languages. Each phase keeps its problem words on its own pages              |
| Tests and documents                                        | All tests of both. Lists that name every role, permission or page now hold those of both, in full |

**Five things that would have gone wrong without any conflict marker:**

- **Both had used `datasetVersion` 12.** A browser with old demo records of one phase would have kept them. It is 13 now.
- **Both had numbered payments `SPY-`.** Supplier payments and salary payouts would have shared one series, and a gap in it would tell a reader of supplier payments when salaries were paid. Payouts are now `PYO-`.
- **Both had given the same step in `shared/finance/parts.tsx` the same option under two names.** There is one now, `errors`.
- **Buyer and cashier are new roles in Phase 09.** They work here like everybody else, so they also get their own staff portal, `staff.self`.
- **Two more ways to pay came with Phase 09.** They follow the rule below from the start.

### Payments no longer tell a hidden balance

Until now, somebody without a payroll permission could try amounts until `not_enough_money` stopped, and so find out what the salaries had taken. Now money leaves an account that salaries were paid from only through somebody who sees all of it. Everybody else gets one answer for every amount, `balance_hidden`. The check of the real balance is unchanged for those who pay. The rule and the six requests it covers are in [API contracts](API_CONTRACTS.md).

### Tests for both

- `combined-acceptance.test.ts`: a purchase, its payment, sales, a return, a payroll and its payout in one school, with the ledger, the statement and the stock compared after each stage. Also repeated requests, one account that both draw on, privacy, other schools, menus, and the new rule before and after a payout.
- `combined.spec.ts`: the same way through the pages, the new refusal, both workspaces one after the other, and six pages on every width in both languages.
- `browsers.spec.ts` has one more test about the shop and the payroll, for Chromium, Firefox and WebKit.

Two expectations of older tests changed, both because of a decision above. The cashier's exact list of permissions has `staff.self` in it. The restricted accounts officer of `hr-ledger-privacy.test.ts` pays an expense out of the cash, as before, and is now also tested to be refused at the bank.

### Test results

Run on 29 December 2026 on Windows 10 with the joined code, on a production build at port 3110.

| Check                                        | Result                                                                                             |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Generated types, types, lint, format         | Pass                                                                                               |
| Unit and contract tests                      | 1,782 of 1,782 pass, in two halves                                                                 |
| Live build and `test:live`, demo build       | Pass. No demo data in 385 browser files                                                            |
| New browser tests for both phases, in Chrome | 9 of 9 pass                                                                                        |
| Firefox and WebKit                           | 20 of 21 pass. One fails in WebKit on Windows, see below                                           |
| All browser tests, desktop and phone         | 782 tests. Not finished here when this was committed. The run on GitHub in pull request 10 decides |

- **The one that fails** is dragging a lesson in the routine builder, in WebKit on Windows. It fails there every time. The log of Phase 05 describes the same failure with the code of Phase 04, and that code is not changed here.
- **In a first run** of the unit tests three tests went over their 15 seconds, while other checks ran on the same computer. They passed alone and in the complete run above.

### Known limitations of both together

- **That an account is used for salaries can be noticed**: the refusal itself says that not everything is shown. How much was paid cannot.
- **A role that pays suppliers and must not see salaries** needs an account of its own that no salary is paid from. Which account pays a supplier is fixed to cash or bank for now.
- The limitations of each phase are listed with it below.

## Phase 10: HR, Payroll and Staff Portal

Status: **approved and merged** into `main` at `ac7eab0`. Not deployed. The branch `phase/10-hr-payroll-staff` started from the merge of Phase 08 at `13510fb`. This section describes the phase as it was built, without Phase 09. How the two were joined is described above.

Everything is a frontend on fictional records. No device is connected and no salary is sent.

### Completed

| Part         | What it holds                                                                                       |
| ------------ | --------------------------------------------------------------------------------------------------- |
| Contract     | `/hr`, `/payroll` and `/me/staff`: 47 paths                                                         |
| Records      | Employment, schedules, tasks, device events, corrections, leave, rules, salaries, payrolls, payouts |
| HR office    | 14 pages, from today's exceptions to the guided payroll                                             |
| Approval     | Payroll pages for the principal and the administrator                                               |
| Payout       | Two pages in the accounts office, on the ledger of Phase 08                                         |
| Staff portal | Six pages in every workspace of staff                                                               |

### Decisions

- **No second register.** An employee is the existing account, with employment details beside it.
- **A missing punch is never made up.** The day has no hours until a correction is approved.
- **Three persons for one payroll**: prepared, approved, paid. Persons are compared, not roles.
- **Deductions are suggested, then decided.** Nothing is taken without a name and a decision.
- **Approval copies.** An approved payroll no longer reads attendance, leave, salaries or rules.
- **Owed is not paid.** Approval posts the accrual. Only a recorded payout touches cash or bank.
- **The accounts office sees net amounts**, not base pay, allowances or attendance.
- **One portal, many workspaces.** A teacher, an accountant and a store keeper find their own work at the same place.

### Assumptions to confirm with the school

- 10 minutes until late, a clock may be 10 minutes off, 45 days to ask for a correction, base ÷ 30 for a day, no deduction for late arrivals
- The kinds of leave and their yearly days
- The names of allowances and the provident fund
- That the principal approves and the accounts office pays

### Shared files changed

All of it is added beside what was there.

| File                                                                 | Change                                                                                              |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `contracts/openapi.yaml`, `src/api/{schema.gen,types,query-keys}.ts` | New paths, schemas and keys. After a merge, generate `schema.gen.ts` again                          |
| `platform/finance/ledger-boundary.ts`, `mocks/fixtures/finance.ts`   | Accounts 2020 and 5300                                                                              |
| `mocks/access.ts`, `access/permission-groups.ts`                     | 13 permissions and two groups                                                                       |
| `mocks/{handlers,data/types,data/seed,data/names,data/audit}.ts`     | Records, handlers and names of resources                                                            |
| `platform/navigation/{nav-items,workspaces}.ts`                      | Menus of HR, payroll and own work. `hr` is ready                                                    |
| `i18n/{request.ts,types.d.ts}`, `[locale]/layout.tsx`, `messages/*`  | The words of `Hr`, menu labels, names of permissions and fields                                     |
| `shared/forms/use-error-text.ts`, `shared/records/form-drawer.tsx`   | Look into `Hr.errors` first, which exists only on the pages of this phase                           |
| `shared/forms/fields.tsx`                                            | A date can be optional                                                                              |
| `shared/finance/parts.tsx`                                           | A step can bring its own problem words                                                              |
| `shared/shell/notification-center.tsx`                               | Notifications about staff matters                                                                   |
| `tests/e2e/dashboard.spec.ts`                                        | Expects the first page of HR in place of its introduction                                           |
| `tests/unit/{access,administration,logic}.test.ts`                   | Lists name the new permissions and pages. The check for excluded modules also reads the words of HR |

### Test results

Of the first delivery, `e736620`. Run on 29 December 2026, Windows 10, Chrome, on a production build at port 3110.

| Check                                    | Result                                                                                         |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Install with a frozen lockfile           | Pass                                                                                           |
| Contract and generated types agree       | Pass                                                                                           |
| Type check, lint, formatting             | Pass                                                                                           |
| Unit and contract tests                  | 1,591 of 1,591 pass                                                                            |
| Production build, and `test:live`        | Pass. No demo data in 337 browser files                                                        |
| Browser tests, desktop and phone         | 666 of 669 in the full run. The other 3 passed when repeated, see below                        |
| Accessibility and width of the new pages | 27 pages, both languages, 1440, 1024, 768, 390 and 360px: no axe violation, no sideways scroll |
| Firefox and WebKit                       | Not run here. They run in CI                                                                   |

**The full browser run was not green.** Three finance tests of Phase 08 waited more than 15 seconds for the page after a payment had started, all at the same moment, with the processor at 100%. The code of that page is unchanged. Without other load the whole finance file passed, 10 of 10, on the same build. The cause was found later, see the corrections below.

**One older test was changed.** `dashboard.spec.ts` expected the introduction "This workspace opens in Phase 10" at `/hr`. That page is what this phase replaces, so the test now expects the first page of HR. No test was removed or skipped.

### Corrections after the independent review

**Payroll could be read through the ledger.** With `finance.view` alone, `/finance/journals?source=payroll` showed the entries of a payroll. For a payroll of one person, those are that person's cost, net pay and deductions. The same amounts could be worked out from balances, the income statement, the overview and two CSV files.

- `booksFor` now takes payroll out of the books for everybody without `payroll.prepare`, `payroll.approve` or `payroll.disburse`, before anything is counted. See [Permissions](PERMISSIONS.md#staff-and-payroll).
- Totals for people with one of these permissions, the entries themselves and the payout did not change.
- `hr-ledger-privacy.test.ts` reads every finance list, report and file as a person without the permission, before and after a payroll of one person is approved, paid and reversed. The answers have to be the same, letter by letter. With the correction switched off, 5 of its 12 tests fail. A browser test checks the four pages in both languages.
- `payrollIncluded` is new in four answers of `contracts/openapi.yaml`. The finance pages for the ledger, the reports and the overview show a note.

**The three failed browser tests** of the first run were reproduced by keeping three processor cores busy. The payment is accepted at once. The next page then waits in the line of the one server process, behind pages that the menu fetches ahead. A profile showed that most of that time goes into Next.js loading the code of pages from disk when they are opened for the first time. The next page took this long in three rounds, each with a new server and three browsers:

| Under full load           | Round 1 | Round 2 | Round 3 |
| ------------------------- | ------- | ------- | ------- |
| Before Phase 10 (13510fb) | 8.6 s   | 6.4 s   | 6.9 s   |
| Phase 10                  | 15.0 s  | 7.8 s   | 7.9 s   |

So the wait is older than this phase, and this phase makes it about a second longer, with more demo records and more code to load. The limit of the test is 15 seconds. The first round was the first start after a build. No limit and no expectation was changed.

**All checks were run again** with the correction, on the same computer.

| Check                                                | Result                                                |
| ---------------------------------------------------- | ----------------------------------------------------- |
| Frozen install, generated types, types, lint, format | Pass                                                  |
| Unit and contract tests                              | 1,603 of 1,603 pass, in two halves, one of them twice |
| Live build and `test:live`                           | Pass. No demo data in 338 browser files               |
| Browser tests, desktop and phone                     | 669 of 670 in the full run. All finance tests passed  |
| Firefox and WebKit                                   | Not run here. They run in CI                          |

- **Unit tests.** In the first run of one half, two tests went over their 15 seconds while the tests of another phase ran on the same computer. That half was run again alone, and all 799 passed.
- **The one failed browser test** is `portal.spec.ts:70`, from Phase 07. The browser gave up loading a page (`ERR_ABORTED`). The test changes the person while the page of the person before is still open. The shell then draws that page again on purpose, and the picture of the failure shows that page without access. This most likely cancelled the load. Repeated ten times, it passed ten times. Neither the test nor the shell was changed in this phase.

### Known limitations

- **The simulated API is not security.** It shows the rules. The backend has to enforce them again.
- **Handing withheld amounts on** to a fund or an office is not included. Account 2020 keeps its balance.
- **No tax, overtime, bonus rules or bank file.** An addition by hand covers a single month.
- **Whoever keeps the books and pays salaries** sees the cost and the withheld sum of each payroll. For a payroll of one person, that is this person's.
- **Money checks gave the hidden balance away** to somebody who tried amounts. This was solved when the two phases were joined, see above.
- **Half days** of leave, breaks inside a duty, and two duties on one day are not modelled.
- **Ending an employment** does not close the account. The school office does that under People.
- **Entries of a payroll** are reversed from the payroll, not from the ledger page.
- **The demo day** is 17 November 2026, so October is the month to prepare.
- All Bangla text needs a native reader's review.

### Questions for the review

- Should a payout be possible before the payslips are published? It is now, once the payroll is approved.
- Should HR see the reason of a leave, or only its kind and dates?

## Phase 09: Inventory, Procurement and POS

Status: **approved and merged** into `main` at `d0e7806`. Not deployed. The branch `phase/09-inventory-procurement-pos` started from the merge of Phase 08 at `13510fb`. This section describes the phase as it was built, without Phase 10.

Everything is a frontend on fictional records. No payment service is connected, no money moves and nothing is sent to a supplier.

### Completed

| Part       | What it holds                                                                                           |
| ---------- | ------------------------------------------------------------------------------------------------------- |
| Contract   | `/inventory`, `/procurement` and `/store`, version 0.11.0                                               |
| Records    | Items, stores, lots, movements, every paper of a purchase, sales and refunds                            |
| Stores     | Overview, catalogue, history, hand out, move, count, corrections, lists                                 |
| Purchases  | Requests, prices, choice, orders, deliveries, three-way matching, goods sent back, suppliers            |
| Counter    | Search, scan, cart, discount, student or other customer, simulated payment, receipt, goods brought back |
| Finance    | Supplier invoices and payments in the workspace of the accountant, reports beside the ledger            |
| Leadership | One list of what waits, and a page for each decision, also for the school administrator                 |

The rules for stock, cost and the ledger are in [API contracts](API_CONTRACTS.md#inventory-purchasing-and-the-shop-the-rules), who may do what in [Permissions](PERMISSIONS.md#inventory-purchasing-and-the-shop), the pages in the [Route map](ROUTE_MAP.md#inventory-purchasing-and-the-shop), and records and transactions in [Architecture](ARCHITECTURE.md#inventory-purchasing-and-the-shop).

### Decisions

| Decision                                                       | Reason                                                         |
| -------------------------------------------------------------- | -------------------------------------------------------------- |
| First in, first out is the only way to work out a cost         | One rule can be checked. Two would need a choice for each item |
| A lot keeps the value of all its pieces, in poisha             | Sums stay exact, and nothing is left when the last piece goes  |
| Accepted goods have no cost and are not for sale               | Before the invoice is approved nobody knows what they cost     |
| Nothing is posted when goods are accepted                      | The debt begins with an approved invoice                       |
| Goods brought back return at the cost that was booked for them | Otherwise a sale and its return would leave a difference       |
| A payment that is not confirmed holds the goods                | They cannot be sold twice, and are not shown as sold           |
| Approving and paying an invoice are two people                 | Separation of duties, also for the principal                   |
| Damaged goods brought back stay an expense                     | They cannot be sold again                                      |
| Goods sent back do not reopen the order                        | A replacement is a new purchase                                |
| The accountant works in the workspace of finance               | Nobody has to learn a second place                             |

### Shared files, for the integration with Phase 10

Every change is an addition of its own, except where it says otherwise.

| File                                                                                | Change                                                                 |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `contracts/openapi.yaml`, `src/api/schema.gen.ts`                                   | Version 0.11.0, new paths, schemas, permissions. Generate types again  |
| `src/platform/finance/ledger-boundary.ts`                                           | More sources and accounts. `payroll` is untouched                      |
| `src/mocks/access.ts`                                                               | 12 permissions, roles `procurement` and `cashier`                      |
| `src/mocks/data/seed.ts`, `types.ts`, `names.ts`, `audit.ts`                        | `datasetVersion` 12, the list `inventory`. Take the higher version + 1 |
| `src/mocks/handlers.ts`, `handlers/people.ts`, `handlers/finance-books.ts`          | New handlers, and names for the new sources                            |
| `src/mocks/fixtures/finance.ts`                                                     | Accounts 1200, 4200, 5200, 5210, 5220                                  |
| `src/platform/navigation/nav-items.ts`, `workspaces.ts`                             | Groups for shop, stock and purchasing. `inventory` is ready            |
| `src/sections/finance/ledger-page.tsx`                                              | Names of the new sources                                               |
| `src/sections/school-administration/access/permission-groups.ts`, `policy-form.tsx` | The new permissions                                                    |
| `src/shared/shell/notification-center.tsx`                                          | Notes about goods that run low open the item                           |
| `src/shared/finance/parts.tsx`, `shared/records/form-drawer.tsx`                    | Other problem words can be given                                       |
| `src/shared/forms/use-error-text.ts`                                                | Looks in the words of inventory first                                  |
| `src/i18n/request.ts`, `types.d.ts`, `src/api/query-keys.ts`                        | `messages/inventory`, and names for its data                           |
| `messages/en.json`, `bn.json`, `administration/*`, `finance/*`                      | Menu, roles, permissions, sources                                      |
| `tests/unit/access.test.ts`, `logic.test.ts`, `tests/e2e/quality.spec.ts`           | New roles, texts and pages. No check was taken away                    |
| `scripts/check-live-build.mjs`                                                      | More demo words a live build must not hold                             |

The payroll door, its account and its rules are as Phase 08 left them.

### Policies the school has to confirm

- Who approves what, and up to which amount
- The discount a cashier may give alone, now 10%
- How long goods are held for a payment that is not confirmed
- How many days goods may be brought back. There is no limit now
- Whether small purchases may skip the comparison of prices
- Prices, reorder levels, departments and budget codes. All are samples
- All Bangla text, which needs a native reader's review

### Test results

Run on Windows with installed Chrome, on port 3109, after the last change of the code.

| Check                                | Result                                             |
| ------------------------------------ | -------------------------------------------------- |
| Install with the frozen lockfile     | passes                                             |
| `api:types`                          | no difference to the committed file                |
| Types, lint, formatting              | clean                                              |
| Unit and integration tests           | 1547 of 1547 pass, 63 files                        |
| Browser tests in Chrome, old and new | 726 of 726 pass                                    |
| Production build, demo and live      | both pass                                          |
| `test:live`                          | 359 browser files, no demo data and no mock routes |
| Firefox and WebKit                   | not run here. They run in CI                       |

The first complete browser run passed 722 of 726. Three failures were a mistake of this phase: the words of the stores reached every page and replaced other messages. They now stay on their own pages, and a unit test watches it. The fourth was a page load that the browser cancelled in `portal.spec.ts`. It passed three times alone and in the second complete run, and its cause was not found.

### Known limitations

- The rules run in the mock API. The backend has to enforce every one of them again, in transactions.
- A pending payment ends only when a person confirms, refuses or cancels it.
- Goods have no serial number and no expiry date.
- An order is printed or saved by the browser and sent by hand.
- There is no tax and no foreign currency.
- An invoice covers one order. Several orders need several invoices.

## Phase 08: Finance and Accounting

Status: **approved and merged with pull request 8** at `13510fb`. On branch `phase/08-finance-accounting`, started from the merge of Phase 06 at `1b05328`. Nothing is deployed. The portals of Phase 07 are merged into the branch and connected.

Everything is a frontend on fictional records. No payment provider is connected and no money moves.

### Completed

| Part        | What it holds                                                                                            |
| ----------- | -------------------------------------------------------------------------------------------------------- |
| Contract    | `/finance`, `/me/fees`, `/me/children/{studentId}/fees` and the simulated payment of a guardian          |
| Records     | Fees, invoices, payments, receipts, concessions, refunds, a double-entry ledger, settlements, exceptions |
| Office      | Dashboard, fee set-up, billing, desk, dues and reminders, requests, books, reconciliation, reports       |
| Leadership  | Discounts and refunds to decide about, also for the school administrator                                 |
| Families    | Fees and receipts for students. Guardians can also pay in the simulation                                 |
| Next phases | One prepared way into the ledger for suppliers and for salaries                                          |

The rules are in [API contracts](API_CONTRACTS.md#finance-the-rules), who may do what in [Permissions](PERMISSIONS.md#finance), the pages in the [Route map](ROUTE_MAP.md#finance), and records and transactions in [Architecture](ARCHITECTURE.md#finance).

### Decisions

| Decision                                                       | Reason                                      |
| -------------------------------------------------------------- | ------------------------------------------- |
| Money is a whole number of poisha everywhere                   | Fractions of a computer are not exact       |
| The state of an invoice is worked out                          | It cannot disagree with what was paid       |
| Only the provider's own record confirms an online payment      | A browser can claim anything                |
| What is on its way counts neither as paid nor as free          | Nobody pays the same twice                  |
| The oldest due date is paid first                              | One rule, shown before the money is taken   |
| Fees are income on the day they are billed                     | The ledger then shows what families owe     |
| A mistake gets a second entry, never a correction of the first | The history stays whole                     |
| A refund says whether the family owes the amount again         | Both happen, and they mean different things |
| Nobody decides about their own request, whatever their role    | Separation of duties                        |
| Families never see the reasons and notes of staff              | They are written for colleagues             |

### Changes to approved parts

- Roles: 9 new permissions. The accounts officer, who could only read notices, now has a workspace.
- The principal and the administrator have a page for approvals in their menus.
- Forms and drawers also look for the problem words of finance, after those of the other modules.
- The demo keeps its records under a new version, so saved demo changes start again once.
- Mock records are copied and saved list by list, when a list is first used. The records of finance would otherwise have doubled the time of every request.
- Older tests expect the new permissions of the accounts officer, "Fees" in the menu of students, and figures where the portals had a placeholder.

### Together with Phase 07

`main` with the portals (`a6f7608`) is merged into this branch, and both parts are connected.

- The first pages of students and guardians show what is due, overdue, paid and billed. The placeholder and its words are gone. `FeeSlot` asks for the chosen child, so another child brings other figures.
- Students have "Fees" in their menu. Guardians find it among the pages of each child, like every other page about a child, and the child selector keeps them on the fees.
- Invoices, payments, receipts and the simulated payment open from there. Only a guardian sees the way to pay.
- A note about money opens the fees of the child it is about.
- The contract is 0.10.0 and holds every path, schema and value of both phases. The demo records have version 11.

**Corrected: notes about money outlived the link of a guardian.** Receipts, refunds and fee reminders were addressed to the guardian alone, so `GET /notifications` still showed amounts and numbers after the link to the child was revoked. They now name the child as well, like the other notes of the portals, and every reading asks whether the link is in force. Records saved with the old address are dropped with the new version of the demo. `tests/unit/finance-notifications.test.ts` holds it for all three kinds.

### Policies the school has to confirm

Every amount, account and rule is a sample.

- Fees, due dates, and which fees exist
- Who approves discounts and refunds, and up to which amount
- Whether part of an invoice may be paid, and which invoice is paid first
- Whether fees count as income when they are billed or when they are paid
- The chart of accounts, and how long records are kept
- Whether a late fee exists. None is charged now
- All Bangla text, which needs a native reader's review

### Test results

| Check                        | Result            |
| ---------------------------- | ----------------- |
| Unit tests                   | 1383 of 1383 pass |
| Browser tests, Chrome        | 624 of 624 pass   |
| Firefox and WebKit           | 19 of 19 pass     |
| Independent regression tests | 190 of 190 pass   |
| GitHub CI checks             | 6 of 6 pass       |
| Merged                       | Pull request 8    |

### Known limitations

- The rules run in the mock API. The backend has to enforce every one of them again, in transactions.
- Reminders reach guardians inside the app only.
- There is no closing of a month or year. An entry can be dated back.
- An advance payment is not possible: money is taken only for an invoice.
- Receipts and reports are printed by the browser. No PDF is made or kept.

## Phase 07: Student and Guardian Portals

Status: **approved and merged** into `main` at `a6f7608`. The branch `phase/07-student-guardian-portals` started from `1b05328`. Nothing is deployed.

### Completed

- **Student portal**: the day at a glance, routine, subjects and teachers, homework, attendance with filters and an explanation of the figure, exams, admit cards, results, support and tasks, weekly and monthly report, calendar and notifications.
- **Guardian portal**: the same for each linked child, a child selector, messages and meetings of Phase 05, and appointments and complaints with their history.
- **Office**: one compact page to answer appointments and complaints.
- **Place for fees**: a card without figures, ready for Phase 08.
- **Contract 0.9.0** with authorised mock handlers.

The pages are in the [Route map](ROUTE_MAP.md#student-and-guardian-portals), the rules in [API contracts](API_CONTRACTS.md#student-and-guardian-portals-the-rules), who may see what in [Permissions](PERMISSIONS.md#students-and-guardians).

### Decisions

| Decision                                                   | Reason                                                             |
| ---------------------------------------------------------- | ------------------------------------------------------------------ |
| Both portals use the same pages                            | A guardian and a child who talk about a figure see the same figure |
| A child is part of the address, never a hidden choice      | A link, a reload and the back button always show the right child   |
| Records are cached for each person and each student        | Switching cannot show the other child for a moment                 |
| Whoever is not linked gets "not found"                     | "Not allowed" would say that the student exists                    |
| Finished exams are folded, and say nothing about seats     | Families look for what comes next                                  |
| Two open requests of one kind about one matter are refused | A second tap or a second worry goes to the first request           |

### Changes to approved parts

- Student and guardian menus have new pages. The bar at the foot of a phone shows a short name for messages, and marks only the page that is open.
- The narrow side menu on a tablet no longer cuts off long names.
- The page of guardians in administration has a button to their requests.
- The two introduction pages of these workspaces are gone.

### For Phase 08

Done in Phase 08, see [Together with Phase 07](#together-with-phase-07).

**What to connect**

1. Put `GET /me/fees` and `GET /me/children/{studentId}/fees` into the contract. Amounts in BDT as whole poisha. Student, invoice and receipt IDs from the canonical records.
2. Decide who may ask as the other handlers under `/me` do: the session's own student, or a verified and active link. Everything else is 404.
3. Fill `src/shared/portal/fee-slot.tsx`. Both first pages show it already. It takes no student yet: `src/sections/guardian/dashboard.tsx` knows the chosen child.
4. Add the pages `/student/fees` and `/guardian/children/[studentId]/fees`. The layout of a child checks the link already.
5. Add the entries to `nav-items.ts` and to the child's sections in `src/sections/guardian/child-frame.tsx`.
6. Keep the records under `keys.own.portal(studentId)`.

The browser tests of the portals expect "Fee information not yet available" and have to change with it.

**Files both phases are likely to change:** `contracts/openapi.yaml`, `src/api/schema.gen.ts` (generate it again, never merge it by hand), `src/api/types.ts`, `src/api/query-keys.ts`, `src/platform/navigation/nav-items.ts`, `src/mocks/handlers.ts`, the seed and types of the mock data, `src/i18n`, `messages/en.json`, `messages/bn.json`, `tests/unit/access.test.ts`, `tests/e2e/quality.spec.ts`, and all files in `docs`.

### Test results

The first run on GitHub was at `a7c6113`. The pull request holds the result of the newest commit.

| Check                                    | Result                                                                              |
| ---------------------------------------- | ----------------------------------------------------------------------------------- |
| Types, lint without warnings, formatting | Pass                                                                                |
| Unit and contract tests                  | 1260 of 1260. Phase 06 had 1209                                                     |
| Live build                               | Pass. 287 browser files without demo data or mock routes                            |
| Firefox and WebKit                       | Pass                                                                                |
| Browser tests in Chromium                | 552 of 556. The other four were one fault of this phase, see below. It is corrected |

The full browser suite did not finish on the Windows computer of this phase. It ran out of memory, because another phase was tested there at the same time. One older test, about creating a class and its subjects, needs longer than its 60 seconds there and passes on GitHub.

**Found by the tests and corrected**

- The table of marks had to be moved sideways on a phone, for students and guardians in both languages. On a phone, the marks by part now stand under the bar of each subject. The table stays on wide screens and in print.
- The page of a result was 108 pixels too wide on a phone in Bangla, because a grid grew with that table. Every grid of the portals has a fixed column now.

### Known limitations

- **It does not protect anything.** The mock API shows how the rules behave. A backend has to enforce them.
- **No notification is sent** when an admit card is issued, a schedule is published or a corrective task is given. The first page shows them.
- **Files of homework** are names only, and nothing is handed in through the app.
- **Appointments** do not check the diary of the person at the school.
- **All Bangla text** needs a native reader's review. Room numbers keep the digits the school entered.
- No real phone was used.

### Previews

Synthetic data only. Desktop is 1440px wide and mobile 390px.

| Desktop, English                                                                   | Phone, Bangla                                                                   |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| ![First page of a student, desktop](previews/phase-07/student-desktop-en.png)      | ![First page of a student, phone](previews/phase-07/student-mobile-bn.png)      |
| ![First page of a guardian, desktop](previews/phase-07/guardian-desktop-en.png)    | ![First page of a guardian, phone](previews/phase-07/guardian-mobile-bn.png)    |
| ![Attendance, desktop](previews/phase-07/attendance-desktop-en.png)                | ![Attendance, phone](previews/phase-07/attendance-mobile-bn.png)                |
| ![A published result, desktop](previews/phase-07/result-desktop-en.png)            | ![A published result, phone](previews/phase-07/result-mobile-bn.png)            |
| ![Appointments and complaints, desktop](previews/phase-07/requests-desktop-en.png) | ![Appointments and complaints, phone](previews/phase-07/requests-mobile-bn.png) |

## Phase 06: Examination Management, Marks and Results

Status: **approved and merged** into `main` at `1b05328`. The branch `phase/06-examination-management` started from `4dc79e5`. Nothing is deployed.

### Completed

| Batch | What it holds                                                                                                                       |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------- |
| 06-A  | Contract, records, permissions, own kinds of examinations, and rules for examinations as a new part of the versioned grading policy |
| 06-B  | The workspace of the controller, with what to do next counted from the records                                                      |
| 06-C  | Set-up, sittings, conflicts, publication, versions, and list, calendar and timetable                                                |
| 06-D  | Marks entry with the keyboard or one thumb, drafts, the check before handing in                                                     |
| 06-E  | Checking, sending back, adjustments and approval, each by another person                                                            |
| 06-F  | The calculation: exact, repeatable and explained                                                                                    |
| 06-G  | Results, versions, corrections, print, CSV, and the two answers for families                                                        |
| 06-H  | Seating plans with keyboard and touch, room plans and attendance lists                                                              |
| 06-I  | Invigilators, replacements, and a teacher's own duties                                                                              |
| 06-J  | Admit cards with the clearance of Phase 05                                                                                          |
| 06-K  | Question bank and protected question papers                                                                                         |

The rules are in [API contracts](API_CONTRACTS.md#examinations-the-rules), who may do what in [Permissions](PERMISSIONS.md#examinations), the pages in the [Route map](ROUTE_MAP.md#examinations), and records and transactions in [Architecture](ARCHITECTURE.md#examinations).

The written task ended in the middle of a sentence about the interface, at "Confirmation before irreversible". What may have followed is not covered. Tests, documents and previews follow the earlier phases.

### Decisions

| Decision                                                                            | Reason                                                                  |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Rules for examinations are an optional part of the grading policy                   | Older versions stay valid, and one policy holds everything about grades |
| An examination keeps the policy revision it was set up with                         | A new policy must not change marks already given                        |
| Marks are counted in exact fractions and rounded once                               | 0.1 + 0.2 must not decide a grade                                       |
| No GPA while one subject is open                                                    | A number would look final                                               |
| An absence is its own state, and the policy says what it means                      | It must never turn into a zero or a fail in silence                     |
| Published results are copies                                                        | Nothing saved later can change what a family was told                   |
| The state of an examination is worked out                                           | It cannot disagree with its registers                                   |
| Clearance is shown, and stops a card only after a decision under an approved policy | A warning is not a punishment                                           |
| Colleagues of the same subject do not see a paper                                   | Fewer people, fewer leaks                                               |
| A paper is opened with a `POST`                                                     | It has no address to pass on, and every opening is written down         |

### Changes to approved parts

- The contract adds `/examinations`, `/me/examinations`, `/me/results`, `/me/children/{studentId}/results`, and an optional `examinations` in the grading policy.
- Policy page: rules for examinations. Saving a grading policy without them keeps the ones in force.
- Roles: 18 new permissions. The controller, who could only read notices, now has a workspace.
- Teachers, heads and the office have new menu groups.
- Helpers for repeated requests and filters moved out of the discipline handler, so both use one.
- The browser check for wide tables leaves out panels marked `data-scrolls-sideways`: seat plans, the timetable of examinations and the result sheet. They have two directions by nature and scroll inside a panel that a keyboard reaches. Every other table is checked as before.
- The demo keeps its records under a new version, so saved demo changes start again once.

### Policies the school has to confirm

Every value is a sample and marked as one on screen. None is an official rule.

- Bands, points and pass marks, for each level
- Fractions of a percentage (now: cut off), decimals and rounding of the GPA (now: 2, cut off)
- What an absence means (now: the subject is failed), and whether somebody can be exempt (now: no)
- Whether every part of a paper has to be passed (now: yes)
- What a failed compulsory subject means (now: the whole result is failed), and what counts of an optional subject (now: points above 2)
- Who approves marks (now: principal or assistant head), and how many people
- Who may ask for a correction, for how long, and who decides
- How long results, marks and openings of papers are kept
- Whether the assistant head may approve marks at all
- All Bangla text, which needs a native reader's review

### Test results

Run on one Windows computer.

| Check                                    | Result                                                                                                       |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Types, lint without warnings, formatting | Pass                                                                                                         |
| Unit and contract tests                  | 1195 of 1195. Phase 05 had 971                                                                               |
| Production build with demo data          | Pass                                                                                                         |
| Live build                               | Pass. 251 browser files without demo data or mock routes                                                     |
| Browser tests in Chrome                  | 475 of 477 in the full run, desktop and phone. The other two are older tests that ran out of time, see below |
| Firefox and WebKit                       | Not run on this computer for this phase. They run on GitHub, in the pull request                             |
| Accessibility and widths                 | 32 page addresses in both languages: Axe, and 360, 390, 768, 1024 and 1440px without overflow                |

**The two that ran out of time** belong to earlier phases:

- "Fills the form from a demo account" passed 3 of 3 when repeated.
- "Says when there is nothing, when it loads, and when the network fails" passed 1 of 3 when repeated beside other tests. It opens nine pages during an outage and needs 45 seconds alone, with a limit of 60. Its limit is now 120 seconds and its checks are the same. It then passed 3 of 3.

**A fault found by the first full run (472 of 476).** The two journeys of Phase 05 failed now and then. After a change, a page kept the old version of the record until everything had been read again. Somebody who took the next step sooner was refused with "someone changed this record". On a slow connection this happened every time. Now the page keeps the changed record from the answer itself, for cases of discipline and for examinations. A new browser test holds back all reading for ten seconds and takes the next step. The other two failures of that run were the labels of seats, which did not contain the text that is seen. Both are corrected.

### Corrections after the security review

The review of `5a8b326` found two ways to read confidential questions through the mock API. Looking for the same faults elsewhere showed more. `tests/unit/exam-confidentiality.test.ts` has 14 new tests. Ten of them failed before the corrections, and the other four hold what was right already.

| Found                                                                                                                                | Now                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| Sending the creation of a question again showed it, with its answer, to somebody who may no longer see it                            | A repeated request shows a record as a normal read would. Otherwise 404                                      |
| A question that moved to another subject or class showed its old words to the teachers there                                         | Each revision is shown only to those who reach the subject and class it was written in                       |
| Creations of papers and result corrections had the same fault as questions. So had examinations in the code, without a way to use it | All four use one rule, and no creation can be written without it                                             |
| A repeated request whose record was gone made a second record                                                                        | 404, and nothing is saved                                                                                    |
| An open paper showed its author the new words and answers of a question that had moved to another subject                            | They are left out, also in print and in the answer key. A paper that was handed in keeps its fixed revisions |
| An author who lost the subject could hand in an open paper and so read newer words of its questions                                  | Only somebody who can read all questions of a paper can hand it in                                           |

Every other place that accepts a repeated request was read as well: changes in examinations, discipline, attendance and public applications. They look up what the person may see first, or give back only a receipt.

**Found by the browser tests on GitHub:** the calendar of the examination schedule was 10 pixels too wide at 360 px. Long subject names could not wrap in the month view on a phone. It showed only with the wider letters of the font there. They wrap now, also in the planning calendar and routines, which share this view.

**Kept as it was:** an author can still open their own papers after losing the subject, and whoever asked for a correction still sees that request.

Checked with the corrections: types, lint, formatting, both builds, 1209 of 1209 unit and contract tests, and the 24 browser tests of examinations. The whole browser suite runs on GitHub in pull request 6. The table above belongs to `5a8b326`.

### Performance

`scripts/measure.mjs` on a simulated phone, as before: median of three visits, 4× slower processor, 1.6 Mbit/s, 150 ms delay. Lab figures from one computer in use.

| Page                                 | LCP   | Buttons respond | Tap    | Layout shift | Script |
| ------------------------------------ | ----- | --------------- | ------ | ------------ | ------ |
| Workspace of the controller, English | 1.9 s | 4.2 s           | 112 ms | 0.000        | 275 KB |
| Workspace of the controller, Bangla  | 2.1 s | 4.6 s           | 120 ms | 0.000        | 275 KB |
| Marks entry, English                 | 2.0 s | 3.8 s           | 72 ms  | 0.000        | 344 KB |
| Marks entry, Bangla                  | 2.3 s | 4.1 s           | 48 ms  | 0.021        | 344 KB |

As in the phases before, buttons respond about two seconds after the page can be read.

### Known limitations

- **It does not protect anything.** The mock API shows how the rules behave. A backend has to enforce them, with transactions, unique keys and its own audit.
- **Question papers** are safe only on a real server. In the demo, everything is in the browser's reach.
- **A printed page** can be photographed or copied. The log says who opened a paper, not where it went.
- **Pages for students and guardians** come with Phase 07. The API already answers them.
- **Nothing happens by itself.** Marks that are late are shown when somebody looks. A backend would send reminders.
- **Messages** appear in the app only.
- **Questions** are text, without pictures or typeset formulas.
- **Seating** takes one sitting at a time. Two classes in one room at the same hour are two plans, and the second is refused.
- WebKit is the engine of Safari, but not Safari itself, and no real phone was used.

### Previews

Synthetic data only. Desktop is 1440px wide and mobile 390px.

| Desktop, English                                                               |                                                                              |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| ![What the controller sees first](previews/phase-06/controller-desktop-en.png) | ![The schedule of an examination](previews/phase-06/schedule-desktop-en.png) |
| ![Entering marks](previews/phase-06/marks-desktop-en.png)                      | ![Checking marks](previews/phase-06/checking-desktop-en.png)                 |
| ![Published results](previews/phase-06/results-desktop-en.png)                 | ![Corrections of results](previews/phase-06/corrections-desktop-en.png)      |
| ![Seating plan](previews/phase-06/seating-desktop-en.png)                      | ![Invigilators](previews/phase-06/invigilators-desktop-en.png)               |
| ![Admit cards](previews/phase-06/admit-cards-desktop-en.png)                   | ![A question paper](previews/phase-06/paper-desktop-en.png)                  |

| Mobile, Bangla                                                                |                                                                             |                                                          |                                                               |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------- |
| ![What the controller sees first](previews/phase-06/controller-mobile-bn.png) | ![The schedule of an examination](previews/phase-06/schedule-mobile-bn.png) | ![Entering marks](previews/phase-06/marks-mobile-bn.png) | ![Checking marks](previews/phase-06/checking-mobile-bn.png)   |
| ![Published results](previews/phase-06/results-mobile-bn.png)                 | ![Corrections of results](previews/phase-06/corrections-mobile-bn.png)      | ![Seating plan](previews/phase-06/seating-mobile-bn.png) | ![Invigilators](previews/phase-06/invigilators-mobile-bn.png) |
| ![Admit cards](previews/phase-06/admit-cards-mobile-bn.png)                   | ![A question paper](previews/phase-06/paper-mobile-bn.png)                  |                                                          |                                                               |

## Phase 05: Discipline Management, Corrective Tasks and Guardian Meetings

Status: **approved** and merged into `main` at `4dc79e5`, after the corrections of the first independent review. Nothing is deployed.

### Completed

| Batch | What it holds                                                                                   |
| ----- | ----------------------------------------------------------------------------------------------- |
| 05-A  | Contract, records, permissions, and the four levels as a new part of the versioned policy       |
| 05-B  | The workspace of a teacher and the report of an incident                                        |
| 05-C  | Corrective tasks, the class for their review, and verification on the page of the lesson        |
| 05-D  | Cases for the class teacher: reviews, support, and passing on                                   |
| 05-E  | Four levels, worked out from the records, with reasons and without gaps                         |
| 05-F  | Messages to guardians, acknowledgements and meetings                                            |
| 05-G  | Queues for the assistant head and the principal                                                 |
| 05-H  | The history of a case, numbered decisions, corrections, and the overview in the student profile |
| 05-I  | Reports, download and clearance                                                                 |
| 05-J  | Links from classes, notifications, menus and search, tests, previews and documents              |

The rules are in [API contracts](API_CONTRACTS.md#discipline-and-student-support-the-rules), who may do what in [Permissions](PERMISSIONS.md#discipline-and-student-support), and how the records belong together in [Architecture](ARCHITECTURE.md#discipline-and-student-support).

### Decisions

| Decision                                                                               | Reason                                                                           |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Screens speak of support cases                                                         | The aim is to help a student. The word discipline stays in reports and policies  |
| One incident opens one case                                                            | A level then always has one clear cause                                          |
| The older count of incidents stays as it was                                           | A school may already rely on it. It is shown as a suggestion and decides nothing |
| Stars show only active warnings                                                        | A resolved case says how far it went, without stars                              |
| Work nobody looked at has not failed                                                   | A student must not suffer because a review was forgotten                         |
| Silence of a guardian changes nothing                                                  | It says nothing about the student                                                |
| A teacher of one subject sees the incident and the work, not the talks with the family | They need no more to do their part                                               |
| A sample policy can never restrict a student                                           | The school has not approved it                                                   |
| Deadlines already set do not move with a new policy                                    | People planned by them                                                           |

### Changes to approved parts

- The contract adds `/discipline`, `/me/discipline` and `/students/{studentId}/discipline`, and an optional `warnings` in the discipline policy.
- Demo data has one more person: Nurjahan Begum, assistant head of the morning shift.
- Class page: a card for corrective work. Student profile: a tab. The note there that discipline comes later is gone.
- The question before leaving an unsaved form moved from the routine builder to `shared/forms`, so both use one.
- The demo keeps its records under a new version, so saved demo changes start again once.

### Policies the school has to confirm

Every value is a sample and marked as one on screen.

- Who handles each level, and the days for a review: 3, 5, 5 and 7
- Which reasons let a case move up, and how often a review can be put off (2)
- From which level guardians are told (2), and the 3 days for an answer
- How long a warning runs after a case is resolved (30 days)
- From which level clearance asks for a review (3), who decides, and whether a restriction is ever allowed (now: no)
- Whether a level may be left out, and by whom (now: no)
- Whether a class without a class teacher goes to the assistant head
- The kinds of incidents and of support, and how long records are kept
- All Bangla text, which needs a native reader's review

### Test results

Run on one Windows computer.

| Check                                                         | Result                                                                                                                                                        |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Types, lint without warnings, formatting, generated API types | Pass                                                                                                                                                          |
| Unit and contract tests                                       | 962 of 962. Phase 04 had 854, and none was removed or weakened                                                                                                |
| Production build with demo data                               | Pass                                                                                                                                                          |
| Live build                                                    | Pass. 218 browser files without demo data or mock routes                                                                                                      |
| Browser tests in Chrome                                       | 388 of 389 in the full run. One page did not open because the network of the computer changed at that moment (`ERR_NETWORK_CHANGED`). It passed when repeated |
| Firefox and WebKit                                            | 18 of 19. One fails in WebKit on Windows, see below                                                                                                           |
| Accessibility and widths                                      | 17 new page addresses in both languages: Axe, and 360, 390, 768, 1024 and 1440px without overflow                                                             |

**The one that fails:** dragging a lesson in the routine builder, in WebKit on Windows. It fails there every time, and in the same way with the code of Phase 04 at `274f017`, so Phase 05 did not cause it. Earlier phases ran WebKit only on GitHub, on Linux. The run there decides.

The whole way of a case is tested on desktop and phone: report, corrective work, review in the next class, not completed, class teacher, assistant head, message and meeting with the guardian, principal, resolution, history and clearance.

A first run with four browsers at once overloaded the computer, and an older test ran out of time. It was stopped, and the full run used two.

### Corrections after the first independent review

The review of `e440e7a` found three rules that the mock API did not keep. Nine new tests in `tests/unit/discipline-corrections.test.ts` cover them. Seven of these failed before the corrections, and the other two hold what was right already. Refused requests are compared with all records before and after, and nothing changes.

| Found                                                                                | Now                                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A case could be resolved while support went on                                       | 409 with `intervention: still_open`, for support from any level, and the page does not offer the step. Whoever closes the support first can then resolve the case                                                                       |
| A restriction stayed after another active case came up                               | A review that was begun and a restriction hold only for the active cases they were made for. After any change of these the state is `review_required`, and a person reviews and decides again. The history keeps every earlier decision |
| An incident could be dated after the last day of a year that was still marked active | 422 with `occurredOn: outside_year`, before the first day and after the last. The last day itself can still be written down afterwards                                                                                                  |

**One decision to confirm:** when the cases behind a restriction have ended, the restriction does not run on and is not lifted silently either. It asks for a review as well.

Checked with the corrections: types, lint, formatting, generated API types, the build with demo data, and 971 of 971 unit and contract tests (the 962 from before and nine new). The browser suites and the live build of the corrected code run on GitHub in pull request 5. The table above belongs to `e440e7a`.

### Performance

`scripts/measure.mjs` on a simulated phone, as before: median of three visits, 4× slower processor, 1.6 Mbit/s, 150 ms delay. Lab figures from one computer in use.

| Page                          | LCP   | Buttons respond | Tap    | Layout shift | Script |
| ----------------------------- | ----- | --------------- | ------ | ------------ | ------ |
| Cases of a teacher, English   | 2.0 s | 4.0 s           | 72 ms  | 0.000        | 288 KB |
| Cases of a teacher, Bangla    | 1.9 s | 4.3 s           | 80 ms  | 0.001        | 288 KB |
| Cases for leadership, English | 2.1 s | 3.9 s           | 152 ms | 0.000        | 288 KB |

As in the phases before, buttons respond about two seconds after the page can be read.

### Known limitations

- **It does not protect anything.** The mock API shows how the rules behave. A backend has to enforce them, with transactions, unique keys and its own audit.
- **Nothing happens by itself.** Overdue reviews are shown when somebody looks. A backend would send reminders.
- **The clock of the demo stands still**, so dates that pass can be seen in tests, not on screen.
- **Messages** appear in the app only. A guardian without an account cannot be reached here.
- **Free text** is not checked for names of other students. The form asks for it, and people have to read it.
- **Class teachers** have no page for reports. The API answers for their own section.
- **Students** see nothing yet. What they may read is for Phase 07.
- The case texts of the demo are in English only, as a person would have typed them.
- WebKit is the engine of Safari, but not Safari itself, and no real phone was used.

### Previews

Synthetic data only. Desktop is 1440px wide and mobile 390px.

| Desktop, English                                                                       |                                                                                 |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| ![Cases of a teacher](previews/phase-05/cases-desktop-en.png)                          | ![Reporting an incident](previews/phase-05/report-desktop-en.png)               |
| ![Corrective work on the page of a lesson](previews/phase-05/classroom-desktop-en.png) | ![A case for the class teacher](previews/phase-05/case-desktop-en.png)          |
| ![What a guardian reads](previews/phase-05/guardian-desktop-en.png)                    | ![The queue of the assistant head](previews/phase-05/leadership-desktop-en.png) |
| ![A case for the principal](previews/phase-05/decision-desktop-en.png)                 | ![Clearance review](previews/phase-05/clearance-desktop-en.png)                 |
| ![Reports](previews/phase-05/figures-desktop-en.png)                                   | ![Overview in the student profile](previews/phase-05/student-desktop-en.png)    |

| Mobile, Bangla                                                     |                                                                                |                                                                                       |                                                                       |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| ![Cases of a teacher](previews/phase-05/cases-mobile-bn.png)       | ![Reporting an incident](previews/phase-05/report-mobile-bn.png)               | ![Corrective work on the page of a lesson](previews/phase-05/classroom-mobile-bn.png) | ![A case for the class teacher](previews/phase-05/case-mobile-bn.png) |
| ![What a guardian reads](previews/phase-05/guardian-mobile-bn.png) | ![The queue of the assistant head](previews/phase-05/leadership-mobile-bn.png) | ![A case for the principal](previews/phase-05/decision-mobile-bn.png)                 | ![Clearance review](previews/phase-05/clearance-mobile-bn.png)        |
| ![Reports](previews/phase-05/figures-mobile-bn.png)                | ![Overview in the student profile](previews/phase-05/student-mobile-bn.png)    |                                                                                       |                                                                       |

## Phase 04: Teacher Panel, Attendance and Smart Classroom

Status: **approved and merged** into `main` at `274f017`. The branch `phase/04-teacher-panel` started from `6e17a02`.

### Completed

| Batch | What it holds                                                                                          |
| ----- | ------------------------------------------------------------------------------------------------------ |
| 04-A  | A teacher's day: next class, timeline, what is still to do, and figures counted from the records       |
| 04-B  | Classes for class teachers and subject teachers, each with only their part                             |
| 04-C  | Attendance rules with versions, registers, their states, access, and the mock API                      |
| 04-D  | Taking attendance by touch and keyboard, drafts, review, submission, and notices to verified guardians |
| 04-E  | History, corrections with approval, and reports for teachers and the office                            |
| 04-F  | The classroom page of one lesson, lesson records, and syllabus progress                                |
| 04-G  | Follow-up of homework and classwork from Phase 03                                                      |
| 04-H  | One journey through all of it, failures and access tests, previews and documents                       |

The rules and the way attendance is counted are in [API contracts](API_CONTRACTS.md#teaching-and-attendance-the-rules), who may do what in [Permissions](PERMISSIONS.md#teaching-and-attendance), and how the records belong together in [Architecture](ARCHITECTURE.md#teaching-and-attendance).

### Decisions

| Decision                                                               | Reason                                                                                             |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| A register has the ID of its lesson                                    | There can never be two registers for one lesson                                                    |
| Lessons that ask for attendance follow from the routine and the policy | No time of the school is written into the code                                                     |
| Nobody is ever marked silently                                         | "Mark the other 9 as present" says how many, can be undone, and is checked again before submitting |
| A submitted register keeps its students                                | Later changes of section must not change the past                                                  |
| Each day is counted by the rules of that day                           | A new policy must not change old percentages                                                       |
| Every percentage shows what it was counted from                        | A figure without its base misleads                                                                 |
| Early exits and missed lessons stand beside the status                 | They say something different from absence                                                          |
| A correction needs another person                                      | The person who made a mistake should not be alone in correcting it                                 |
| A guardian hears once for a child and a date                           | Two registers a day, or a repeated submission, must not send two messages                          |
| Recording a lesson does not change the syllabus                        | The teacher decides about progress. The form only suggests values                                  |
| Homework follow-up marks done, not done and excused                    | It is a note for teachers. Handing in and grading are not part of this phase                       |
| The classroom page says that it uses no artificial intelligence        | It puts saved records together by fixed rules. AI belongs to Phase 12                              |

### Assumptions to confirm with the school

- All starting values of the attendance policy, which are samples: late from 10 minutes, absent from 40, official check at the start of the day, a second check after the break, and 7 days to submit
- Whether late counts as attended, and whether excused is left out of the percentage
- Who may ask for a correction and who decides, and the 14 days for asking
- Whether guardians should hear about an absence at once, and also from the check after the break
- That a class teacher may take any register of the section
- All Bangla text, which needs a native reader's review

### Test results

Run on one Windows computer with Chrome, after the corrections below. Firefox and WebKit run on GitHub, in the pull request.

| Check                                                                    | Result                               |
| ------------------------------------------------------------------------ | ------------------------------------ |
| Types, lint without warnings, formatting, generated API types            | Pass                                 |
| Unit and contract tests                                                  | 854 of 854                           |
| Mock production build                                                    | Pass                                 |
| Live production build without demo data                                  | Pass, 202 files checked              |
| Browser tests of Phases 00 to 04 in Chrome, all of them                  | 333 of 333, none skipped or repeated |
| Of these, accessibility (axe) and widths 360 to 1440, English and Bangla | 194 of 194                           |

No earlier test was removed, skipped or weakened.

### Corrections after the first independent review

The review looked at `f694fb0`. It found three faults in the rules, shown by four tests of its own, and one in the layout, shown by the run on GitHub. The new unit tests for the rules fail on the old code and pass now.

| Finding                                                                                                                     | Correction                                                                                                                                                                         |
| --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A repeated submission was accepted with a student named twice and another left out, and after a correction with any content | What was first sent is kept in one fixed form and never changes. Only the same person sending the same again gets the answer again                                                 |
| A guardian heard about a correction for a child whose link had ended, if another child kept the account in use              | The link to that child, the account and the role are checked again for every message                                                                                               |
| A substitute could submit a draft after the substitution was cancelled                                                      | Every request checks the lesson again. A draft without its lesson can be read by those who reach the section, but not changed or submitted. Submitted registers keep their history |
| The table of sections was 11 pixels too wide at 768 on GitHub                                                               | Below 1280 the state of a register stands under the name of the section. Here the table had 6 pixels to spare at 768, and now it has 77, so other fonts fit as well                |

Looking at the third finding showed two related faults, corrected with it: a draft left behind by a replaced routine blocked the register of the new lesson, and a substitute lesson without a routine could be marked on a day the school closes.

### Performance

`scripts/measure.mjs` on a simulated phone: median of three visits, 4× slower processor, 1.6 Mbit/s, 150 ms delay. Lab figures from one computer in use.

| Page                     | LCP   | Buttons respond | Tap    | Layout shift | Script |
| ------------------------ | ----- | --------------- | ------ | ------------ | ------ |
| A teacher's day, English | 1.9 s | 4.2 s           | 184 ms | 0.087        | 273 KB |
| A teacher's day, Bangla  | 1.9 s | 4.6 s           | 168 ms | 0.004        | 273 KB |
| A register, English      | 2.0 s | 4.2 s           | 200 ms | 0.000        | 296 KB |
| A register, Bangla       | 2.2 s | 4.5 s           | 224 ms | 0.003        | 296 KB |

The largest text is within the target of 2.5 s and the layout shift within 0.1. As in Phase 03, buttons respond about two seconds after the page can be read, and a tap on a Bangla register is slightly over 200 ms.

### Known limitations

- **It does not protect anything.** The mock API shows how the rules behave. A backend has to enforce them, with transactions and unique keys.
- **The assistant head** may decide about corrections in the API, but works in the leadership workspace, which opens in Phase 13. Until then the principal and administrators decide on screen.
- **The attendance on the administrator's overview** still shows the prepared figures of Phase 00 for the whole school. `/admin/attendance` counts registers, and the demo has routines for only six sections, so the two do not show the same number.
- **The clock of the demo stands still** at 10:42, so a countdown does not reach the next class by itself, and a lesson that has not begun cannot be recorded.
- **Unsaved marks** stay in the tab. They are gone when it closes, and do not move to another device.
- **Notices** appear in the app only. No SMS, email or push message is sent.
- **Offline** work is not supported. A failed submission keeps the marks and can be sent again.
- WebKit is the engine of Safari, but not Safari itself, and no real phone was used.

### Previews

Synthetic data only. Desktop is 1440px wide and mobile 390px.

| Desktop, English                                                      |                                                                             |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| ![A teacher’s day](previews/phase-04/today-desktop-en.png)            | ![A class](previews/phase-04/class-desktop-en.png)                          |
| ![The classroom page](previews/phase-04/classroom-desktop-en.png)     | ![Taking attendance](previews/phase-04/register-desktop-en.png)             |
| ![Check before submitting](previews/phase-04/review-desktop-en.png)   | ![A submitted register](previews/phase-04/summary-desktop-en.png)           |
| ![Report of a section](previews/phase-04/report-desktop-en.png)       | ![Deciding about corrections](previews/phase-04/corrections-desktop-en.png) |
| ![Attendance for the office](previews/phase-04/office-desktop-en.png) | ![Homework follow-up](previews/phase-04/homework-desktop-en.png)            |

| Mobile, Bangla                                                       |                                                                  |                                                                  |                                                                            |
| -------------------------------------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------- |
| ![A teacher’s day](previews/phase-04/today-mobile-bn.png)            | ![A class](previews/phase-04/class-mobile-bn.png)                | ![The classroom page](previews/phase-04/classroom-mobile-bn.png) | ![Taking attendance](previews/phase-04/register-mobile-bn.png)             |
| ![Check before submitting](previews/phase-04/review-mobile-bn.png)   | ![A submitted register](previews/phase-04/summary-mobile-bn.png) | ![Report of a section](previews/phase-04/report-mobile-bn.png)   | ![Deciding about corrections](previews/phase-04/corrections-mobile-bn.png) |
| ![Attendance for the office](previews/phase-04/office-mobile-bn.png) | ![Homework follow-up](previews/phase-04/homework-mobile-bn.png)  |                                                                  |                                                                            |

## Phase 03: Academic Management, Smart Timetable and Curriculum Planning

Status: **approved and merged** into `main` at `6e17a02`. The branch `phase/03-academic-management` started from `9e5b071`.

### Completed

| Batch | What it holds                                                                                                |
| ----- | ------------------------------------------------------------------------------------------------------------ |
| 03-A  | Contract, saved records, permissions, and an academic overview that counts what is there and what is missing |
| 03-B  | Period plans for each shift, weekly lessons, availability, and the school's rules                            |
| 03-C  | The routine builder: click, drag, keyboard, day view for phones, undo, suggestions, comparison, versions     |
| 03-D  | Conflicts with explanations, review and return, publication of one or several sections, history              |
| 03-E  | Routines by day, week and month, a teacher's own routine, and substitutes for one date                       |
| 03-F  | Syllabus versions, chapters, topics, and progress for each section                                           |
| 03-G  | Lesson plans, homework and classwork, amendments, and a planning calendar                                    |
| 03-H  | One journey through all of it, isolation and regression tests, previews and documents                        |

The states and rules are in [API contracts](API_CONTRACTS.md#academic-management-the-rules), who may do what in [Permissions](PERMISSIONS.md#academic-management), and how the records belong together in [Architecture](ARCHITECTURE.md#academic-management).

### Decisions

| Decision                                                           | Reason                                                                                              |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| A routine is a week, and dates are worked out from it              | Holidays, substitutes and new versions never need a change in the routine itself                    |
| Conflicts compare real times, not period numbers                   | The morning and the day shift overlap for almost an hour                                            |
| A draft may be saved with conflicts, but not reviewed or published | Building a routine passes through states that do not work yet                                       |
| A published version never changes                                  | Families and teachers must be able to look up what was valid. A change is a new version from a date |
| Several sections are published together or not at all              | Two halves of an exchange between sections do not work alone                                        |
| Substitutes extend the cover assignments of Phase 00               | Two lists of the same thing would disagree sooner or later                                          |
| A conflict with a hidden section says "taken", not by whom         | A refusal must not reveal records outside someone's part                                            |
| Suggestions follow fixed rules and are never applied by themselves | A person can check why they are offered. No artificial intelligence is involved                     |
| Progress is counted from recorded lessons                          | An estimate would look like a fact                                                                  |
| Dragging is one way of three                                       | It does not work with a keyboard or on a phone                                                      |
| Class teachers read, subject teachers write                        | The subject plan says who is responsible. A class teacher usually has a subject as well             |
| No feature opens for students and guardians yet                    | Their portals are Phase 07. The contract is ready, limited to verified children                     |

### Assumptions to confirm with the school

- Period times, breaks, required lessons and all limits, which are samples
- Whether somebody else has to review a routine, and whether lessons take place on examination days
- Whether the assistant head may prepare routines and send substitutes for the own shift
- Who approves a syllabus, and whether subject teachers record progress themselves
- How long a teacher may change a published homework
- All Bangla text, which needs a native reader's review

### Test results

Run on 27 December 2026, Windows 10, Node 24, Chrome, on production builds.

| Check                                                         | Result                                                          |
| ------------------------------------------------------------- | --------------------------------------------------------------- |
| Generated API types match the contract                        | Pass                                                            |
| Type check, lint with zero warnings, formatting               | Pass                                                            |
| Unit and contract tests                                       | 498 of 498 pass. Phase 02 had 372                               |
| Browser tests                                                 | 251 of 251 pass, none flaky. Phase 02 had 185                   |
| New browser tests for routines and planning, three times each | 60 of 60 runs pass                                              |
| Accessibility (axe, WCAG 2.2 AA)                              | No violations on 73 pages, in both languages, at 390 and 1440px |
| Sideways scrolling, of the page and of every table            | None at 360, 390, 768, 1024 or 1440px on those pages            |
| Production build                                              | Pass in mock and live modes                                     |
| Demo data in the live build                                   | None in 173 browser files, and no mock address on the server    |

One browser test follows a routine through everything: a missing teacher, three conflicts, their correction, review, publication, a substitute for one lesson, and the view of both teachers. Others follow a chapter to its lesson plan and homework, a new version beside the old one, and a whole edit with the keyboard alone. Refused requests are compared with the saved records before and after.

The first complete run was not green: 23 of 251 tests failed. Twenty of them named real faults in width and accessibility on the new pages, which are listed below. One showed two faults in the substitutes, and its own expectation of a text was wrong as well. Two were faults of the tests: one changed the account while the page was still loading, and one of Phase 00 found a text twice while the page was arriving. No test was removed or skipped. The second one looks inside the page only now.

GitHub's first run, on `988417c`, then failed in one of 251 browser tests: letters are slightly wider on Linux, and the syllabus list was 9px too wide for a tablet. It had fitted here with nothing to spare. The list needs less room now. All 23 new pages were measured again with letters set 3% of their size further apart, at every width and in both languages, and nothing is too wide.

**Found by testing and fixed:**

- Moving a lesson in the builder could exchange the internal IDs of two lessons.
- The form for a substitute called the reason optional, and the API refused to save without one. It is marked as needed now.
- While another day was loading, the buttons of the day before could still be pressed, so a substitute could be planned for the wrong date. They do not respond until the new day is there.
- "Assign substitute" was offered for lessons that were already over. The API tells the page now.
- After adding a lesson with the keyboard, the focus could get lost on a slow computer.
- The week was 50px too wide for a tablet, and the day of all sections 402px. The week fits now, and many sections become a list where the table has no room.
- The period plans were 42px too wide on a phone in Bangla, and the syllabus list 4 to 5px on tablets.
- The days of the month and the choice of a section on the syllabus page had no proper spoken names.
- In a long list of possible substitutes the choices were squeezed together.
- On a phone the academic overview opened with six filters in front of everything else.
- In Bangla the routine page jumped while its font was loading (layout shift 0.244, now 0.085).

### Corrections after the first independent review

The review of `ccb9c8a` did not approve the phase and named three defects. The new tests were also run against the handlers of that commit: 23 of 46 fail there, and all three defects show exactly as the review described them.

| Defect                                                                        | Reproduction                                                                                                                   | Now                                                                                                                                                                                                                   |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Critical.** Withdrawing a version in the middle left two routines in force  | Versions from 22 and 25 November, then the first of them withdrawn: the original lost its end date and ran beside the last one | The original goes on until the day before the next version. Teachers, rooms and substitutes are checked in just those days. A clash refuses the withdrawal and changes nothing. Substitutes of the later version stay |
| **High.** A publication of more than 60 routines was cut short without a word | 60 good drafts and an unknown 61st answered 200                                                                                | The whole request is checked first. Too many or malformed answers 422, and nothing is changed                                                                                                                         |
| **High.** The choice of a substitute gave away lessons of the other shift     | The assistant head of the day shift read three morning lessons of a teacher                                                    | Lessons, substitutions, "teaches this subject" and the order count only what the caller may see. Whether someone is free is still checked across the whole school                                                     |

**Found while correcting, and corrected as well:**

- With the review switched on, no second version could be planned ahead, because a draft was always checked as if it began tomorrow. It is checked from the first day it could begin now.
- A short overlap of two versions counted weekdays that do not occur in it. That could refuse a withdrawal without a reason.
- The warning about a teacher's substitutions gave away how many lie in the other shift, and the taken times in the builder included the rest of that teacher's day.

**Seen and left alone at that time,** and corrected in the final hardening below: a period plan with more than 7 groups of days or 30 periods, and a chapter with more than 40 topics, were shortened without a message.

The new tests are in `tests/unit/qa-corrections.test.ts` (46), and two in `tests/e2e/academic.spec.ts`. No earlier test was changed or removed. The results above are those of the reviewed commit. The results for the corrections are in pull request 3.

### Correction after the second independent review

The review of `5674024` confirmed those corrections and named one more defect.

- **Reproduction:** a substitute takes Class 9, Section B from 08:15 to 08:55. A new version makes that lesson last until 09:10. The substitute stayed with the longer lesson but was still booked until 08:55 only, so the same person could also be sent to Class 9, Section A at 08:55.
- **Reason:** a substitution followed every lesson of the section that overlapped its time.
- **Now:** it belongs to one lesson, with the same section, subject, regular teacher and exact times. If a publication or a withdrawal changes any of these, it is cancelled with a record and the substitute gets a message. The warning before publishing counts it. Whoever is needed for the new time is assigned again, and is checked for all of it.
- **Decision:** cancelling was chosen over moving the booking to the new time. The substitute was only found free, and only told, for the old time. Nobody should get a longer or later lesson without someone deciding it.
- **Corrected as well:** a lesson that only moves to another room keeps its substitute, and the substitution now names the new room. A substitution that has already been taught today is no longer cancelled when a section gets its first routine.

The new tests are in `tests/unit/cover-times.test.ts` (17, of which 12 fail on the reviewed commit). No earlier test was changed or removed. The results are in pull request 3.

### Final hardening

The owner asked for every defect of this phase that the frontend can fix to be fixed before a merge. The independent review of this part is still to come.

**1. Fixed and checked**

- **Input is no longer cut without a word.** 31 periods, 41 topics or 1001 letters were saved as 30, 40 and 1000. Every change in this phase now checks its whole input first and answers 422 with the field. Nothing is shortened, converted or saved in part. The tests read the contract and send each kind of request with every field missing, of a wrong type, at its limit and one over it, and compare all saved records before and after. The forms count letters and say in both languages what is too long. See [the limits](API_CONTRACTS.md#academic-management-the-rules).
- **Unsaved work in the routine builder survives a reload.** It belongs to one person, one school and one routine, never covers a newer version, and is gone after saving, discarding, signing out or a change of account. See [Architecture](ARCHITECTURE.md#unsaved-routines).
- **Two people editing one routine.** A newer version from the server used to replace unsaved work on the screen. Now the page says there is one, and the person decides. Changes made while a save is running also stay marked as unsaved.
- **One school day on every screen.** The overview showed lessons at 10:15 for two classes of the day shift. The three lessons without a teacher are now lessons of published routines in the morning shift. When a teacher is free comes from the routines and substitutions instead of a fixed text. The count of classes is that of the shift at school, 14, instead of an invented 64. The two sample schools have no routine, so their overview no longer names absent teachers. New tests compare shifts, campuses, rooms, subjects, teachers, dates, substitutes and plans across all screens.
- **Bangla academic overview.** The largest text appears after 2.0 to 2.3 s instead of 2.7 to 2.9 s. The target is 2.5 s. See [Performance](#performance).
- **Firefox and WebKit** run in every build on GitHub: dragging, clicking and keyboard in the builder, touch in an emulated iPhone, dialogs, choices, date and time fields, unsaved work, Bangla letters, and five widths. Firefox showed two calendar signs in date fields, one of its own and one of ours. Ours is hidden there now.
- **Dialogs are checked open.** Nine forms and questions, in both languages and at two widths, have a name, keep the focus inside, close with Escape, fit a phone and pass axe. Every control of the builder shows where the keyboard is.
- **Words.** The English pages said "cover" in one place and "substitute" in another for the same thing. A button in Bangla named the wrong page. Some sentences about conflicts were stiff.

**2. Defects still open**

- Buttons still respond about two seconds after a page can be read, on the simulated phone. English pages became faster, most Bangla pages hardly. See [the last three points](#the-last-three-points).

The other two points that stood here, the first tap on the admission form and the reasons of Phase 02 that were cut, are treated there as well.

**3. Left to the backend on purpose**

Real sign-in, transactions of a database, storage of files, messages outside the app, and handing in homework. The screens show what is missing, and nothing of the demo is ready for real use. [What the backend has to prove](API_CONTRACTS.md#what-the-backend-has-to-prove) lists when each part is done.

**4. Decisions for the school**

Everything under "Assumptions to confirm" and "Questions for the review" on this page is still open. New: whether the limits above suit the school, for example 40 topics in a chapter.

**Results.** 675 unit and contract tests, 283 browser tests in Chromium (Phases 00 to 03) and 13 in Firefox and WebKit pass, as do types, lint, formatting, the generated API types and both production builds. Axe finds nothing on the tested pages and in the nine open dialogs above. Pull request 3 has the commit and the run on GitHub.

**What was not tested:** Safari itself, a real phone or tablet, and a screen reader. WebKit is the engine of Safari, but not Safari.

**Changed expectations of earlier tests:** the overview counts 14 classes instead of 64, and the first uncovered class is Class 8, Section B instead of C, because the old values were the wrong data. The test for a class without a routine now takes the routine away first. Two tests were made certain: one waited for no focus before pressing a key, and one of Phase 02 could change the account while a search was still on its way. No test was removed, skipped or weakened.

### The last three points

The owner asked for the three points that were still open. An independent review of this part is still to come.

**1. Buttons that respond late: better in English, hardly in Bangla, not gone**

- Two parts that most pages do not need at first, short messages and the animation of lists, no longer load with every page. That is 44 KB less script on most pages, and 18 KB less on the overview, which uses the animation.
- English pages loaded the whole Bengali font, 105 KB, for one word on the language button. They now load 2 KB with just those letters. The word looks the same.
- A browser prepares its rules for a language the first time it needs them, which took about 170 ms in the middle of starting a page. It now happens while the phone waits for scripts.
- On a phone the hidden side menu is no longer made ready before the page itself. The icon of the browser tab has 17 KB instead of 54.
- The wait for the remaining scripts, and React making the page ready, are what is left. Loading the later steps of the admission form separately was tried, gained nothing, and was taken out again.

**2. The first tap on the admission form: still open, not reliably below 200 ms**

A tap on a class no longer draws the whole form again, only the first step. For a time the questions that follow were also drawn a moment after the mark. That was quicker (176 to 184 ms in the median), but GitHub's two phone tests of the form failed on both tries: a quick second tap missed the question that was not there yet. The tests were right, so this part was taken out again. Without it, seven visits gave a median of 256 before and 200 ms now in English, and 200 before and 240 ms now in Bangla, with single taps between 112 and 304 ms. That is no dependable gain. Buttons on this page do respond earlier, by 0.38 s in English and 0.24 s in Bangla.

**3. Reasons of Phase 02: refused, no longer cut**

- **Before:** the stand-ins for the server kept the first 500 letters of a reason, a note or a message and dropped the rest without a word. The field for one student of a promotion cut a pasted note after 300 letters in the page itself.
- **Now:** all 19 such changes in admissions, students, guardians and promotions, and the lines of a promotion, answer 422 with the field, `too_long` or `malformed`. Nothing is saved. Who may not change the record gets the same answer as before and learns nothing about the length. The contract has the limit, and the forms count letters and say in both languages what is too long. Some of these forms stopped at 300 letters and spoke of 120. All of them now have the 500 of the records.
- **Tests:** `tests/unit/reasons.test.ts` (77) sends each change at the limit, over it, as something that is no text, and without the right to it, and compares all saved records. With the old behaviour put back, 20 more of them fail. One new browser test pastes 501 letters, and the test of a promotion does so too.

**Two more silent cuts, corrected afterwards:** of more than 12 documents in one application or answer only 12 were read, and the name of an import file was shortened to 120 letters. Both now answer 422 (`documents: too_many_documents`, `fileName: too_long`) and save nothing. The import page says so before anything is sent. The family's form offers one file for each of six kinds, so it cannot reach 12.

**Before and after.** Old and new build in turns on the same computer, same script steps, same simulated phone. Median of three visits, seven for the admission form and nine for the overview in Bangla. Single visits differ by up to half a second, so a difference of 0.2 s says little. The largest text appears when it did before.

| Page                       | Buttons respond, before | Now    | Tap, before | Now    | Script, before and now |
| -------------------------- | ----------------------- | ------ | ----------- | ------ | ---------------------- |
| Sign in, English           | 3.87 s                  | 3.22 s | 104 ms      | 120 ms | 340, 296 KB            |
| Sign in, Bangla            | 3.54 s                  | 3.45 s | 72 ms       | 120 ms | 340, 296 KB            |
| Overview, English          | 4.21 s                  | 4.05 s | 136 ms      | 120 ms | 330, 312 KB            |
| Overview, Bangla           | 4.41 s                  | 4.40 s | 104 ms      | 96 ms  | 330, 312 KB            |
| Classes, English           | 4.24 s                  | 4.00 s | 96 ms       | 104 ms | 332, 287 KB            |
| People, Bangla             | 4.19 s                  | 3.88 s | 176 ms      | 224 ms | 377, 332 KB            |
| Admission form, English    | 3.88 s                  | 3.50 s | 256 ms      | 200 ms | 355, 311 KB            |
| Admission form, Bangla     | 3.99 s                  | 3.74 s | 200 ms      | 240 ms | 355, 311 KB            |
| Student list, English      | 4.04 s                  | 3.64 s | 120 ms      | 112 ms | 327, 283 KB            |
| Student list, Bangla       | 4.24 s                  | 4.36 s | 120 ms      | 88 ms  | 327, 283 KB            |
| Student profile, English   | 4.02 s                  | 3.56 s | 136 ms      | 144 ms | 387, 343 KB            |
| Student profile, Bangla    | 4.25 s                  | 4.29 s | 136 ms      | 96 ms  | 387, 343 KB            |
| Academic overview, English | 4.02 s                  | 3.75 s | 176 ms      | 136 ms | 331, 287 KB            |
| Academic overview, Bangla  | 4.67 s                  | 4.62 s | 136 ms      | 112 ms | 331, 287 KB            |
| Routine builder, English   | 4.10 s                  | 3.69 s | 64 ms       | 32 ms  | 359, 315 KB            |
| Routine builder, Bangla    | 4.27 s                  | 4.49 s | 40 ms       | 72 ms  | 359, 315 KB            |
| Routines, English          | 4.32 s                  | 4.00 s | 192 ms      | 168 ms | 333, 289 KB            |
| Routines, Bangla           | 4.78 s                  | 4.11 s | 176 ms      | 128 ms | 333, 289 KB            |

**Results.** 757 unit and contract tests pass, as do types, lint and formatting. No test was removed or weakened. The browser tests in Chromium, Firefox and WebKit and the live build run on GitHub, see pull request 3. Safari itself and a real phone were not tested.

### Performance

These are the figures of the final hardening. [The last three points](#the-last-three-points) has newer ones for buttons and taps.

Same script and simulated phone as before: median of three visits, 4× slower processor, 1.6 Mbit/s, 150 ms delay. Lab figures from one computer in use, not field data. Neither the script nor the delay built into the demo was changed for the comparison.

| Page                       | LCP before   | LCP now   | Buttons respond | Tap    | Layout shift | Script |
| -------------------------- | ------------ | --------- | --------------- | ------ | ------------ | ------ |
| Academic overview, English | 2.2 to 2.3 s | **1.7 s** | 4.3 s           | 112 ms | 0.000        | 331 KB |
| Academic overview, Bangla  | 2.7 to 2.9 s | **2.0 s** | 4.7 s           | 152 ms | 0.003        | 331 KB |
| Routine builder, English   | 1.7 s        | **1.8 s** | 4.2 s           | 72 ms  | 0.001        | 359 KB |
| Routine builder, Bangla    | 2.2 s        | **1.9 s** | 5.0 s           | 64 ms  | 0.085        | 359 KB |
| Routines, English          | 2.0 s        | **1.9 s** | 4.9 s           | 168 ms | 0.000        | 333 KB |
| Routines, Bangla           | 2.2 to 2.3 s | **1.8 s** | 3.7 s           | 128 ms | 0.035        | 333 KB |

Every page meets the 2.5 s target. In four measurements of the final code the overview in Bangla took 2.0 to 2.3 s.

What made the difference on the overview:

- The list of years and classes was requested twice, one after the other, on every page that needs it. The overview is now asked for at the same time as that list. The first byte comes after 0.44 s instead of 0.74 s.
- Bangla pages loaded a second Latin font of 26 KB, and looked for fonts on the device before drawing.
- The demo put its records together again for each request, which took 45 ms each time. It does this once now. A real backend does not have this cost, so this part of the gain belongs to the demo only.

Pages of earlier phases, measured in the same run:

| Page                                | LCP documented | LCP now    | Tap        |
| ----------------------------------- | -------------- | ---------- | ---------- |
| Sign in, English and Bangla         | 1.3, 1.4 s     | 1.2, 1.4 s | 88, 64 ms  |
| Overview, English and Bangla        | 1.4, 1.9 s     | 1.7, 1.8 s | 96, 112 ms |
| Classes, English                    | 1.7 s          | 2.0 s      | 88 ms      |
| People, Bangla                      | 1.7 s          | 1.7 s      | 136 ms     |
| Admission form, English and Bangla  | 1.4, 1.6 s     | 1.3, 1.4 s | 224, 88 ms |
| Student list, English and Bangla    | 1.8, 2.1 s     | 1.6, 1.9 s | 96, 104 ms |
| Student profile, English and Bangla | 1.5, 1.9 s     | 1.5, 1.6 s | 88, 80 ms  |

Two pages, the school's overview and the classes in English, were 0.3 s slower than documented on another day. The overview took 1.4 s in an earlier run of this same day, so this lies within the usual variation. The first tap on the English admission form varied between 120 and 224 ms in five measurements, so it is not safely below 200 ms. Phase 02 noted 208 ms.

### Known limitations

- The mock API shows how the rules behave. **It protects nothing.** The backend has to enforce every one of them, with a lock where two people publish at the same time.
- Suggestions fill places one after another. They do not search for the best routine of a whole school, and a full week usually needs a few manual exchanges.
- Dragging works in the tested versions of Chromium, Firefox and WebKit. Clicking and the keyboard do the same everywhere.
- Two weeks in turn, lessons of divided groups and one teacher for two sections at the same time are not supported. A double lesson is two lessons in a row.
- A routine belongs to one section. A collision with a draft of someone else is a recommendation until one of the two is published.
- Files of homework are only described. Nothing is uploaded, and nobody can hand in anything.
- Nobody gets a message about a new routine or a substitute outside the app.
- Unsaved work of a draft is kept in its browser tab only. It is gone when the tab is closed.
- Who is away today is sample data until attendance is real.
- The limits listed for earlier phases about browsers, screen readers, hosting and the fixed clock still apply.

### Questions for the review

- Should a class teacher be able to record progress for the whole section?
- Should a published routine be changeable on the same day, for example after a teacher leaves? Today a new version starts on the next day if one is already running.
- Should a substitute need the approval of a second person?

### Previews

Desktop is 1440px wide, tablet 768px and mobile 390px.

| Desktop, English                                                     |                                                                      |
| -------------------------------------------------------------------- | -------------------------------------------------------------------- |
| ![Academic overview](previews/phase-03/overview-desktop-en.png)      | ![Routine builder](previews/phase-03/builder-desktop-en.png)         |
| ![A conflict explained](previews/phase-03/conflicts-desktop-en.png)  | ![Publishing a routine](previews/phase-03/publish-desktop-en.png)    |
| ![A published routine](previews/phase-03/routines-desktop-en.png)    | ![A teacher's own routine](previews/phase-03/teacher-desktop-en.png) |
| ![Substitute teachers](previews/phase-03/substitutes-desktop-en.png) | ![Syllabus and progress](previews/phase-03/syllabus-desktop-en.png)  |
| ![Lesson plans](previews/phase-03/planning-desktop-en.png)           | ![Planning calendar](previews/phase-03/calendar-desktop-en.png)      |
| ![Periods and rules](previews/phase-03/periods-desktop-en.png)       | ![Homework and classwork](previews/phase-03/homework-desktop-en.png) |

| Tablet, English                                                     |                                                                    |
| ------------------------------------------------------------------- | ------------------------------------------------------------------ |
| ![Academic overview](previews/phase-03/overview-tablet-en.png)      | ![Routine builder](previews/phase-03/builder-tablet-en.png)        |
| ![Substitute teachers](previews/phase-03/substitutes-tablet-en.png) | ![Syllabus and progress](previews/phase-03/syllabus-tablet-en.png) |

| Mobile, Bangla                                                   |                                                                     |                                                                     |                                                                     |
| ---------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------- |
| ![Academic overview](previews/phase-03/overview-mobile-bn.png)   | ![Routine builder](previews/phase-03/builder-mobile-bn.png)         | ![A conflict explained](previews/phase-03/conflicts-mobile-bn.png)  | ![Publishing a routine](previews/phase-03/publish-mobile-bn.png)    |
| ![A published routine](previews/phase-03/routines-mobile-bn.png) | ![A teacher's own routine](previews/phase-03/teacher-mobile-bn.png) | ![Substitute teachers](previews/phase-03/substitutes-mobile-bn.png) | ![Syllabus and progress](previews/phase-03/syllabus-mobile-bn.png)  |
| ![Lesson plans](previews/phase-03/planning-mobile-bn.png)        | ![Planning calendar](previews/phase-03/calendar-mobile-bn.png)      | ![Periods and rules](previews/phase-03/periods-mobile-bn.png)       | ![Homework and classwork](previews/phase-03/homework-mobile-bn.png) |

## Phase 02: Admission and Student Management

Status: **approved** and merged into `main` at `9e5b071` ([pull request 2](https://github.com/Safayet-shawon/school/pull/2)). Nothing has been deployed.

### Completed

| Batch | What it holds                                                                                           |
| ----- | ------------------------------------------------------------------------------------------------------- |
| 02-A  | Contract, saved records, permissions, admission settings, the public form and the progress page         |
| 02-B  | Admission overview, applications, review, documents, assessment, decisions, waiting list, reopening     |
| 02-C  | Enrollment in one step, rules for student IDs and rolls, printable registration confirmation            |
| 02-D  | Student directory and profile, corrections, status, documents, achievements, history                    |
| 02-E  | Guardian requests, verification, ending access, a student's own record and a guardian's linked children |
| 02-F  | Import of students, enrollments and guardian requests, promotion, completing school and former students |
| 02-G  | One journey through all of it, isolation and regression tests, measurements, previews and documents     |

The states each record goes through and the rules for them are in [API contracts](API_CONTRACTS.md#admission-and-students-the-rules). Who may do what is in [Permissions](PERMISSIONS.md#admission-and-students).

### Decisions

| Decision                                                                  | Reason                                                                                                            |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| A student is a person with an account, and an enrollment is separate      | The name and ID are kept once. Profile, accounts and sign-in always agree, and old years stay as they were        |
| Year, class, group, shift and campus follow from the section              | A combination that does not exist cannot be saved                                                                 |
| Outside someone's part of the school the answer is 404, not 403           | A refusal must not confirm that a record exists                                                                   |
| An application is looked up with a random reference and the date of birth | Neither can be guessed from the other, and the answer is the same whichever is wrong                              |
| A guardian link gives nothing until a person has verified it              | A name, phone number, email address or student ID proves nothing                                                  |
| A guardian is not told who else is linked                                 | It can be a sensitive matter in a family                                                                          |
| An accepted applicant holds a seat                                        | Otherwise more could be accepted than a class can take                                                            |
| Exceptions are possible, with a reason, and marked in the history         | Schools make them. Hidden exceptions are worse than visible ones                                                  |
| Promotion is all or nothing. An import adds each good row on its own      | A half-promoted section is hard to repair. A file with one wrong row should not hold back the others. Both say so |
| No promotion is suggested from results                                    | There are none before Phase 06. The page says so, and a person decides for each student                           |
| Attendance, results, fees and discipline are named, not shown             | An empty or invented figure would mislead                                                                         |
| Class teachers get no access to student records yet                       | What they need for their own section belongs with the teacher panel in Phase 04                                   |

### Assumptions to confirm with the school

- Who reviews, who decides, and whether one person may do both
- Which documents each class needs, whether there is an assessment, and how the waiting list is used
- The form of student IDs (`STU-00000` in the samples), and whether a roll is unique in a section or in a class
- What counts as proof for a guardian, and who may end access
- That a promoted student normally keeps the section letter and roll, and that nobody below the last class can complete school
- How long applications that led to nothing are kept
- All Bangla text, which needs a native reader's review
- Dates, seats and questions of every admission, which are invented

### Test results

Run on 26 December 2026, Windows 10, Node 24, Chrome, on production builds.

| Check                                           | Result                                                          |
| ----------------------------------------------- | --------------------------------------------------------------- |
| Generated API types match the contract          | Pass                                                            |
| Type check, lint with zero warnings, formatting | Pass                                                            |
| Unit and contract tests                         | 372 of 372 pass. Phase 01 had 223                               |
| Browser tests                                   | 185 of 185 pass, none flaky. Phase 01 had 109                   |
| GitHub checks on `f2d220a`                      | All five pass: 372 unit and 185 browser tests, none flaky       |
| Accessibility (axe, WCAG 2.2 AA)                | No violations on 50 pages, in both languages, at 390 and 1440px |
| Sideways scrolling                              | None at 360, 390, 768, 1024 or 1440px on those pages            |
| Production build                                | Pass in mock and live modes                                     |
| Demo data in the live build                     | None in 147 browser files, and no mock address on the server    |

One browser test follows a child through everything: application, review, documents, decision, enrollment, directory and accounts, guardian verification, the guardian's own view, and the end of that access. Refused requests are compared with the saved records before and after. Isolation is tested between schools, between parts of a school, between guardians, and after a change of account, including what stays in the browser.

**Found by testing and fixed:**

- Opening a record right after typing in a search did nothing. The late address change cancelled the opening. This concerned every list, also those of Phase 01.
- The search box kept its text when the menu opened the same list again.
- **A regression in Phase 01:** the form for giving access found nobody. It read the first twenty accounts and then left out students and guardians, which fill the whole first page now that a school has hundreds. The API leaves them out first now.
- On a tablet the student directory was 80px too wide and the admission settings 11px. Their labels repeated the column titles; they are shorter now.
- The school's name in the header of the public pages had a spoken name that left out part of the visible text.
- Opening the filters on a phone took about 240 to 310 ms. The button answers first now, in about 110 to 130 ms.
- A promotion draft said "passed" in Bangla, although no results are known.
- `corepack pnpm check` stopped at once on a computer without a global pnpm, although the README promises that none is needed.
- The live build carried one fictional name, in the sample table of the component showcase. The live check looks for the people and records of this phase as well now.
- The contract test sometimes ran out of time on a busy computer. It prepares each schema once now and is about twenty times faster.

### Performance

Same script and simulated phone as before: median of three visits, 4× slower processor, 1.6 Mbit/s, 150 ms delay. Lab figures from one computer, not field data.

| Page                     | LCP       | Buttons respond | Tap    | Layout shift | Script | Same page under load |
| ------------------------ | --------- | --------------- | ------ | ------------ | ------ | -------------------- |
| Admission form, English  | **1.4 s** | 3.9 s           | 208 ms | 0.000        | 354 KB | 1.5 to 2.0 s         |
| Admission form, Bangla   | **1.6 s** | 4.2 s           | 208 ms | 0.001        | 354 KB | 1.6 to 2.4 s         |
| Student list, English    | **1.8 s** | 3.9 s           | 120 ms | 0.000        | 326 KB | 1.7 to 2.9 s         |
| Student list, Bangla     | **2.1 s** | 4.6 s           | 104 ms | 0.005        | 326 KB | 2.1 to 3.7 s         |
| Student profile, English | **1.5 s** | 3.8 s           | 104 ms | 0.002        | 384 KB | 1.5 to 2.0 s         |
| Student profile, Bangla  | **1.9 s** | 4.5 s           | 136 ms | 0.006        | 384 KB | 1.9 to 2.9 s         |

Every page meets the 2.5 s target on a quiet computer. **With other programs running, some runs missed it:** the student list in both languages and the profile in Bangla. The last column shows the other runs of the same day, so these pages have little room to spare.

The approved `main` was built and measured beside this branch to see whether older pages became slower. The ranges cover every run of the day, quiet or not. They overlap, so no clear slowdown was found:

| Page             | Phase 01, as documented | `main`, same day | This branch, same day |
| ---------------- | ----------------------- | ---------------- | --------------------- |
| Overview, Bangla | 1.9 s                   | 1.8 to 4.0 s     | 1.9 to 3.6 s          |
| People, Bangla   | 1.7 s                   | 1.7 to 3.4 s     | 2.0 to 3.1 s          |

**Still slow:** as in earlier phases, a page can be read two to three seconds before its buttons respond. The first tap on the admission form takes just over the 200 ms usually called good. No real phone or network was used, and a real backend adds its own response time.

### Corrections after the independent review

The review of commit `74786de` did not approve the phase. It named three problems, and GitHub's browser checks had failed. The checks on this computer had passed and missed all three.

**1. A student or guardian account could become an administrator.** The form did not offer it, but the API accepted it. `/access/preview` and `/access/assignments` share one rule now that looks at the kind of account. It covers every staff role and delegations. A refusal is 403 with `account_not_eligible` and changes nothing: the tests compare all saved records before and after. A wrong role that is already in the records gives nothing either.

**2. The application from a phone in Bangla was refused.** The form did not lose a tick. The next step opens a moment after "Continue" is pressed. The test read the list of boxes at once, found none, and pressed "Send" without any consent. The form was right to refuse. With both boxes ticked, by the box or by its text, it was sent every time. Two desktop tests had the same fault. The tests wait for the step now and check every box after pressing it. Looking for the cause showed five real faults in the form, which are fixed:

- "Continue" could be pressed again while the next step was opening. The same step then stood twice in the history. The button stays busy now until the step is there.
- The message about the consents stayed after both boxes were ticked. A marked answer is checked again as soon as it changes, on every step.
- A missing consent was not pointed out. The form goes to the first empty box now, marks it, and screen readers read the reason.
- The browser's "back" from the second step to the first changed the address but not the page.
- If the school closed the admission while a family was filling in the form, the explanation showed for a moment. Then a general page replaced it, together with everything the family had written. Both stay now.

**3. The list of applications was too wide on a tablet.** Its table needed 642px and had 622px, on every computer. The margin of the page hid this from the test. Letters are slightly wider on Linux, so there it showed. Between 768 and 1279px the next step stands under the status now, and nothing is left out. All tables have a little more room between 768 and 1023px. The width test looks at every table and its panel as well, not only at the page.

**Repeating the tests.** One green run does not show that a test is reliable. The tests that had failed were therefore repeated several times, and 3 of 30 runs failed. Two of them were the fault with the closed admission above. The third looked for the score "72" on the family's page and found it in a random reference, `APP-HB72-ED5D`; it leaves the reference out now. After both corrections 32 of 32 repeated runs passed.

GitHub then reported one more flaky test on `8ce779e`, although all its checks were green: after a change of account the last person's list stayed on the screen. The page notices another account with its next request, as designed in Phase 00. The click in this test went back to a list that was already loaded, so there was no request. The test asks for something new now and expects the refusal, 409. After that every test of behavior ran three times in a row: 255 of 255 passed.

The new checks were also run against the code of the reviewed commit. The three for the form and the table fail there, and so do 35 of the 55 new tests for roles. The other 20 guard what has to keep working: staff can still receive every staff role, and a teacher who is also a parent keeps both.

### Known limitations

- The mock API shows how the rules behave. **It protects nothing.** The backend has to enforce every one of them.
- Sign-in, invitations and messages are simulated. A guardian is verified by a person in the office; no code or identity service is involved.
- No file is kept. The demo records the kind, type and size of a document. Viewing, virus checks and private storage need the backend.
- Nothing limits how often the public pages can be called. That is a duty of the backend.
- A half-written application is lost with a reload, on purpose: nothing about a child is kept in the browser.
- The overview's student totals and attendance are still the sample figures of Phase 00. They do not count the students added here.
- Requests to the demo API without the demo cookie share one set of records. Browsers always have their own.
- Imports add records and do not change existing ones. A promotion holds at most 300 students, and an import 500 rows.
- A guardian who starts to work at the school needs a separate staff account. The kind of an existing account cannot be changed.
- If someone else signs in from another tab, an open tab keeps showing what it had already loaded until its next request. That request is refused and the page is drawn again.
- Changes are written to the history. Refused attempts are not; the contract asks the backend for that.
- A short confirmation message can cover a button at the bottom of a phone for a few seconds.
- The limits listed for Phases 00 and 01 about browsers, screen readers, hosting and the fixed clock still apply.

### Questions for the review

- May the person who reviews an application also decide it?
- Should an administrator be able to enroll into a full section, with a reason? Today that is refused.
- Should a student's own record show the guardians linked to it? Today it shows those that are verified.
- Should a guardian who joins the staff be able to keep one account? Today a second one is needed.

### Previews

| Desktop, English                                                   |                                                                            |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| ![Public application form](previews/phase-02/apply-desktop-en.png) | ![Admission overview](previews/phase-02/admission-desktop-en.png)          |
| ![Applications](previews/phase-02/applications-desktop-en.png)     | ![Reviewing an application](previews/phase-02/review-desktop-en.png)       |
| ![Enrollment](previews/phase-02/enroll-desktop-en.png)             | ![Student directory](previews/phase-02/students-desktop-en.png)            |
| ![Student profile](previews/phase-02/student-desktop-en.png)       | ![Guardian links](previews/phase-02/guardians-desktop-en.png)              |
| ![Verifying a guardian](previews/phase-02/verify-desktop-en.png)   | ![Checking a student import](previews/phase-02/import-desktop-en.png)      |
| ![Promotion draft](previews/phase-02/promotion-desktop-en.png)     | ![A guardian's linked children](previews/phase-02/children-desktop-en.png) |

| Mobile, Bangla                                                    |                                                                      |                                                               |                                                                           |
| ----------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------- |
| ![Public application form](previews/phase-02/apply-mobile-bn.png) | ![Admission overview](previews/phase-02/admission-mobile-bn.png)     | ![Applications](previews/phase-02/applications-mobile-bn.png) | ![Reviewing an application](previews/phase-02/review-mobile-bn.png)       |
| ![Enrollment](previews/phase-02/enroll-mobile-bn.png)             | ![Student directory](previews/phase-02/students-mobile-bn.png)       | ![Student profile](previews/phase-02/student-mobile-bn.png)   | ![Guardian links](previews/phase-02/guardians-mobile-bn.png)              |
| ![Verifying a guardian](previews/phase-02/verify-mobile-bn.png)   | ![Checking a student import](previews/phase-02/import-mobile-bn.png) | ![Promotion draft](previews/phase-02/promotion-mobile-bn.png) | ![A guardian's linked children](previews/phase-02/children-mobile-bn.png) |

## Phase 01: School Administration

Status: **approved** and merged into `main` at `045002b`. Nothing has been deployed.

### Completed

| Batch | What it holds                                                                                                                      |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------- |
| 01-A  | Contract for administration, linked records with versions and history, institution settings, colours, campuses, grouped navigation |
| 01-B  | Years, sessions, terms, shifts, classes, groups, sections, subjects, subject plans with teachers, rooms, and a setup guide         |
| 01-C  | Calendar, and policies for attendance, grading, discipline, approvals and corrections                                              |
| 01-D  | Accounts, roles, comparison of permissions, scoped access, delegation, suspension, access history                                  |
| 01-E  | Imports from CSV, activity history, tests, measurements and documents                                                              |

### Decisions

| Decision                                                        | Reason                                                                                            |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| One set of saved records for pages, sessions and the API        | A change of access takes effect everywhere at once. There is no second list to forget             |
| A scope that cannot be proven narrower is refused               | Refusing too much is a nuisance. Granting too much is a breach                                    |
| `members.manage` and `access.delegate` can never be delegated   | Otherwise access could spread without the administrator knowing                                   |
| Records in use are never deleted                                | The history stays complete. They can be archived once nothing active depends on them              |
| A finished year is read-only, and can be reopened with a reason | Old results must not change by accident                                                           |
| Policies are versioned, and a new version never reaches back    | Results stay tied to the rules of their time                                                      |
| Own CSV reader, in the browser                                  | No outside service sees a file, and a password column is dropped before anything else can read it |
| Administration texts in their own files                         | Other workspaces do not download them                                                             |

### To confirm with the school

- Every policy value. They are samples, and each page says so until the school saves its own.
- What each role may do, and which roles may be changed
- The classes, shifts, subjects, rooms and calendar dates, which are invented
- EIIN, address and contact details, which are placeholders
- All Bangla text, which needs a native reader's review

### Test results

Run on 26 December 2026, Windows 10, Node 24, Chrome, on production builds.

| Check                                           | Result                                                          |
| ----------------------------------------------- | --------------------------------------------------------------- |
| Generated API types match the contract          | Pass                                                            |
| Type check, lint with zero warnings, formatting | Pass                                                            |
| Unit and contract tests                         | 223 of 223 pass                                                 |
| Browser tests                                   | 109 of 109 pass                                                 |
| Accessibility (axe, WCAG 2.2 AA)                | No violations on 27 pages, in both languages, at 390 and 1440px |
| Sideways scrolling                              | None at 360, 390, 768, 1024 or 1440px on those pages            |
| Production build                                | Pass in mock and live modes                                     |
| Demo data in the live build                     | None in 104 browser files, and no mock address on the server    |

All checks were repeated on the corrected code, including the full browser run. Performance was not measured again.

Found by testing and fixed: a next-step button too wide for a phone, date boxes that overlapped, buttons whose spoken name left out the visible text, a template whose example room already existed, and a section form that invited people to type the word "Section" twice.

### Performance

Same script and simulated phone as Phase 00: median of three visits, 4× slower processor, 1.6 Mbit/s, 150 ms delay. Lab figures from one computer.

| Page              | LCP       | Phase 00 | Buttons respond | Phase 00 | Tap    | Script |
| ----------------- | --------- | -------- | --------------- | -------- | ------ | ------ |
| Overview, English | **1.4 s** | 1.6 s    | 3.6 s           | 3.8 s    | 136 ms | 329 KB |
| Overview, Bangla  | **1.9 s** | 2.3 s    | 4.4 s           | 5.7 s    | 112 ms | 329 KB |
| Sign in, English  | 1.3 s     | 1.3 s    | 3.3 s           |          | 56 ms  | 336 KB |
| Sign in, Bangla   | 1.4 s     | 1.7 s    | 3.3 s           |          | 72 ms  | 336 KB |
| Classes, English  | 1.7 s     | New      | 4.0 s           | New      | 80 ms  | 328 KB |
| People, Bangla    | 1.7 s     | New      | 4.2 s           | New      | 160 ms | 368 KB |

Every page measured meets the 2.5 s target. The Phase 00 figures were not measured again on the same day, and results move between runs, so small differences mean little. The overview carries 8 KB more script than before, because the menu grew.

**Still slow:** a page can be read two to three seconds before its buttons respond. Most of that script is React, Next.js and the menu components.

### Corrections after the independent review

The review of commit `0b6702b` found four faults. Each was reproduced by a failing test before it was fixed. The tests are in `frontend/tests/unit/review.test.ts`, and every refusal is checked to leave the saved records of all three schools unchanged.

| Fault found                                                                                           | Correction                                                                                                                                                       |
| ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Someone limited to one shift received the sections and teachers of other shifts inside a subject plan | Plans are cut to the caller's part of the school in lists, on their own address and in what a change returns                                                     |
| `POST /members` linked a guardian from another school                                                 | The list of linkable people and the request use one rule: active staff only. Students, guardians, invited and suspended people get the same 404 as an unknown ID |
| A session could be shortened so that its terms fell outside                                           | Refused with `cuts_records`. A session with terms cannot move to another year either                                                                             |
| A delegation could end on 31 November                                                                 | One check for real calendar days, used by delegations, years, sessions, terms, events, notices, policies and forms                                               |

Found while checking the same areas, and fixed as well:

- `/academics/reference` named every section to someone with a whole-school calendar permission but limited academic access.
- `/dependencies` showed a person limited to one shift who else holds access to a section.
- Changing a year ignored its sessions, and wrongly counted terms of a session that runs past the year.
- A term could be added to an archived session, and an archived year could return on top of another.
- A refused request could still save a new record counter. Now it saves nothing.
- At 768px the table was 23px too wide on the English access page and 4px on the Bangla rooms page. The earlier statement that nothing scrolls sideways was wrong: the test measured before the page had settled. The columns are closer together on tablets now, the test waits, and a separate measurement of 44 administration pages at nine widths found nothing too wide.
- A sign-in test sometimes counted the demo accounts before the list had opened. It waits now, and passed 18 of 18 repeated runs.

### Correction after the second review

The second review confirmed the four corrections and found one more fault, in commit `61572bd`.

- **Fault:** `/dependencies`, and the number of uses beside a record, included who holds access as soon as the caller could read every academic record. `members.view` was not checked.
- **Correction:** access is left out unless the caller has `members.view` for the whole school, whatever their academic scope. Tests cover campuses, years, shifts, classes, sections and subjects.
- **Found beside it:** a campus named its rooms and sections to someone with only `settings.view`, and a year named its calendar dates without `calendar.view`. Every item now needs the permission that opening it would need.
- **Phone tests:** two tests on GitHub passed only when repeated, because a 44px button measured 43.9999px. They now allow 0.01px. No button changed size.

### Known limitations

- Access rules are demonstrated by the mock API. **They are not security.** A real backend has to enforce them.
- Invitations and sign-in resets are simulated. Nothing is sent and no password is made.
- A logo can be tried in the preview but not saved, because file storage needs the live system.
- Policies and work areas are recorded. Only work areas, shifts and the attendance target already affect other screens; later phases apply the rest.
- Refused attempts to widen access are not written to the history. The contract asks the real backend to do it.
- The activity history cannot be exported yet.
- Imports only add records. They do not change existing ones.
- Reasons in the history appear in the language they were typed in.
- The limits listed for Phase 00 about browsers, screen readers, hosting and the fixed clock still apply.

### Previews

| Desktop, English                                                  |                                                                |
| ----------------------------------------------------------------- | -------------------------------------------------------------- |
| ![Colours](previews/phase-01/branding-desktop-en.png)             | ![Years and terms](previews/phase-01/years-desktop-en.png)     |
| ![Classes and sections](previews/phase-01/classes-desktop-en.png) | ![Calendar](previews/phase-01/calendar-desktop-en.png)         |
| ![Grading policy](previews/phase-01/grading-desktop-en.png)       | ![People](previews/phase-01/people-desktop-en.png)             |
| ![Roles compared](previews/phase-01/roles-desktop-en.png)         | ![Delegating](previews/phase-01/delegate-desktop-en.png)       |
| ![Checking an import](previews/phase-01/import-desktop-en.png)    | ![Activity history](previews/phase-01/activity-desktop-en.png) |

| Mobile, Bangla                                        |                                                 |                                                       |                                                   |                                                               |
| ----------------------------------------------------- | ----------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------- |
| ![Setup guide](previews/phase-01/setup-mobile-bn.png) | ![Years](previews/phase-01/years-mobile-bn.png) | ![Calendar](previews/phase-01/calendar-mobile-bn.png) | ![People](previews/phase-01/people-mobile-bn.png) | ![Activity history](previews/phase-01/activity-mobile-bn.png) |

## Phase 00: Foundation and Design System

Status: **approved** at commit `29e2844`. Nothing has been deployed.

### Completed

- Project foundation: strict TypeScript, section folders, ESLint, Prettier, environment settings, lockfile, tests
- Design system and component showcase
- Sign-in, recovery, session-expired and no-access screens, with simulated accounts
- Desktop and mobile shell: navigation, search, notifications, language, profile, workspace and demo switching
- School Administration dashboard, with working approvals, notices, teacher cover and attendance download
- OpenAPI contract, typed client, mock API, two fictional schools, and slow, failing and empty simulations
- English and Bangla throughout. The component showcase is English only, because it is internal.

### Final corrections

| Area          | What changed                                                                                                                                                                               |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Notices       | Readers get only notices for their own group or everyone, and never before the publication date. Authors see scheduled notices, marked as such                                             |
| Notifications | Read status is kept for each person. Marking one that a person never received is refused and changes nothing                                                                               |
| Demo data     | Saved for each browser and school. It survives reloads and account changes, and Demo → Reset demo data starts again                                                                        |
| Access        | Membership in each school, permissions with a scope, delegated administrators, assistant heads, class and subject teachers. Platform access is separate. See [Permissions](PERMISSIONS.md) |
| Tenancy       | The same school-and-person key is in the cache, in every request and behind the menus. A screen left open for someone else gets 409 and reloads                                            |
| Speed         | The overview's first records come with the page, and dialogs load later                                                                                                                    |
| Mobile        | A shorter timeline card, all three uncovered classes on the first screen, requests before the attendance chart, three classes with a button for the rest                                   |
| Checks        | GitHub Actions runs types, lint, formatting, unit, contract and browser tests, and both kinds of build                                                                                     |

Found on the way and fixed: pages now check their permission on the server and not only in the menu; an approval notification could link to a page that did not exist; a locked sign-in never opened again; long Bangla text spilled out of the timeline card.

### Decisions

Changing any of these later needs approval.

| Decision                                           | Reason                                                                                                                                                                             |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `frontend/`, `backend/` and one folder per section | Requested, so that anyone can find a part of the software by its name                                                                                                              |
| One app, one route tree, workspaces by role        | Shared components, and one place for access rules                                                                                                                                  |
| Institution and session resolved on the server     | Correct branding on first paint, and no institution ID trusted from the browser                                                                                                    |
| Contract first, types generated from OpenAPI       | Frontend and backend cannot drift apart unnoticed                                                                                                                                  |
| Mock at the network layer (MSW)                    | Screens do not know the API is simulated. **Changed in the final corrections:** the handlers moved from the browser to a server route, so data can be saved and sent with the page |
| Own components on Radix primitives                 | The brief suggested customised shadcn/ui. shadcn/ui is itself Radix plus styling, so this keeps the behaviour without its look                                                     |
| Semantic colour tokens only                        | A new school's branding cannot miss a component                                                                                                                                    |
| Hand-drawn SVG chart                               | One chart does not justify a charting library                                                                                                                                      |
| TypeScript 6 and ESLint 9, not the newest majors   | The Next.js lint rules do not support TypeScript 7 or ESLint 10 yet                                                                                                                |
| pnpm through Corepack                              | The version is pinned in the repository, with nothing installed globally                                                                                                           |

### Scope changes

- Library, student transfer, testimonials, certificates and student leave applications were removed at the client's request, in addition to transport. Phase 11 now covers school assets only.

### Assumptions to confirm

- Role permissions in [PERMISSIONS.md](PERMISSIONS.md)
- Two shifts (morning, day), Classes 6 to 12, seven periods, a 92% attendance target
- One time zone, Asia/Dhaka
- The Bangla spelling of the school's name, and all Bangla text, which needs a native reader's review
- The palette, which is a proposal and not a verified brand specification

### Test results

Run on 26 December 2026, Windows 10, Node 24, Chrome, on a production build.

| Check                            | Result                                                                                                                      |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Type check                       | Pass                                                                                                                        |
| Lint, zero warnings allowed      | Pass                                                                                                                        |
| Formatting                       | Pass                                                                                                                        |
| Unit and contract tests          | 98 of 98 pass                                                                                                               |
| Browser tests                    | 54 of 54 pass                                                                                                               |
| Accessibility (axe, WCAG 2.2 AA) | No violations on 9 pages, in both languages, at 390 and 1440px                                                              |
| Sideways scrolling               | None at 360, 390, 768, 1024 or 1440px on those pages                                                                        |
| Production build                 | Pass in mock and live modes                                                                                                 |
| Demo data in a live build        | None in browser files and no mock address on the server. `pnpm test:live` checks this, and was seen to fail on a demo build |

Problems found by testing and fixed: three controls whose spoken names left out their visible text, shift buttons 4px too short for touch, colliding chart dates, US-style dates, and Latin digits in Bangla room numbers.

Found in review and fixed: sign-in failed in browsers that refuse service workers, so the mock API now runs inside the page. Pressing Sign in before the page was ready could also put the password in the address; those forms now stay closed until the page is ready, and never use the address.

### Performance

Median of three fresh visits on a simulated phone: 4× slower processor, 1.6 Mbit/s, 150 ms delay. `pnpm measure` repeats it. These are lab figures from one computer, not field data.

**Largest paint (LCP), target 2.5 s:**

| Page              | Documented before | Old build, measured again | Final build |
| ----------------- | ----------------- | ------------------------- | ----------- |
| Overview, English | 6.6 s             | 4.4 s                     | **1.6 s**   |
| Overview, Bangla  | 7.2 s             | 5.1 s                     | **2.3 s**   |
| Sign in, English  | 1.3 s             | 1.3 s                     | 1.3 s       |
| Sign in, Bangla   | 1.5 s             | 1.2 s                     | 1.7 s       |

The old build was measured again on the day of the corrections, with the same script, and was faster than first documented. The middle column is therefore the fair comparison. Results also move between runs. Across four runs of the new code, the English overview took 1.4 to 1.6 s and the Bangla one 1.8 to 2.3 s. Every run met the target, but Bangla has little room to spare.

**The rest of the overview, same runs:**

| Measure           | English, before | English, after | Bangla, before | Bangla, after |
| ----------------- | --------------- | -------------- | -------------- | ------------- |
| Figures visible   | 4.3 s           | 1.6 s          | 4.8 s          | 2.3 s         |
| Buttons respond   | 4.5 s           | 3.8 s          | 5.1 s          | 5.7 s         |
| Script            | 461 KB          | 321 KB         | 461 KB         | 321 KB        |
| Response to a tap | 80 ms           | 152 ms         | 80 ms          | 136 ms        |
| Layout shift      | 0.000           | 0.000          | 0.008          | 0.002         |

**Still slow:** on this simulated phone the page can be read about 2 to 3.5 s before its buttons respond. In Bangla that moment ranged from 4.2 to 5.7 s, so it is no better than before. Links work at once. A tap also takes longer than before, though it stays under the 200 ms usually called good. Most of the remaining script is React, Next.js and the menu components.

The first records come from the demo files on the same computer. A real backend adds its own response time to these figures.

### Known limitations

- Sign-in is simulated and is not security.
- The figures above come from one Windows computer with installed Chrome. GitHub Actions repeats the checks on Linux with Playwright's Chromium.
- Saved demo data needs a server that can write files, so it suits a computer or one long-running server, not a serverless host.
- Delegation and roles are demo records. There is no screen to manage them until Phase 01.
- The clock is fixed at 17 November 2026, 10:42.
- The date box follows the browser's own language and order, so the notice form also spells the date out below it.
- Tested in Chrome only. Firefox, Safari, real Android phones and screen readers have not been tried.
- axe finds only some accessibility problems, so a manual review is still needed.
- There is no strict Content Security Policy yet. It belongs with the real hosting setup.
- The emblem comes from a small banner image. A vector original would be sharper.
- Installing shows a warning that `openapi-typescript` expects TypeScript 5. It generates correct types.

### Remaining

Phases 03 to 15. Each starts only after the previous one is approved.

### Previews

| Desktop                                                  | Mobile                                                  |
| -------------------------------------------------------- | ------------------------------------------------------- |
| ![Overview in English](previews/overview-desktop-en.png) | ![Overview in English](previews/overview-mobile-en.png) |
| ![Overview in Bangla](previews/overview-desktop-bn.png)  | ![Overview in Bangla](previews/overview-mobile-bn.png)  |
| ![Sign in](previews/sign-in-desktop-en.png)              | ![Sign in in Bangla](previews/sign-in-mobile-bn.png)    |
| ![Shapla Model School](previews/shapla-desktop-en.png)   |                                                         |
