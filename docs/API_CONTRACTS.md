# API contracts

[`contracts/openapi.yaml`](../contracts/openapi.yaml) is the agreement between frontend and backend. TypeScript types are generated from it, and unit tests check mock responses against it.

## Endpoints

All paths are under `/api/v1`.

| Method and path                         | Purpose                                      |
| --------------------------------------- | -------------------------------------------- |
| `GET /institution`                      | Branding and configuration                   |
| `POST /auth/login`, `POST /auth/logout` | Start and end a session                      |
| `GET /session`                          | The person, their membership and grants      |
| `POST /auth/recovery-requests`          | Send a one-time code                         |
| `POST /auth/password-resets`            | Set a new password with the code             |
| `GET /dashboard/summary`                | Student, staff and request totals            |
| `GET /dashboard/school-day`             | Periods, current time, uncovered classes     |
| `GET /dashboard/attendance`             | Twelve days and today by class, by shift     |
| `POST /cover-assignments`               | Send a teacher to a class                    |
| `GET /approvals`                        | Requests, by status and page                 |
| `POST /approvals/{approvalId}/decision` | Approve, or decline with a reason            |
| `GET /notices`, `POST /notices`         | Read (`view=received` or `managed`), publish |
| `GET /activity`                         | Recent actions                               |
| `GET /notifications`                    | A person's notifications                     |
| `POST /notifications/read`              | Mark them as read                            |

### Administration

| Path                                                                                                        | Purpose                                    |
| ----------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `/institution/settings`, `/profile`, `/branding`, `/preferences`, `/modules`                                | Read settings, change one part             |
| `/campuses`                                                                                                 | Campuses                                   |
| `/academics/{years, sessions, terms, shifts, classes, groups, sections, subjects, subject-mappings, rooms}` | Academic records                           |
| `/academics/reference`, `/academics/readiness`                                                              | Names for forms, and what is still missing |
| `/calendar/events`                                                                                          | Calendar                                   |
| `/dependencies`                                                                                             | What uses a record                         |
| `/policies`, `PUT /policies/{policyKind}`                                                                   | Policies and their versions                |
| `/members`, `/members/{memberId}`, `/status`, `/credential-resets`                                          | Accounts                                   |
| `/access/roles`, `/access/assignments`, `/access/preview`                                                   | Roles, access, and what a grant would do   |
| `/imports`, `/imports/preview`                                                                              | Check a file, add its good rows, history   |
| `GET /audit`                                                                                                | Activity history                           |

Every kind of academic record works the same way: `GET` lists, `POST` creates, `PUT /{recordId}` changes, `DELETE /{recordId}` removes, and `POST /{recordId}/status` archives, restores or moves it on.

## Rules

- **Errors** use one shape, `Problem`, with a stable `code`. The interface translates the code.
- **Names and text for people** come in both languages: `{ "en": "…", "bn": "…" }`. A new notice is submitted in one language, and the mock returns that text for both. Administration forms ask for both.
- **Times** are ISO 8601 with an offset. Days are `YYYY-MM-DD` in the institution's time zone.
- **Lists** use `page` and `pageSize`, and return `pageInfo`.
- **The institution** is never a request parameter. The server works it out from the host and session. `X-Expected-Context` only says who the screen was drawn for; a mismatch returns 409 `context_changed`.
- **Recovery** gives the same answer whether or not the ID exists.
- **A decision made twice** returns 409.
- **Fields left out**: `approvals` is missing from the summary for people without `approvals.view`.
- **Mark as read** is all or nothing: one ID that is not the person's own returns 404.

- **Changes carry `version`.** A change made from an old copy returns 409 `stale_record`, and the form offers the latest one.
- **A record in use** cannot be deleted or archived: 409 `in_use`. `/dependencies` says what uses it.
- **Dates** must exist in the calendar, so 31 November is refused. A term stays inside its session, or inside its year if it has no session. A session begins inside its year and may end after it. Changing a year or a session is refused with `cuts_records` if something in it would fall outside. An archived record passes the same checks before it comes back.
- **A refused request saves nothing.**
- **A finished year** is closed: 409 `record_locked`.
- **Access wider than one's own** returns 403 `escalation`.
- **Fields that are wrong** come back in `fields`, as a code for each field.

## Audit records

The backend has to write these itself, in the same transaction as the change. The browser never sends one.

- Each record has the actor, action, resource, record name at that time, institution, time, a list of `{ field, before, after }`, and a reason where one was asked for.
- There is no endpoint to change or delete one. The database user of the application should not be able to either.
- Passwords, codes and tokens are never written, only that a reset happened.
- Refused attempts to widen access should be recorded too. The demo does not do this.
- How long records are kept, and who may export them, are decisions for the school.

## Imports

The browser reads the CSV and sends rows, at most 500. Columns that look like passwords are dropped on reading, and the API refuses any column that is not in the template. `/imports/preview` saves nothing. `/imports` checks every row again before adding the good ones.

## Changing the contract

1. Edit `contracts/openapi.yaml`.
2. In `frontend`, run `corepack pnpm api:types`.
3. Update the service in `frontend/src/api/services` and the handler in `frontend/src/mocks/handlers`.
4. Run `corepack pnpm check`.

## Connecting the real backend

Set `NEXT_PUBLIC_API_MODE=live`, `NEXT_PUBLIC_DEMO_TOOLS=false` and `API_ORIGIN`. Serve the API from the same site as the frontend, or set `NEXT_PUBLIC_API_BASE_URL` and allow credentials. The backend also has to add protection against cross-site request forgery; the contract does not describe it yet.

## Mock API

MSW handlers answer on the Next.js server, through `frontend/src/app/api/v1/[...path]/route.mock.ts`. Nothing of the mock reaches the browser except the demo account list. Records are saved per browser and per institution; see [Architecture](ARCHITECTURE.md#demo-data). `POST /api/demo/reset` is a demo tool and not part of this contract. The clock is fixed at Tuesday 17 November 2026, 10:42 in Dhaka, so screens and tests always match. Demo → Network makes it slow, failing or empty.
