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

## Rules

- **Errors** use one shape, `Problem`, with a stable `code`. The interface translates the code.
- **Names and text for people** come in both languages: `{ "en": "…", "bn": "…" }`. A new notice is submitted in one language, and the mock returns that text for both. How translations are written is a Phase 01 question.
- **Times** are ISO 8601 with an offset. Days are `YYYY-MM-DD` in the institution's time zone.
- **Lists** use `page` and `pageSize`, and return `pageInfo`.
- **The institution** is never a request parameter. The server works it out from the host and session. `X-Expected-Context` only says who the screen was drawn for; a mismatch returns 409 `context_changed`.
- **Recovery** gives the same answer whether or not the ID exists.
- **A decision made twice** returns 409.
- **Fields left out**: `approvals` is missing from the summary for people without `approvals.view`.
- **Mark as read** is all or nothing: one ID that is not the person's own returns 404.

## Changing the contract

1. Edit `contracts/openapi.yaml`.
2. In `frontend`, run `corepack pnpm api:types`.
3. Update the service in `frontend/src/api/services` and the handler in `frontend/src/mocks/handlers.ts`.
4. Run `corepack pnpm check`.

## Connecting the real backend

Set `NEXT_PUBLIC_API_MODE=live`, `NEXT_PUBLIC_DEMO_TOOLS=false` and `API_ORIGIN`. Serve the API from the same site as the frontend, or set `NEXT_PUBLIC_API_BASE_URL` and allow credentials. The backend also has to add protection against cross-site request forgery; the contract does not describe it yet.

## Mock API

MSW handlers answer on the Next.js server, through `frontend/src/app/api/v1/[...path]/route.mock.ts`. Nothing of the mock reaches the browser except the demo account list. Records are saved per browser and per institution; see [Architecture](ARCHITECTURE.md#demo-data). `POST /api/demo/reset` is a demo tool and not part of this contract. The clock is fixed at Tuesday 17 November 2026, 10:42 in Dhaka, so screens and tests always match. Demo → Network makes it slow, failing or empty.
