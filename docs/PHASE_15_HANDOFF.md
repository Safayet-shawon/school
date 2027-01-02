# Phase 15: final frontend and handoff to the backend

Status: **on `phase/15-final-frontend-qa`, from `main` at `0154e9e`. Waiting for independent review. Not merged, not deployed.** No backend work has started.

## What changed in this phase

- **A closed module is closed for the API as well.** Before, it only left the menu. The rights of a closed module now leave the session, so menus, pages and requests follow one rule. Requests that need no such right, such as one's own fees, are refused by their address. See [Modules](PERMISSIONS.md#modules).
- **Pages follow.** Portals leave out cards, tabs and requests of a closed module, and nobody is sent to a closed workspace after signing in. Results also leave the report about a student.
- **The app can be installed.** Each school has its own name, colour and emblem in the manifest. The service worker stores one file, `offline.html`. Pages, records and API answers are never stored. A line on the page says when the connection is gone.

Nothing was redesigned. No rule of finance, approval or accounting was changed.

## Feature status

Every area works in English and Bangla with fictional records. "Needs" is what the demo imitates.

| Area                                 | Frontend | Needs from the backend                                              |
| ------------------------------------ | -------- | ------------------------------------------------------------------- |
| Sign-in, sessions, roles, delegation | Complete | Real accounts, second factor, recovery, ending sessions             |
| School administration, academics     | Complete | Storage                                                             |
| Admission, students, guardians       | Complete | Private storage for documents, limits on public forms               |
| Teaching, attendance                 | Complete | Storage. Devices are an inbox of simulated punches                  |
| Discipline and meetings              | Complete | Delivery of messages                                                |
| Examinations, marks, results         | Complete | Storage, files for printing where wanted                            |
| Finance                              | Complete | bKash, Nagad and bank with signed callbacks, transactions           |
| Inventory, procurement, shop         | Complete | Transactions and locks on stock                                     |
| HR, payroll, staff portal            | Complete | Encryption of salaries, bank payout                                 |
| School assets                        | Complete | Storage                                                             |
| AI workspace                         | Complete | A provider. Texts come from templates now                           |
| Leadership, communications           | Complete | SMS, email and push, a job for scheduled notices                    |
| Zerosoft26 platform                  | Complete | Real tenants and domains, a job for renewals, subscription payments |

Outside the product on purpose: transport, library, certificates, testimonials and student leave.

## API readiness

- [`contracts/openapi.yaml`](../contracts/openapi.yaml) 0.17.1 describes every request the frontend makes. Version 0.17.1 adds the rule about modules in words. Paths, schemas and generated types are those of 0.17.0.
- Unit tests compare the answers of the demo with the contract. Use the same tests as acceptance criteria for a real server.
- `NEXT_PUBLIC_API_MODE=live`, `NEXT_PUBLIC_DEMO_TOOLS=false` and `NEXT_PUBLIC_API_BASE_URL` switch to a real server. `pnpm test:live` fails if such a build holds demo records or mock addresses.
- **No live server has answered this frontend yet.** Expect corrections when the first one does.

## What the backend must decide and enforce

1. **The school comes from the verified host and session**, never from a value the browser sends. Row-level security for every table of a school.
2. **Rights, scopes and modules on every request.** The frontend hides, it does not protect. Platform accounts have no school rights, and school accounts no platform rights.
3. **Repeated requests.** `submissionKey` and `version` need a unique key and a check inside the same transaction. Creating a notice, a campus or another setup record has no key yet.
4. **Payments are confirmed with the provider.** A callback has to work while the finance module is closed, or money that was paid is lost. The demo therefore does not close it.
5. **Sign-in and sessions:** protection against cross-site requests, CORS, passwords, limits on attempts and ending sessions. See [what the backend has to do](PHASE_15_HARDENING.md#what-the-backend-has-to-do).
6. **Scheduled jobs** for notices, renewals, reminders and the end of trials. The demo does these when somebody opens a page.
7. **Security headers at the host.** The app sends its own strict Content Security Policy. The host must pass it on unchanged, must not store pages, and adds HSTS.
8. **Icons.** The manifest uses the emblem of the school, 180 pixels for Rajarbag. Deliver 192 and 512 pixels and a maskable one.

## Known limitations

- Sign-in, payments, messages, devices and AI are simulated. The demo is not security and may not hold real records.
- Demo records need a server that can write files.
- Some English pages load the Bangla font because of the sign ৳.
- No screen reader, no real phone and no Safari on an Apple device has been used. Installing was checked with Chrome's own criteria, not on a phone.
- The installed app shows a message without a connection and nothing else. This is intended.

## Remaining risks

| Risk                                                                  | What helps                                                                                    |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| The server applies a rule differently from the demo                   | Run the contract and access tests against it, area by area                                    |
| A new right or address is added without its module                    | Add it to `platform/access/modules.ts` and `mocks/rules/modules.ts`, and to `modules.test.ts` |
| Real answers are slower than the demo, which runs on the same machine | Measure again with `pnpm measure` and real users                                              |
| Two people change money or stock at the same moment                   | Transactions and tests with parallel requests                                                 |
| Shared devices                                                        | End sessions on the server, and keep `no-store` on every answer                               |

## Checks

Run on one Windows computer with the installed Chrome. The full browser suite and the other engines are left to CI and the independent review.

| Check                                    | Result                                                                                                                                                                                            |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit and contract tests, all             | 2472 passed                                                                                                                                                                                       |
| Browser tests of the changed areas       | 211 passed: sign-in, portals, administration, students, teaching, finance, stock, HR, assets, platform, leadership, combined journeys, phones, accessibility of the start pages in both languages |
| Types, lint, format, demo and live build | Passed                                                                                                                                                                                            |
| Live build                               | No demo data and no mock routes                                                                                                                                                                   |
| Large records                            | The largest import, 500 rows with long names in Bengali, passed in the browser as part of the above                                                                                               |

The tests of HR and of assets that compare two schools were changed. The second school has neither module in its plan, so every request was refused before the rule they test. They now add the module first, and also hold the refusal without it. For the same reason Meghna no longer shows assets in the demo until the module is switched on.

One existing leadership test missed a click once, while two test runs shared the computer. It passed in the four runs after that.

**Speed on a simulated phone**, cold visit, median of three (`pnpm measure`), largest paint with a target of 2.5 s:

| Page                 | Seconds | Page           | Seconds |
| -------------------- | ------- | -------------- | ------- |
| `/en/login`          | 1.66    | `/en/finance`  | 2.24    |
| `/bn/login`          | 1.59    | `/en/hr`       | 1.94    |
| `/en/admin`          | 1.83    | `/en/guardian` | 1.91    |
| `/en/teacher`        | 1.83    | `/en/student`  | 2.48    |
| `/en/inventory/sell` | 1.74    | `/bn/student`  | 2.52    |

The student page has no room to spare. About a second of it is the waiting time the demo imitates. The guardian page answers taps 6.4 s after a cold start, and a tap in the shop takes 256 ms, above the 200 ms usually called good.
