# Phase 10.5A: security, API reliability and data integrity

Status: **on `phase/10-5a-security-hardening`, from `ac7eab0` on main. Waiting for independent review. Not merged, not deployed.** Phase 10.5B runs at the same time in its own worktree and was not touched.

**The audit report did not arrive with the brief.** It was not attached and is not in the repository. SEC-02 to SEC-07 were worked from their description in the brief. For SEC-08 to SEC-15 the brief names eight subjects without saying which number is which, so they are listed here by subject. Whoever has the report should compare it with this table.

## What was found and what was done

SEC-02 and SEC-04 to SEC-07 were first reproduced by running the unchanged code of `ac7eab0` with synthetic records. For SEC-03 a browser test shows that the browser refuses such a request. The rest was established by reading the code.

| Finding                                  | Result               | Expected                               | What the old code did                                                                                                                                                   | Now                                                                                                                                            |
| ---------------------------------------- | -------------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| SEC-02 Demo records of a missing owner   | **Confirmed**        | Nobody shares records                  | Every browser with a missing or damaged ID used one folder, `shared`. One approval without an ID changed the list for a browser with a damaged one, from 9 to 8 waiting | Without a proper ID a browser reads the starting records and can change nothing: 409 `context_changed`. The same answer brings a fresh ID      |
| SEC-03 Large changes                     | **Confirmed**        | 500 rows can be imported               | Every change was sent with `keepalive`, which browsers refuse above 64 KiB. It looked like a lost connection                                                            | `keepalive` only while all such bodies under way stay below 48 KiB, counted in bytes. For a larger one the browser asks before the page closes |
| SEC-04 Cookies                           | **Confirmed**        | A damaged cookie is ignored            | `%`, `%E0%A4%A` and `%ZZ` in any cookie ended in an unhandled error                                                                                                     | Left out. The other cookies still count. A name that comes twice has one meaning everywhere                                                    |
| SEC-05 Bodies                            | **Confirmed**        | 422, nothing changed                   | 83 of 292 operations failed with an unhandled error on broken JSON, `null` or `{}`. The code of an approval took any word as its decision                               | Every operation checks its body first. A failure inside answers 500 without its reason                                                         |
| SEC-06 Paging                            | **Confirmed**        | 422 for numbers without a meaning      | The older lists answered 200 with `page: 1.5`, `pageSize: 1.5` or `page: null`                                                                                          | One check for all 81 lists                                                                                                                     |
| SEC-07 Formulas in exports               | **Confirmed**        | No cell runs as a formula              | Two different rules. Neither saw a formula behind a blank, a line break, an invisible sign or a full-width `＝`; one also missed tabs                                   | One rule for both. Files can be imported again and give the same values. Real negative numbers stay numbers                                    |
| Session end, change of rights and school | **Partly confirmed** | The next person finds nothing          | Records stayed in the memory of the page until the next person signed in. Steps of a routine stayed after signing out                                                   | Both are removed on the sign-in and "session ended" pages. Changes of rights, person and school already worked                                 |
| Drafts on shared computers               | **Partly confirmed** | Drafts end                             | Removed on signing out, but never by age                                                                                                                                | Gone after 12 hours                                                                                                                            |
| Browser cache                            | **Confirmed**        | Answers with names are not kept        | No `Cache-Control` on any answer of the API                                                                                                                             | `private, no-store`, on errors as well. Pages had it already                                                                                   |
| Time limits and errors                   | **Partly confirmed** | Every wait ends, errors stay plain     | The browser gave up after 20 seconds, the server never. An error page of a gateway was taken for a problem of the API                                                   | 10 seconds on the server. What is not ours becomes a plain problem by its status                                                               |
| Security headers                         | **Partly confirmed** | Safe defaults                          | Four headers, no content policy                                                                                                                                         | `base-uri`, `form-action`, `frame-ancestors`, `object-src` and `Cross-Origin-Opener-Policy`. Scripts are still open, see below                 |
| Public admission form                    | **Partly confirmed** | Bad input is refused, abuse is limited | Wrong kinds of values were repaired or dropped without a word                                                                                                           | Refused by name. Limits per visitor need the backend                                                                                           |
| Dependencies and secrets                 | **Confirmed**        | CI notices both                        | Neither was checked. `pnpm audit --prod` finds nothing today                                                                                                            | A job `Dependencies and keys` in CI                                                                                                            |
| Live build without demo code             | **Refuted**          | No demo in a live build                | Nothing found. Only the files of the browser were looked at                                                                                                             | The files of the server are checked as well. `ADM-1001` is allowed in the texts, where the sign-in page shows it as an example                 |

Five more problems turned up through the new tests and are corrected:

- **A double click sent a change twice.** A button is drawn as busy a moment after the first click. With an import of 500 rows the browser test saw two requests. The second added no rows, but a record without a key or a version could have been made twice. The client now sends an equal change once while the first is unanswered, and gives both callers the same answer. It is never sent again by itself.
- **A period up to 31 December 9999 never ended.** The list of days ran until the memory was full, so one request could stop the demo server. The list now ends with the calendar, and the reports of discipline check the length of a period before listing its days.
- The school's week could be made to start on day `-1`, and whole numbers such as a class level could be sent as fractions.
- The grading policy accepted `null` as the point above which an optional subject counts.
- A policy of warnings sent as `null` was taken for "left out".

## Access and integrity across the modules

`hardening-access.test.ts` asks the same of **every** operation of the contract, with real IDs of the demo school where there are any:

