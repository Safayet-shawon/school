# Phase 11: school asset management

Status: **on `phase/11-campus-assets`, from `main` at `33739c9e817d50f90561da498660abef7b4b661a`. Waiting for independent review. Not merged, not deployed.** Phase 12 is built somewhere else from the same baseline and nothing of it is here. This document is the only record of the phase: the phase log, the README and the other shared documents are unchanged until the phase is approved.

Only the assets of a school are part of it. Transport, library, transfer certificates, testimonials, student leave, clinic and gate entry are not.

## What a school can do

| Work             | What is there                                                                                                                                    |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Overview         | Counts by state, custody and due checks, values for those who may see them, groups, next maintenance, latest changes. Every count opens its list |
| Register         | Search, ten filters, sorting, pages, a printed list and labels with a Code 39 barcode                                                            |
| Registration     | From an issue of the store, unit by unit, or by hand with the source of the information                                                          |
| Custody          | Give to one member of staff or one department, move, take back, confirm the receipt, everybody who had it before                                 |
| Maintenance      | Regular service that repeats, inspections, faults, start, result, recorded cost                                                                  |
| Physical check   | A fixed list for a campus, room, department or category, marked as found, missing or damaged, then each difference is settled                    |
| Damage and loss  | Damage, loss, theft, and found again                                                                                                             |
| Disposal         | A request with its reason, a decision by somebody else, and the final step                                                                       |
| History, reports | Every step, never changed. Six CSV files                                                                                                         |
| Settings         | Categories with useful life and residual value, the start of tags, how often everything is checked                                               |
| Own assets       | Staff see what they were given under "My work" and confirm it                                                                                    |

## Routes

One set of pages serves three workspaces. `<workspace>` is `campus`, `admin` or `leadership`; any other answers 404.

| Path                                                 | Permission      |
| ---------------------------------------------------- | --------------- |
| `/<workspace>/assets`                                | `assets.view`   |
| `/<workspace>/assets/register`                       | `assets.view`   |
| `/<workspace>/assets/register/[assetId]`             | `assets.view`   |
| `/<workspace>/assets/register/print`                 | `assets.view`   |
| `/<workspace>/assets/registration`                   | `assets.manage` |
| `/<workspace>/assets/maintenance`                    | `assets.view`   |
| `/<workspace>/assets/verifications`                  | `assets.view`   |
| `/<workspace>/assets/verifications/[verificationId]` | `assets.view`   |
| `/<workspace>/assets/disposals`                      | `assets.view`   |
| `/<workspace>/assets/history`                        | `assets.view`   |
| `/<workspace>/assets/reports`                        | `assets.export` |
| `/<workspace>/assets/setup`                          | `assets.manage` |
| `/<any staff workspace>/my-work/assets`              | `staff.self`    |

`/campus` was an introduction to a planned workspace. It is now the start page with the work that is open to the person, next to the notices. The pages of Phase 10 under `/campus/my-work` are unchanged.

## Permissions

| Permission                | `principal`, `school_admin` | `campus_services` |
| ------------------------- | --------------------------- | ----------------- |
| `assets.view`             | yes                         | yes               |
| `assets.manage`           | yes                         | yes               |
| `assets.assign`           | yes                         | yes               |
| `assets.maintain`         | yes                         | yes               |
| `assets.verify`           | yes                         | yes               |
| `assets.request_disposal` | yes                         | yes               |
| `assets.approve_disposal` | yes                         | no                |
| `assets.costs`            | yes                         | yes               |
| `assets.export`           | yes                         | yes               |

Every step needs `assets.view` as well. The mock API decides each time; the pages only leave out what the API says is not possible (`may` on an asset and on a disposal).

- **Campus.** A permission for one campus reaches the assets there and nothing else: lists, search, sums, history, exports, notifications. An asset out of reach answers 404, also for another school. What belongs to the whole school (goods of the store, categories, settings) needs the permission for the whole school.
- **Department.** The scopes of this product know no department, so a role cannot be limited to one. Department is a filter here and not a border. This needs a decision of the backend.
- **Costs.** Without `assets.costs` every amount is `null`, sorting by value is refused, files have no such columns, and amounts cannot be sent.
- **Own request.** Whoever asked for a disposal can never decide about it, whatever their role is.
- **Staff data.** Choosing a custodian shows name and position. Nothing else of the staff record leaves the API.

## From the purchase to the register

`GET /assets/sources` is a narrow view of the same records as `GET /inventory/asset-references` from Phase 09, for whoever registers assets. It needs `assets.manage` and opens no stock, supplier, invoice or payment. The endpoint of Phase 09 and its permission are unchanged.

