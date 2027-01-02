# Phase 15: Final hardening

What an independent audit of Phase 15 found, what was changed, and what only the backend can do. Nothing here makes the demo secure: its sign-in is simulated.

## What was found and changed

| Finding                                                   | Change                                                                                                                                                                                                                                                                                        |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A sign-out that failed looked like one that worked        | With the real API, the sign-in page opens only after the server has ended the session, or says it had already ended. Otherwise a dialog says "You are still signed in" and offers to try again. Drafts, queries nobody is looking at and finished changes are dropped at once, in either case |
| Passwords and codes stayed in memory                      | They are no longer the variables of a mutation. They are held only while they are sent, and the form is emptied when it closes and after a wrong password. Password managers work as before                                                                                                   |
| No strict Content Security Policy                         | Every page has its own, with a nonce (`src/config/content-policy.ts`, `src/proxy.ts`)                                                                                                                                                                                                         |
| The page jumped while it loaded                           | The menu arrives after the content and had no place of its own in the grid. Its place is now held from the first paint, in every workspace (`app-shell.tsx`, `sidebar.tsx`)                                                                                                                   |
| Pages were wider than a phone with text at twice its size | Shared rules in `base.css` let columns shrink and rows wrap once a phone has little room for its text. Nothing is cut off or hidden. A few pages needed their own change                                                                                                                      |
| A live build could be made with demo tools switched on    | The build now stops                                                                                                                                                                                                                                                                           |

## Measurements

Both versions were built and measured the same way, on one Windows computer with installed Chrome.

**Layout shift (CLS) of the start pages on a cold load**, with an empty cache, a processor slowed down four times and a connection of 1.6 Mbit/s. The target is 0.10. The old shift did not happen on every load, because it depended on when the menu arrived. The figures are the worst of all loads: three before, and after the change nine on a desktop and six on a phone.

| Workspace    | Desktop before | Desktop after | Phone before | Phone after |
| ------------ | -------------- | ------------- | ------------ | ----------- |
| Admin        | 0.000          | 0.000         | 0.000        | 0.000       |
| Leadership   | 0.000          | 0.000         | 0.000        | 0.000       |
| Teacher      | 0.001          | 0.001         | 0.087        | 0.088       |
| Examinations | 0.000          | 0.000         | 0.000        | 0.000       |
| Student      | 0.634          | 0.000         | 0.000        | 0.000       |
| Guardian     | 0.333          | 0.068         | 0.030        | 0.030       |
| Finance      | 0.641          | 0.000         | 0.000        | 0.000       |
| Inventory    | 0.000          | 0.000         | 0.000        | 0.000       |
| HR           | 0.612          | 0.000         | 0.000        | 0.000       |
| Platform     | 0.596          | 0.000         | 0.000        | 0.000       |

A zero before the change only means that the shift did not show in three loads. Leadership reached 1.000 and inventory 0.792 in an earlier round, and the audit saw 1.000 for the teacher.

**How much wider than a 390 px phone the start pages are with text at 200%:**

| Workspace    | English before | Bangla before | After, both |
| ------------ | -------------- | ------------- | ----------- |
| Admin        | 125 px         | 127 px        | 0           |
| Leadership   | 12 px          | 0             | 0           |
| Teacher      | 10 px          | 0             | 0           |
| Examinations | 51 px          | 28 px         | 0           |
| Student      | 0              | 0             | 0           |
| Guardian     | 58 px          | 0             | 0           |
| Finance      | 193 px         | 114 px        | 0           |
| Inventory    | 14 px          | 3 px          | 0           |
| HR           | 0              | 0             | 0           |
| Platform     | 265 px         | 229 px        | 0           |

Of all 250 pages in the menus, 155 were too wide in English and 141 in Bangla. Now none is, and none is at 320 px with text of normal size.

## The policy

- Scripts need the nonce of the page. `strict-dynamic` lets those scripts load the rest of the app. There is no `unsafe-inline` and no `unsafe-eval` for scripts. Only `pnpm dev` allows `unsafe-eval`, which React needs there.
- Style sheets need the nonce too. The list of messages (sonner) knows none, so its sheet is allowed by its fingerprint. A unit test fails when an update changes that sheet.
- `style-src-attr 'unsafe-inline'` stays. School colours and the widths of bars are style attributes. They cannot run anything.
- Every page is made for its request. A cache that stores pages would repeat a nonce, so the host must not store them.
- `NEXT_PUBLIC_API_BASE_URL` at another address is added to `connect-src` and `img-src` by itself. Any other outside address, such as a payment page in a frame, has to be added on purpose.

