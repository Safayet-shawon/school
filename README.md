# Zerosoft26 School OS

A multi-tenant, white-label school operating system. It is at **Phase 08: Finance and Accounting**, waiting for independent review. Phase 07, the portals for students and guardians, is developed beside it. The frontend runs today on fictional data. The backend has not been started.

## What is where

| Folder                                                      | What it holds                                                                        |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| [`frontend/`](frontend)                                     | The web app                                                                          |
| [`frontend/src/sections/`](frontend/src/sections)           | One folder for each part: school administration, teacher, student, finance and so on |
| [`frontend/src/shared/`](frontend/src/shared)               | Sign-in, menus and other parts every section uses                                    |
| [`frontend/src/design-system/`](frontend/src/design-system) | Colours, type and components                                                         |
| [`backend/`](backend)                                       | Reserved for the server, with the same sections. No code yet                         |
| [`contracts/`](contracts)                                   | The API agreement between frontend and backend                                       |
| [`docs/`](docs)                                             | Scope, architecture, design, decisions and test results                              |

## Run it

You need Node 22.12 or newer. pnpm comes through Corepack, so nothing is installed globally.

```powershell
cd frontend
```

```powershell
corepack pnpm install
```

```powershell
Copy-Item .env.example .env.local
```

```powershell
corepack pnpm dev
```

Open <http://localhost:3000>. On the sign-in page, choose an account under **Demo sign-in** and the form fills itself in. Inside the app, the dashed **Demo** button switches account, school and network condition.

| To see                              | Do this                                           |
| ----------------------------------- | ------------------------------------------------- |
| The School Administration overview  | Sign in as School administrator                   |
| Applying for admission as a family  | `/en/admission`, without signing in               |
| A review and a decision             | Admission → Applications, as Farhana Sultana      |
| Review without the right to decide  | Demo → account → Rubina Haque                     |
| A student's own record              | Demo → account → Tahmid Rahman                    |
| A guardian's linked children        | Demo → account → Shirin Rahman                    |
| A routine with conflicts to correct | Routine builder → Class 11, Section A             |
| A substitute teacher                | Substitute teachers → choose a day and a lesson   |
| A teacher's day and attendance      | Demo → account → Nasrin Jahan                     |
| Deciding about a correction         | Attendance → Corrections, as Farhana Sultana      |
| Reporting an incident               | Demo → account → Sadia Afrin → Support cases      |
| A case waiting for the shift head   | Demo → account → Nurjahan Begum → Student support |
| A decision of the principal         | Demo → account → Mahbub Alam → Student support    |
| A teacher's own routine             | Demo → account → Nasrin Jahan → Routines          |
| Another school's branding           | Demo → School                                     |
| Loading, failure and empty states   | Demo → Network                                    |
| What a delegated administrator sees | Demo → account → Kamrul Hasan                     |
| Bangla                              | The language button, or change `/en` to `/bn`     |
| Every component                     | Demo → Component showcase (`/en/dev/components`)  |

Demo changes are saved for your browser and survive a reload. **Demo → Reset demo data** starts again. Do not type real names or details: the records are plain files in `frontend/.demo-data`.

## Commands

Run these inside `frontend`.

| Command                   | What it does                                                                                                       |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `corepack pnpm dev`       | Development server                                                                                                 |
| `corepack pnpm build`     | Production build                                                                                                   |
| `corepack pnpm start`     | Serves the build                                                                                                   |
| `corepack pnpm check`     | Types, lint, formatting and unit tests                                                                             |
| `corepack pnpm test:e2e`  | Browser tests. Build first. Uses installed Chrome; set `PW_CHANNEL` to change, and `PW_PORT` if port 3000 is taken |
| `corepack pnpm test:live` | Checks that a live build holds no demo data                                                                        |
| `corepack pnpm measure`   | Measures loading on a simulated slow phone. Build and start first                                                  |
| `corepack pnpm api:types` | Regenerates API types after `contracts/openapi.yaml` changes                                                       |

GitHub Actions runs the same checks on every push to `main` and every pull request: [`ci.yml`](.github/workflows/ci.yml).

## Documentation

- [Product scope](docs/PRODUCT_SCOPE.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Design system](docs/DESIGN_SYSTEM.md)
- [Route map](docs/ROUTE_MAP.md)
- [Permissions](docs/PERMISSIONS.md)
- [API contracts](docs/API_CONTRACTS.md)
- [Phase log](docs/PHASE_LOG.md): decisions, test results and known limitations

## Before any real use

Sign-in here is simulated and protects nothing. An environment with real records needs `NEXT_PUBLIC_API_MODE=live`, `NEXT_PUBLIC_DEMO_TOOLS=false` and a backend that authenticates and authorises every request.
