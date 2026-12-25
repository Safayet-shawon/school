# Architecture

## Layers

```
frontend/
  src/
    app/            Routes only. Each page picks a screen and passes it data.
    sections/       One folder for each part of the software.
    shared/         Sign-in, shell, notices and demo tools, used by every section.
    platform/       Tenancy, session, permissions, navigation.
    design-system/  Tokens and components. Knows nothing about schools.
    api/            Contract types, HTTP client, services.
    mocks/          Mock API and fictional records.
    i18n/           Languages, formats, localised links.
    config/         Environment, demo cookies, preferences.
  messages/         en.json and bn.json
  tests/            unit and e2e
backend/            Reserved. Same section names, no code yet.
contracts/          openapi.yaml, the source of all API types
docs/
```

Other paths on this page start from `frontend/`.

Three rules are enforced by ESLint:

- A section may not import from another section, and `shared` may not import from any section.
- `design-system` may not import from sections, shared, platform or API code.
- Only a few named files may import from `mocks`, so mock data cannot leak into screens.

## A request

A component calls a query hook. The hook calls a service, and the service calls the typed client in `src/api/client.ts`. In mock mode MSW answers it in the browser. In live mode the same request goes to the backend, and no screen changes.

Errors arrive as one `Problem` shape with a stable `code`. Screens translate the code and never show server text. A 401 on any request leads to the session-expired page.

## Tenancy

The server resolves the institution before rendering, so the first paint already has the right name, emblem and colours. Four brand colours are written onto `<html>` as CSS variables, and components only use semantic tokens derived from them. Adding a school is a record, not a code change.

- Mock mode picks the school from a demo cookie.
- Live mode asks the backend, forwarding the host and cookies (`src/api/server-client.ts`). The backend decides which institution a host belongs to and must never trust an institution ID sent by the browser.

`themeIssues` checks a palette's contrast. Run it before accepting an institution's colours.

## Session and access

Today a cookie names a fictional account. Later the backend sets an `HttpOnly`, `Secure`, `SameSite` session cookie, and the browser never sees a token. Nothing about credentials is kept in browser storage.

Frontend permission checks only hide controls. See [Permissions](PERMISSIONS.md).

## Rendering

The language, institution and session are per request, so every page is rendered on the server on demand. Static text and layout arrive as HTML, and dashboard data loads in the browser. Search and the demo tools are separate downloads, and search loads when first opened.

## Boundaries prepared for the backend

| Concern          | Where it connects                                                     |
| ---------------- | --------------------------------------------------------------------- |
| Authentication   | `/auth/*` and `/session` in the contract; `platform/session`          |
| Tenant isolation | `/institution`; the backend scopes every query by the resolved tenant |
| Authorisation    | 403 with code `forbidden`; the backend decides                        |
| Audit logging    | The backend records decisions; `/activity` shows them                 |
| Files            | Not started. Plan: private storage with short-lived links             |

## Conventions

- Files use `kebab-case`, components `PascalCase`, hooks `use-*`.
- Money, dates and numbers are formatted with `useFormat`, never by hand.
- Every visible string is in both message files. A test compares them.
- Comments explain why, not what.
