# Phase log

## Phase 00: Foundation and Design System

Status: **built and corrected, awaiting final approval.** Nothing has been deployed.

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

Phases 01 to 15. Phase 01 starts only after approval.

### Previews

| Desktop                                                  | Mobile                                                  |
| -------------------------------------------------------- | ------------------------------------------------------- |
| ![Overview in English](previews/overview-desktop-en.png) | ![Overview in English](previews/overview-mobile-en.png) |
| ![Overview in Bangla](previews/overview-desktop-bn.png)  | ![Overview in Bangla](previews/overview-mobile-bn.png)  |
| ![Sign in](previews/sign-in-desktop-en.png)              | ![Sign in in Bangla](previews/sign-in-mobile-bn.png)    |
| ![Shapla Model School](previews/shapla-desktop-en.png)   |                                                         |
