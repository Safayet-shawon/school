# Phase 10.5B: interface, accessibility and performance

Status: **on `phase/10-5b-ui-performance-hardening`, from `main` at `ac7eab0`. The corrections are commit `c3c2e359631d2d11a72a2b454a79ad113cfd3857`; the one after it only adds this number. Waiting for independent review. Not merged, not deployed.** Phase 11 has not started. Security and the API belong to Phase 10.5A and are not changed here.

The audit report of Phases 00 to 10 that the assignment names was not attached and is not in the repository. Everything below was found again in the running software.

## What was wrong and is corrected

| Finding, with the route and width                                                                                             | Correction                                                                                                    |
| ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| The name of the school was cut in the header, `/bn/admin` at 320px, `/en/inventory/sell` at 390px for the workspace           | The name takes two lines, the workspace name is whole at 390px, and the menu shows the full legal name        |
| Nothing said that a row of tabs goes on sideways, `/en/admin/students` at 390px. An open tab far to the right was out of view | The row fades on the side where more follows, and the open tab is brought into view                           |
| In the shop a cashier on a phone saw neither cart nor sum while choosing, `/en/inventory/sell` at 390px                       | A bar with the sum stays at the foot and leads to the payment. Goods show how many are in the cart            |
| "Check and pay" with something missing said so out of sight                                                                   | The cursor goes to the first field that is wrong                                                              |
| The shop opened the keyboard of a phone at once and explained keys that a phone does not have                                 | Neither happens on a touch screen. A scanner or keyboard at a desk works as before                            |
| iPhones enlarge the page for fields with text below 16px, all forms                                                           | 16px on phones, unchanged from 768px                                                                          |
| `/en/hr` was 7px wider than a 320px screen                                                                                    | The payroll row wraps                                                                                         |
| `/en/admin` went off the page at 200% zoom                                                                                    | Actions and figures wrap                                                                                      |
| **Dragging a lesson failed in WebKit on Windows, every time**                                                                 | See below                                                                                                     |
| The browser test for sideways scrolling could not fail on a phone                                                             | `horizontalOverflow` compares with the real screen. Chrome widens `innerWidth` on phones, which hid the fault |
| `scripts/measure.mjs` counted layout shifts after a tap, and added up all others without windows                              | Measures as the metric is defined, cold and warm, with the other work on the computer written next to it      |
| Every page carried the words, form code or calendar of other parts                                                            | Split, see the sizes below                                                                                    |

Prices, stock, payments and permissions are not changed.

### Dragging in WebKit on Windows

WebKit on Windows passes only plain text, links and HTML from the start of a drag to its end. The builder used a type of its own, which was dropped on the way, also on an empty page without this product. So this is a limit of the browser, but the product relied on something not every browser does. The builder now remembers the lesson itself (`planning/builder/drag.ts`). The test is unchanged. Choosing a lesson and then a place, by press or by keyboard, still works.

### Before and after

| Before                                                                         | After                                                                        |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| ![Shop, 390px, before](previews/phase-10-5b/sell-en-390-before.png)            | ![Shop, 390px, after](previews/phase-10-5b/sell-en-390-after.png)            |
| ![Shop in Bangla, 360px, before](previews/phase-10-5b/sell-bn-360-before.png)  | ![Shop in Bangla, 360px, after](previews/phase-10-5b/sell-bn-360-after.png)  |
| ![Administration, 320px, before](previews/phase-10-5b/admin-bn-320-before.png) | ![Administration, 320px, after](previews/phase-10-5b/admin-bn-320-after.png) |
| ![HR, 320px, before](previews/phase-10-5b/hr-en-320-before.png)                | ![HR, 320px, after](previews/phase-10-5b/hr-en-320-after.png)                |
| ![Students, 390px, before](previews/phase-10-5b/students-en-390-before.png)    | ![Students, 390px, after](previews/phase-10-5b/students-en-390-after.png)    |

Wider screens after the change: [shop at 768px](previews/phase-10-5b/sell-en-768.png), [shop at 1024px](previews/phase-10-5b/sell-en-1024.png), [administration at 1440px](previews/phase-10-5b/admin-en-1440.png).

## Performance

Laboratory figures, not Core Web Vitals of real visitors. Production demo builds of `ac7eab0` and of this branch ran next to each other on one Windows computer: 390px, processor slowed 4 times, 1.6 Mbps, 150 ms latency.

### What is sent, compressed, in KB

| Page              | JavaScript before | after | HTML before (en or bn) | after     |
| ----------------- | ----------------- | ----- | ---------------------- | --------- |
| `/student`        | 309.6             | 290.9 | unchanged              | unchanged |
| `/guardian`       | 309.3             | 290.5 | unchanged              | unchanged |
| `/finance`        | 299.3             | 283.9 | 44.4 (bn)              | 35.0      |
| `/inventory/sell` | 308.6             | 293.7 | 43.5 (bn)              | 34.2      |
| `/hr`             | 290.6             | 275.2 | 48.0 (bn)              | 38.6      |
| `/login`          | 273.6             | 273.6 | 24.7 (bn)              | 15.2      |
| `/admin`          | 281.8             | 282.1 | 39.2 (bn)              | 29.4      |
| `/teacher`        | 267.4             | 267.6 | 64.9 (bn)              | 61.4      |

### How long it takes

Medians of three cold and three warm visits for each build, taken in turns. "Tap" is the slowest of one tap by the script, not the real INP.

