# Phase 13: Leadership, analytics, central approvals and communications

Status: **on `phase/13-leadership-communications`, from `main` at `60911ad`. Waiting for independent review. Not merged, not deployed.** Developed beside Phase 14, without its branch.

SMS, email and phone notifications are **simulated**. There is no provider, no key and no request to another service.

## Routes

| Path                                                    | Shows                                                                                                                          | Right             |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------- |
| `/leadership`                                           | What needs attention, the oldest requests, figures of each area with the period before, attendance over time                   | `leadership.view` |
| `/leadership/approval-centre`, `/admin/approval-centre` | Requests of every area: waiting, approved, rejected, with reason, history and decision                                         | `leadership.view` |
| `/leadership/analytics`, `/admin/analytics`             | Reports: `?area=academic`, `attendance`, `discipline`, `finance`, `inventory`, `staff`, each with chart, tables, CSV and print | `leadership.view` |
| `/leadership/communications`, `/admin/communications`   | Notices by stage and audience. Below it `/new`, `/<noticeId>`, `/<noticeId>/edit`                                              | `notices.draft`   |
| the same with `/history`                                | Every simulated message, for notices and published guardian reports, with retry                                                | `notices.draft`   |
| the notices page of every workspace                     | New: “Message settings”, where a person switches phone notification, SMS and email on or off                                   | `notices.view`    |

Period, section, filters, search and page stand in the address, so a link opens the same view.

## Permissions

Two were added. Both can be limited to a shift, class or section.

| Permission        | Meaning                                           | Principal, administrator | Assistant head |
| ----------------- | ------------------------------------------------- | ------------------------ | -------------- |
| `leadership.view` | Dashboard, reports and approval centre            | whole school             | own shift      |
| `notices.draft`   | Write notices and see the history of the messages | whole school             | own shift      |

Neither opens a record by itself. A figure also needs the right of its area: `results.view`, `attendance.report` and `discipline.manage` for the sections somebody leads; `finance.view`, `inventory.view` and `staff_attendance.view` for the whole school. So an assistant head gets academic, attendance and discipline figures of the own shift, and 403 for the other three. Publishing still needs `notices.publish`.

## Rules

**Figures.** Counted from the saved records with every request, never stored. Days, weeks and months end today at the latest. Own dates may span up to 186 days. “No record” is never shown as zero. Sections stand in the order of their names; there is no ranking. Staff figures go by department, discipline figures are numbers without names.

**Approval centre.** It reads the records of each area and stores nothing. A decision is sent to the address the area already had (`sections/leadership/decide.ts`), so its rights, version check, second-person rule, reason and history apply unchanged. A request that cannot be decided says why. Rejecting always needs a reason. Supplier invoices are decided line by line, so the centre links to them. After a refusal the list is read again.

**Notices.** Draft → in review → scheduled or published → archived. Whoever sent a notice for review cannot approve it. Publishers may also release their own draft directly, as before. Going out needs both languages and at least one recipient. The same words to the same people are refused a second time. Archiving hides a notice from its readers. The notice form of earlier phases still works and ends in the same place.

**Recipients.** Audience, then classes or sections, then roles for staff. Guardians are reached through a verified link in force to a child in the section, staff through the sections they teach. An assistant head must name classes or sections of the own shift.

**Messages.** One per notice, person and channel; the ID is made of these three, so opening a page again or pressing twice sends nothing more. A published guardian report of Phase 12 gives one phone message to each linked guardian and appears in the same history. A failed message can be tried again up to three attempts in all. Right before each attempt the recipient is checked again; whoever lost the role or the link gets nothing. Which message “fails” follows from its ID, so the demo is always the same.

## Requests

The contract is version 0.16.0. Everything is added.

- `GET /leadership/overview`, `/leadership/reports/{area}`, `POST /leadership/exports`
- `GET /approval-centre`, `/approval-centre/{kind}/{recordId}`
- `GET /communications/options`, `/communications/deliveries`, `GET` and `PUT /me/communication-preferences`
- `GET` and `POST /communications/notices`, `GET` and `PUT /communications/notices/{noticeId}`, `POST …/steps`
- `POST /communications/reach`, `/communications/deliveries/retry`

## Limitations

- Question papers under review are not in the approval centre. Even their existence is confidential; they stay in the examination pages.
- Discipline clearance appears as a figure with a link, not as a request, because it is a review with several outcomes.
- An assistant head only finds requests the areas already let them decide or see, so the centre of the day shift is empty in the demo.
- Message settings do not hide a notice inside the app. They only stop the simulated messages.
- Scheduled notices are released when somebody next opens a communication page, because the demo has no background worker. Readers see them on their day regardless. A real backend needs a scheduled job.
- Only people with an account are counted and reached. Guardians without one are not.
- Stock value, dues, low stock and assets are as of today; the records keep no older state to compare with.