- A source is one line of an issue. Its ID stays the one of Phase 09. Issue and purchase order are shown; opening stock has no order.
- Each unit has its number in the line. Source and unit together can be registered once. A second attempt is refused with `already_registered`.
- The cost of unit _n_ is `round(value × n / quantity) − round(value × (n − 1) / quantity)` in whole poisha. So each unit always costs the same, whichever is registered first, all together cost exactly what the store handed out, and two units never differ by more than one poisha.
- Registering writes no stock movement, no invoice and no journal. Tests compare stock and books before and after.
- The cost of such an asset cannot be corrected here (`from_store`).

An asset from before is registered by hand with the day, the way it came, and a note about the source. Its cost may stay unknown. It can be corrected later with a reason; the history says that it was corrected and not the amount.

## Rules

| State of an asset | When                         |
| ----------------- | ---------------------------- |
| `disposed`        | The disposal was carried out |
| `missing`         | A loss is open               |
| `maintenance`     | Work has started             |
| `damaged`         | The condition is "damaged"   |
| `in_use`          | Somebody has it              |
| `available`       | None of these                |

The first that fits is shown. It is always worked out and never stored.

- One custodian at a time. Missing, damaged, disposed assets and those in maintenance or with an open disposal cannot be given out.
- A disposal cannot be asked for while somebody has the asset or work is running. A missing asset can only be written off. An approved disposal still has to be carried out, and that is final.
- No asset can be deleted.
- A check keeps the list it started with. Marks change no asset. Only settling a difference does. An asset can be in one running check only.
- Every change carries a `submissionKey`, and a `version` where a record exists. The same key gives the same answer once more. An old version answers 409 `stale_record`. A refused request saves nothing.

### The estimated value

Straight line, whole months, whole poisha: `cost − (cost − residual) × months used / useful life`. Useful life and residual value are assumptions of the school for each category. The demo values are examples and no rule of Bangladesh or of any tax authority. The value is for information: nothing is entered in the accounts and no financial report of Phases 08 and 09 changes. Costs of maintenance are notes in the same way.

## API

New under `/assets`, 42 operations, contract 0.14.0. Everything is added; no operation or schema from before was changed.

| Group          | Operations                                                                                                                        |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Overview       | `GET overview`, `GET setup`, `PUT settings`, `POST categories`, `PUT categories/{id}`, `GET custodians`                           |
| Registration   | `GET sources`, `POST registrations`, `POST records`                                                                               |
| Register       | `GET records`, `GET, PUT records/{id}`, `POST records/{id}/` `cost, documents, assignment, return, transfer, incidents, recovery` |
| Own assets     | `GET mine`, `POST mine/{id}/acknowledgment`                                                                                       |
| Maintenance    | `GET, POST maintenance`, `POST maintenance/{id}/` `start, completion, cancellation`                                               |
| Checks         | `GET, POST verifications`, `GET verifications/{id}`, `GET …/lines`, `POST …/` `findings, finish, resolutions, cancellation`       |
| Disposals      | `GET, POST disposals`, `GET disposals/{id}`, `POST …/` `decision, completion, cancellation`                                       |
| History, files | `GET events`, `POST exports`                                                                                                      |

## Files of this phase

| Where                                                                   | What                                      |
| ----------------------------------------------------------------------- | ----------------------------------------- |
| `src/platform/assets/`                                                  | Cost of a unit, estimate, states, barcode |
| `src/api/services/assets.ts`                                            | Requests                                  |
| `src/mocks/data/asset-*.ts`, `src/mocks/fixtures/assets.ts`             | Records, views, demo data                 |
| `src/mocks/handlers/asset-*.ts`, `src/mocks/handlers/assets.ts`         | The mock API                              |
| `src/sections/assets/`                                                  | Pages and forms                           |
| `src/app/[locale]/(workspace)/[workspace]/assets/`, `…/my-work/assets/` | Routes                                    |
| `src/shared/planned-workspace/campus-start.tsx`                         | Start page of `/campus`                   |
| `messages/assets/`                                                      | Words in English and Bangla               |
| `tests/unit/assets-*.test.ts`, `strict-assets*`, `phase-11.ts`          | Unit and contract tests                   |
| `tests/e2e/assets*.ts`                                                  | Browser tests                             |

## Shared-file integration manifest

Every change is an addition unless it says otherwise. All paths without a folder are under `frontend/`.