- **No account:** every operation that the contract does not open answers 401.
- **Families:** a student and a guardian get 403 or 404 from every operation of the staff. This covers finance, purchasing, stock, the shop, HR, payroll, discipline, marks and all exports.
- **Other schools:** six staff accounts ask another school for the same IDs and never get a record of this one.

No hole was found. What each module has to guarantee was already tested and still passes: stale versions, repeated requests, wrong order of steps, nobody deciding about their own work, and the privacy of salaries in the books. **No rule of finance, approval or accounting was changed.**

### For a decision, not changed

- Creating a notice, a campus or another setup record has no key against sending it twice, unlike payments, sales and applications. A double click is caught in the browser. Somebody who sends the form again after a lost answer can still make a second record. A key would be a change of the contract.
- 12 hours for a draft is a choice made here (`draftLastsMs`).

## What only the backend can do

The demo proves none of these, and nothing here pretends to. The demo ID keeps synthetic records apart. It is no sign-in.

- Real sign-in, a second factor, and ending sessions on the server
- The school taken from a verified host and session, and row-level security in PostgreSQL
- Transactions and locks. The mock handles one request after another in one process
- Checking payments with the provider itself
- Encryption, and private storage for documents
- Limits on attempts across servers, above all for sign-in, recovery and the public admission form, where a reference and a birthday open an application
- Protection against cross-site requests
- Backups and a tested recovery

Also open, outside the backend:

- **A policy for scripts.** Next.js writes scripts into the page, so a strict policy needs a nonce for each answer. That touches the root layout, which 10.5B is changing. Better after both branches are joined.
- **HSTS** belongs where HTTPS ends, for each school's own domain.
- **Secret scanning and push protection** of GitHub should be turned on in the settings of the repository. The script in CI knows only common forms of keys.

## Files

| Part           | Files in `frontend/`                                                                                                                                                        |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Isolation      | `src/config/demo.ts`, `src/proxy.ts`, `src/mocks/data/store.ts`, `src/mocks/server.ts`                                                                                      |
| Requests       | `src/api/{client,keepalive,problem,server-client}.ts`                                                                                                                       |
| Bodies, paging | `src/mocks/rules/{shape,record-shapes}.ts`, `src/mocks/{http,filters,handlers}.ts`, the older files in `src/mocks/handlers`, `src/platform/policies/rules.ts`               |
| CSV            | `src/shared/records/{cell-text,csv}.ts`, `src/platform/imports/csv.ts`                                                                                                      |
| Session        | `src/platform/session/drafts.ts`, `src/shared/auth/forget-records.tsx`, `src/app/[locale]/(auth)/layout.tsx`, `planning/builder/use-editor.ts`, `src/shared/school-time.ts` |
| Headers, CI    | `next.config.ts`, `scripts/check-live-build.mjs`, `scripts/check-secrets.mjs`, `.github/workflows/ci.yml`                                                                   |

`contracts/openapi.yaml` and the generated types did not change: every operation already describes `Problem` as its answer to a refused request.

### For joining with 10.5B

On 1 January 2027 no file was changed by both. Three are close to its work: `planning/builder/use-editor.ts` (two lines), the layout of the sign-in pages (one component without any output), and `next.config.ts`. A call to the API that changes something now needs the cookie `zs_demo_data`, so a browser test has to open a page first, as `ownRecords` does.

## Tests

Run on 1 January 2027 on one Windows 10 computer with Node 24 and installed Chrome. Phase 10.5B was at work on the same computer.

| Check                               | Before, `ac7eab0`                 | Now                                                |
| ----------------------------------- | --------------------------------- | -------------------------------------------------- |
| `typecheck`, `lint`, `format:check` | Pass                              | Pass                                               |
| `test`                              | 1781 of 1782. One ran out of time | **1971 of 1971**, in 73 files                      |
| Live build and `test:live`          | Not run here                      | Pass: 385 files of the browser, 3990 of the server |
| Demo build                          | Not run here. Passes on GitHub    | Pass                                               |
| Desktop browser suite               | Not run here. Passes on GitHub    | **671 of 672**, see below                          |
| `pnpm audit --prod`                 | No known problem                  | No known problem                                   |
| `check-secrets.mjs`                 | Did not exist                     | Nothing found. It does find a planted key          |

- **The one that failed** is "a link that ends closes the child at once" in `portal.spec.ts`. Alone it then passed 8 times out of 8, so it fails now and then. The page opened as "no access". The likely reason is the test itself: it changes the account while the guardian's page is open, and that page reloads by itself at the same moment. This was not proven, and it was not compared with the old code.
- **The one that ran out of time before** was a payout in `hr-payroll.test.ts`, with a limit of 15 seconds on a busy computer. It passes now.
- **Not run here:** phones, Firefox and WebKit. GitHub Actions runs them for the pull request.
- No test was removed, skipped or weakened. Some older ones now send the ID of a browser, because without one nothing can be saved any more.

| New tests                               | What they hold                                                                                        |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `tests/unit/hardening-requests.test.ts` | Owners, cookies, unreadable and oversized bodies, paging, nonsense in every question to the API       |
| `tests/unit/hardening-shapes.test.ts`   | Every field of every request left out, `null`, of the wrong kind, or a fraction. Nothing may be saved |
| `tests/unit/hardening-client.test.ts`   | `keepalive`, double clicks, answers of a gateway, CSV, drafts, lists of days                          |
| `tests/unit/hardening-access.test.ts`   | Every operation without an account, as a family, and from another school                              |
| `tests/e2e/hardening.spec.ts`           | 500 Bengali rows, a cut connection, two browsers, a damaged ID, signing out and "back", headers       |
