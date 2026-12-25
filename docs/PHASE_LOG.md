# Phase log

## Phase 00: Foundation and Design System

Status: **built, awaiting approval.** The code is on GitHub. Nothing has been deployed.

### Completed

- Project foundation: strict TypeScript, section folders, ESLint, Prettier, environment settings, lockfile, tests
- Design system and component showcase
- Sign-in, recovery, session-expired and no-access screens, with simulated accounts
- Desktop and mobile shell: navigation, search, notifications, language, profile, workspace and demo switching
- School Administration dashboard, with working approvals, notices, teacher cover and attendance download
- OpenAPI contract, typed client, mock API, two fictional schools, and slow, failing and empty simulations
- English and Bangla throughout. The component showcase is English only, because it is internal.

### Decisions

Changing any of these later needs approval.

| Decision                                           | Reason                                                                                                                         |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `frontend/`, `backend/` and one folder per section | Requested, so that anyone can find a part of the software by its name                                                          |
| One app, one route tree, workspaces by role        | Shared components, and one place for access rules                                                                              |
| Institution and session resolved on the server     | Correct branding on first paint, and no institution ID trusted from the browser                                                |
| Contract first, types generated from OpenAPI       | Frontend and backend cannot drift apart unnoticed                                                                              |
| Mock at the network layer (MSW)                    | Screens do not know the API is simulated                                                                                       |
| Own components on Radix primitives                 | The brief suggested customised shadcn/ui. shadcn/ui is itself Radix plus styling, so this keeps the behaviour without its look |
| Semantic colour tokens only                        | A new school's branding cannot miss a component                                                                                |
| Hand-drawn SVG chart                               | One chart does not justify a charting library                                                                                  |
| TypeScript 6 and ESLint 9, not the newest majors   | The Next.js lint rules do not support TypeScript 7 or ESLint 10 yet                                                            |
| pnpm through Corepack                              | The version is pinned in the repository, with nothing installed globally                                                       |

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

| Check                            | Result                                                                                            |
| -------------------------------- | ------------------------------------------------------------------------------------------------- |
| Type check                       | Pass                                                                                              |
| Lint, zero warnings allowed      | Pass                                                                                              |
| Formatting                       | Pass                                                                                              |
| Unit and contract tests          | 44 of 44 pass                                                                                     |
| Browser tests                    | 44 of 44 pass                                                                                     |
| Accessibility (axe, WCAG 2.2 AA) | No violations on 9 pages, in both languages, at 390 and 1440px                                    |
| Sideways scrolling               | None at 360, 390, 768, 1024 or 1440px on those pages                                              |
| Production build                 | Pass in mock and live modes                                                                       |
| Demo data in a live build        | None in browser files. One server file holds the fictional accounts, but live mode never reads it |

Problems found by testing and fixed: three controls whose spoken names left out their visible text, shift buttons 4px too short for touch, colliding chart dates, US-style dates, and Latin digits in Bangla room numbers.

Found in review and fixed: sign-in failed in browsers that refuse service workers, so the mock API now runs inside the page. Pressing Sign in before the page was ready could also put the password in the address; those forms now stay closed until the page is ready, and never use the address.

### Performance

Median of three fresh visits on a simulated phone: 4× slower processor, 1.6 Mbit/s, 150 ms delay. These are lab figures from one computer, not field data.

| Page              | First paint | Largest paint | Layout shift | Tap response | Script |
| ----------------- | ----------- | ------------- | ------------ | ------------ | ------ |
| Sign in, English  | 1.3 s       | 1.3 s         | 0.000        | 80 ms        | 329 KB |
| Sign in, Bangla   | 1.5 s       | 1.5 s         | 0.001        | 80 ms        | 329 KB |
| Overview, English | 1.2 s       | 6.6 s         | 0.004        | 104 ms       | 462 KB |
| Overview, Bangla  | 1.3 s       | 7.2 s         | 0.002        | 152 ms       | 462 KB |

**The overview misses the 2.5 s target for largest paint on a first visit.** Its shell paints quickly, but its data waits for about 2.5 s of script download, then about 2 s of start-up on the slow processor, then the 88 KB mock API. A repeat visit shows data in about 2.1 s. Live mode drops only the mock API, so it will probably still miss the target. The remedy is to load the first dashboard data on the server and send less script, which needs a backend to measure properly.

### Known limitations

- Sign-in is simulated and is not security.
- Demo changes disappear on reload.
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

| Desktop                                                  | Mobile                                                 |
| -------------------------------------------------------- | ------------------------------------------------------ |
| ![Overview in English](previews/overview-desktop-en.png) | ![Overview in Bangla](previews/overview-mobile-bn.png) |
| ![Sign in](previews/sign-in-desktop-en.png)              | ![Sign in in Bangla](previews/sign-in-mobile-bn.png)   |
| ![Shapla Model School](previews/shapla-desktop-en.png)   |                                                        |