## What the backend has to do

The frontend cannot do any of this, and the demo does not pretend to.

### Sessions and signing out

- Keep the session in a cookie with `HttpOnly`, `Secure`, `SameSite=Lax` and the `__Host-` prefix. Never send a token that scripts can read.
- Make a new session ID at every sign-in. End sessions after a time without use and after a fixed time in any case.
- `POST /auth/logout` ends the session on the server first, then clears the cookie and answers 204. Clearing the cookie alone is not enough, because a copy would still work. If ending fails, answer with an error and keep the cookie.
- Repeating it must be safe. Without a session, answer 401 `session_expired`, which the app takes as signed out. It tries once more after a lost connection or a 5xx answer.
- End all sessions of a person when the password changes or is reset, and when the account is closed or its rights are taken away. Administrators need a way to end the sessions of others.
- Send `Cache-Control: no-store` with every answer that holds records.

### Cross-site requests (CSRF)

- `SameSite` alone is not enough. For every request that changes something, check that `Origin` is the address of the app, and refuse it if it is missing or different. This includes signing in and out.
- Accept only `application/json`, and `multipart/form-data` where a file is sent. Never change anything on a `GET`.
- If the API is on another site, a token is needed as well. The contract and `src/api/client.ts` then have to carry it.

### CORS

- Serve the API from the same address, under `/api/v1`. Then no CORS header is needed, and none should be sent.
- If it has to be elsewhere, name the exact addresses of the app. With `Access-Control-Allow-Credentials: true`, never repeat whatever `Origin` was sent, and never allow `*` or `null`. Add `Vary: Origin`.

### Passwords

- The app asks for at least 8 characters and the contract says the same. That is a hint to the person, not a check. The server decides, and should refuse passwords known from leaks and accept at least 64 characters.
- Store them with Argon2id, or bcrypt where that is missing. Never log a password or a code, also not inside the body of a failed request.
- A recovery code works once, for a short time and for one request. It is stored as a hash. The answer is the same, and takes as long, whether or not the ID exists. The demo's fixed code must not exist there.
- People with rights over money, roles or all schools need a second factor. Neither the contract nor the screens have one yet.

### Limits on attempts

- Limit sign-in, recovery requests and codes by account and by address, and allow only a few tries for each code. Count on the server, in a store that all its instances share.
- Slow down before locking, so nobody can lock somebody else out on purpose. `account_locked` already has its message.
- Answer 429 with `Retry-After`. The contract has no code for it yet, so the app would show its general error and would not repeat the request by itself. Add a code such as `too_many_requests` to `Problem` when the limits are decided.

### At the host

- HTTPS only, with `Strict-Transport-Security`.
- Pass the policy of the app on unchanged, and add no second one.

## Results of the checks

Run on 2 January 2027 on Windows 10 with production builds.

| Check                                                           | Result                                                                                                                                                                                                     |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Types, lint, format, generated API types, secrets, `pnpm audit` | Passed                                                                                                                                                                                                     |
| Unit tests                                                      | 2499 passed                                                                                                                                                                                                |
| Browser tests in Chrome                                         | 938 of 940 passed in the full run. The two others found a mistake in the chart of the platform. After its repair, all 56 tests of the platform and of this hardening passed. The full run was not repeated |
| Firefox and WebKit                                              | 26 passed                                                                                                                                                                                                  |
| Live build                                                      | Made, holds no demo data and no mock route. With demo tools it stops                                                                                                                                       |
| Signing out in the live build, in Chrome                        | No connection, 500, a first try that got lost, 401 and 204 each did what is described above                                                                                                                |

## What is left

- Another open tab notices that somebody signed out only at its next request.
- JavaScript cannot wipe memory. The app lets go of a password as early as it can, and the browser decides when it is really gone.
- The rules for large text cover the pages, the menu at the bottom and the header. Dialogs and side panels scroll by themselves but were not checked one by one at that size.
- All start pages and menu pages were measured with large text, but not every record behind them.
- There is no real backend yet, so signing out was checked against answers made for the test.
- No real phone and no screen reader was used.

`node scripts/check-layout.mjs <address>` repeats the measurements against a demo build.