| Page                 | LCP cold, s  | LCP warm, s  | Tap cold, ms | CLS, worst of cold and warm median |
| -------------------- | ------------ | ------------ | ------------ | ---------------------------------- |
| `/en/login`          | 1.56 to 1.71 | 0.70 to 0.58 | 64 to 80     | 0                                  |
| `/bn/login`          | 1.38 to 1.51 | 0.78 to 0.87 | 64 to 56     | 0.001                              |
| `/en/admin`          | 1.77 to 1.57 | 1.12 to 1.24 | 72 to 56     | 0                                  |
| `/en/teacher`        | 1.60 to 1.56 | 0.93 to 0.86 | 88 to 80     | 0                                  |
| `/en/finance`        | 1.89 to 1.92 | 1.28 to 1.20 | 64 to 64     | 0                                  |
| `/en/student`        | 2.29 to 2.42 | 1.51 to 1.48 | 32 to 40     | 0                                  |
| `/bn/student`        | 2.34 to 2.28 | 2.04 to 1.80 | 48 to 40     | 0.001                              |
| `/en/guardian`       | 1.52 to 1.67 | 1.06 to 0.99 | 56 to 16     | 0.030                              |
| `/en/inventory/sell` | 1.23 to 1.57 | 0.88 to 0.83 | see below    | 0                                  |
| `/en/hr`             | 1.50 to 1.56 | 0.83 to 0.94 | 40 to 32     | 0                                  |

- **Less is sent, but no page is measurably faster here.** Single visits to one page differ by more than the two builds do. Other programs took between 27% and 100% of the processor during these visits, so small differences mean nothing.
- **Every median is inside the targets** of 2.5 s, 0.1 and 200 ms. Single cold visits to the student portal went over 2.5 s in both builds: up to 2.83 s before and 2.89 s after.
- **A slower tap of our own was found and removed.** With the new bar, the first tap in the shop took 232 to 344 ms on a cold visit, because the graphics processor prepared the bar's shadow first. Without the shadow, five further visits gave a median of 88 ms, against 136 ms for the old build in the same session. The other figures were taken before this last change, which touches only that bar.
- **The start pages of student and guardian** already load in the fewest steps the pages need. Most of their wait is the demo server, which answers each request after 220 ms on purpose. Only the real backend can change that.
- **Fonts and images** are unchanged: 24 to 26 KB of fonts on English pages without amounts and 130 KB on the others, images of 5 to 11 KB, and hardly any movement while they load.

## Accessibility

The goal is WCAG 2.2 AA. Passing automated rules is not proof of it, and nobody has tested with a screen reader or with people who depend on one.

- **Automated:** axe with the rules of WCAG 2.0, 2.1 and 2.2 A and AA, at 320px, on 17 pages in both languages: no violations. This ran on the final build, together with the width at 320px and at 200% zoom on the same pages, also without findings.
- **By hand or by script:** school name and page width at 320px in seven workspaces and two languages, zoom of 200%, the order of focus from the sum to the payment and to the first wrong field, other ways than dragging, and reduced motion, which the design system already handles for everything.
- **Print:** receipt and payslip, each in both languages, are one A4 page with nothing cut off.

## Tests

Run on 1 January 2027 on Windows 10.

| Check                               | Result                                                     |
| ----------------------------------- | ---------------------------------------------------------- |
| Types, lint, format                 | Pass                                                       |
| Unit and contract tests             | 1,782 of 1,782 pass in 69 files                            |
| Browser tests, Chrome on a desktop  | 665 of 666 pass                                            |
| Browser tests, Chrome as a phone    | 134 of 134 pass                                            |
| Firefox, WebKit, WebKit as a phone  | 9 of 9, 9 of 9 and 3 of 3 pass, dragging included          |
| Demo build, live build, `test:live` | Pass. No demo data and no mock routes in 385 browser files |

**The one that failed** is "a week is edited with the keyboard alone". It fails now and then on the old code too: 2 of 6 times on each build. The test pressed the next key before the closing list had given the focus back, faster than a person can. It now first expects the focus to be back on the field, and every other expectation is as it was. It then passed 25 of 25 times, and its whole file passed. The complete run was not repeated after this change to the test.

New: `tests/e2e/hardening-mobile.spec.ts`, 18 tests. Five of them also ran on the old code. The three that reported a result there failed, as they should.

## What remains

- **Text twice as large on a phone.** At 200% zoom on a desktop the seven start pages fit. With doubled text on a 390px phone, six of eight start pages still scroll sideways in at least one language: administration (515px), finance (583px), shop (492px), guardian (448px), examinations (441px) and teacher (400px). This is beyond what AA asks, and needs work on many single rows and badges.
- **Workspace names** can still be shortened at 320px. The menu shows them in full.
- **The Bangla font on English pages.** The start pages of finance, shop, HR, student and guardian load it in English too, about 105 KB. The likely reason is the sign ৳. A small font file with only that sign could avoid it.
- **No figures from real visitors** and no measurement on a real phone or a deployed server.
- **When the books are refused**, the finance pages use the words of the discipline part for a few problems. The words are correct but general. Nothing was changed.

## For joining with Phase 10.5A

No file of Phase 10.5A is changed: nothing in `src/mocks`, `src/api`, `next.config` or the workflows. Files that both could touch:

- `frontend/src/app/[locale]/layout.tsx`: the words sent with every page. Only the problem words of `Portal` and `Discipline` remain there. New code that needs other words of these two outside their own pages has to add them.
- `frontend/tests/e2e/helpers.ts`: `horizontalOverflow` is stricter.
- `frontend/tests/e2e/academic.spec.ts`: one more expectation, see above.
- `frontend/messages/inventory/{en,bn}.json`: three new words.
- `docs/PHASE_LOG.md` is not changed on purpose. Its remark that dragging fails in WebKit on Windows no longer holds after this branch.