| File                                                                       | Exactly what was added                                                                                                                                                                                               |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `contracts/openapi.yaml`                                                   | **Changed:** version 0.13.0 to 0.14.0 and the sentence that names the phases. Added: tag, paths `/assets…`, schemas `Asset…` and `OwnAsset…`, nine permissions, seven audit resources, notification kind and targets |
| `src/api/schema.gen.ts`                                                    | Generated. Never merge by hand: merge the contract and run `pnpm api:types`                                                                                                                                          |
| `src/api/types.ts`                                                         | Names for the new schemas, one block                                                                                                                                                                                 |
| `src/api/query-keys.ts`                                                    | `admin.assets`                                                                                                                                                                                                       |
| `src/i18n/request.ts`, `src/i18n/types.d.ts`                               | The namespace `Assets`                                                                                                                                                                                               |
| `src/app/[locale]/layout.tsx`                                              | `Assets: undefined`, so only its own pages download the words                                                                                                                                                        |
| `src/app/[locale]/(workspace)/[workspace]/page.tsx`                        | **Changed:** a workspace that is ready shows `CampusStart` instead of the introduction                                                                                                                               |
| `messages/en.json`, `messages/bn.json`                                     | `Shell.nav_asset…`, `nav_assets`, `nav_my_assets`, `group_assets`                                                                                                                                                    |
| `messages/administration/en.json`, `bn.json`                               | `perm_assets_…` (9), `group_assets`, seven names of audit resources                                                                                                                                                  |
| `src/platform/access/scopes.ts`                                            | Nine permissions in the list of those a campus can limit                                                                                                                                                             |
| `src/platform/navigation/nav-items.ts`                                     | Ten keys, the group `assets`, its rules, and `my_assets` in `my_work`                                                                                                                                                |
| `src/platform/navigation/workspaces.ts`                                    | **Changed:** `campus` is ready and has no planned areas                                                                                                                                                              |
| `src/sections/school-administration/access/permission-groups.ts`           | The group `assets`                                                                                                                                                                                                   |
| `src/shared/forms/use-error-text.ts`, `src/shared/records/form-drawer.tsx` | `Assets.errors` as the first place to look for words                                                                                                                                                                 |
| `src/shared/shell/notification-center.tsx`                                 | An icon for the kind `asset`                                                                                                                                                                                         |
| `src/mocks/access.ts`                                                      | Nine permissions in `everything`. **Changed:** `campus_services` gets eight of them                                                                                                                                  |
| `src/mocks/data/seed.ts`                                                   | **Changed:** `datasetVersion` 13 to 14. Added: `noAssets()`, `addAssets()` as the last step                                                                                                                          |
| `src/mocks/data/types.ts`, `names.ts`                                      | `AssetData` in `Dataset`, seven names                                                                                                                                                                                |
| `src/mocks/data/links.ts`, `src/mocks/handlers/academics.ts`               | Assets are named when somebody wants to archive or delete their campus or room, to those who may see them                                                                                                            |
| `src/mocks/handlers.ts`                                                    | `assetHandlers` at the end of the list                                                                                                                                                                               |
| `tests/unit/access.test.ts`                                                | The new entries in the expected menus                                                                                                                                                                                |
| `tests/unit/review.test.ts`                                                | `asset` among the kinds that need a permission of their own                                                                                                                                                          |

### Versions after the integration

Phase 12 starts from the same contract 0.13.0 and dataset 13 and will have taken the same next numbers. Whoever brings both together:

1. merges the contract, both sides being additions, and gives it the next free number, such as 0.15.0;
2. runs `corepack pnpm api:types`;
3. sets `datasetVersion` to **15**, so that no browser keeps records of either branch alone. Two branches that both say 14 would otherwise read each other's records;
4. keeps both lists in `handlers.ts`, `seed.ts`, `Dataset`, `nav-items.ts`, `scopes.ts`, `access.ts`, `workspaces.ts` and the messages;
5. extends the expected menus in `access.test.ts` with both;
6. runs every check again.

## Limits, and what the backend has to bring

- This is the demo with the mock API. Nothing is stored on a server, and the rules above have to be enforced again by the real backend, each in one transaction: a unique source and unit, a unique tag, one open custody for an asset, and the version check.
- A role cannot be limited to one department, because scopes know none.
- A document is a title and the place where it is kept. Files are not stored.
- The demo starts without goods that wait for registration. They appear after the store issues an item of the kind "asset", as in Phase 09 only once its invoice is approved.
- Labels carry a Code 39 barcode. They were not printed on paper or read with a scanner.
- Reminders for maintenance are shown on the overview. Nothing is sent by a schedule, by mail or by SMS.
- Useful lives and residual values of the demo are examples. The school has to set its own.
- "Newest first" in the register goes by the day an asset was acquired, not by the day it was registered.
