# Phase log

## Phase 01: School Administration

Status: **corrected after an independent review, awaiting final approval.** On branch `phase/01-school-administration`. Nothing is merged or deployed, and Phase 02 has not started.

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

Phases 02 to 15. Each starts only after the previous one is approved.

### Previews

| Desktop                                                  | Mobile                                                  |
| -------------------------------------------------------- | ------------------------------------------------------- |
| ![Overview in English](previews/overview-desktop-en.png) | ![Overview in English](previews/overview-mobile-en.png) |
| ![Overview in Bangla](previews/overview-desktop-bn.png)  | ![Overview in Bangla](previews/overview-mobile-bn.png)  |
| ![Sign in](previews/sign-in-desktop-en.png)              | ![Sign in in Bangla](previews/sign-in-mobile-bn.png)    |
| ![Shapla Model School](previews/shapla-desktop-en.png)   |                                                         |
