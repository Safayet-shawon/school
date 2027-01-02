# Phase 14: Zerosoft26 SaaS platform control plane

Status: **approved and merged** into `main` at `0154e9e`. Not deployed. It was developed beside Phase 13 from `60911ad`.

**Everything is simulated.** There is no real sign-in, database, hosting, message, payment or measurement. Every price, invoice, usage figure and service state is invented, and the pages say so.

## Routes

| Path                                           | Right                          | What it does                                                                    |
| ---------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------- |
| `/platform`                                    | any operator                   | Figures, revenue by currency, usage and student trends, filters and drill-downs |
| `/platform/tenants`                            | `platform.institutions.view`   | Searchable directory                                                            |
| `/platform/tenants/new`                        | `platform.institutions.manage` | Onboarding in five steps                                                        |
| `/platform/tenants/[tenantId]`                 | `platform.institutions.view`   | Configuration, white label, modules, requests and history                       |
| `/platform/approvals`                          | `platform.institutions.view`   | Changes of state and data requests                                              |
| `/platform/subscriptions`, `/[subscriptionId]` | `platform.billing.view`        | Terms, meters, next invoice, renewal                                            |
| `/platform/invoices`, `/[invoiceId]`           | `platform.billing.view`        | Invoices, simulated payments, voiding                                           |
| `/platform/plans`                              | `platform.billing.view`        | Plans, prices, allowances                                                       |
| `/platform/tickets`, `/[ticketId]`             | `platform.support.view`        | Priority, assignment, status and history                                        |
| `/platform/operations`                         | `platform.operations.view`     | Services and incidents                                                          |
| `/platform/operators`                          | `platform.operators.view`      | Rights and reach of operators                                                   |
| `/platform/audit`                              | `platform.audit.view`          | Every change with its reason                                                    |

## Permissions

Thirteen rights that exist beside the school permissions and never mix with them: `institutions.view`, `institutions.manage`, `lifecycle.approve`, `requests.review`, `billing.view`, `billing.manage`, `support.view`, `support.manage`, `operations.view`, `operations.manage`, `operators.view`, `operators.manage` and `audit.view`, each with `platform.` before it. An operator also has a reach: every institution, or chosen ones.

| Demo operator             | ID      | Rights                                                                        |
| ------------------------- | ------- | ----------------------------------------------------------------------------- |
| `usr_platform`            | ZS-0001 | All                                                                           |
| `usr_platform_onboarding` | ZS-0002 | Institutions, sees support                                                    |
| `usr_platform_billing`    | ZS-0003 | Billing, sees institutions                                                    |
| `usr_platform_support`    | ZS-0004 | Support, sees institutions and operations, for three institutions only        |
| `usr_platform_review`     | ZS-0005 | Decides on states and data requests, sees institutions, operators and the log |

## Boundaries

- Every `/platform` request needs an operator. People of a school get 403, also with every school right.
- An operator has no membership, so every school request refuses them. There is no way to sign in as somebody else.
- The control plane holds the number of active students and never a list. An institution outside an operator's reach answers 404.
- Whoever asks for a change of state, or records a data request, cannot decide on it.
- Nobody can give or take rights they do not hold, and nobody can change their own.
- The audit log has no address for changing or deleting an entry.

## States

`trial → active, suspended, archived`; `active → suspended`; `suspended → active, archived`; `archived → suspended`. Each step is a request with a reason and a decision by somebody else. Suspending or archiving closes the site to its people. No record is deleted, and there is no address that could.

## Billing rules

- Money is a whole number of the smallest unit. Two currencies are never added up.
- Fixed plans charge once. Per-student plans charge the active students, and at least the minimum of the plan.
- A contract price replaces the price of the plan. A discount covers the base price and never usage.
- Each invoice charges the coming period in advance, and the usage above the allowance of the period that ended.
- Usage above the limit is refused as a whole. New prices count from the next renewal, a new allowance at once.

## API

The contract is version 0.16.0. All paths are new and begin with `/platform/`: `overview`, `options`, `tenants` (with `configuration`, `entitlements`, `lifecycle-requests`, `data-requests`), `lifecycle-requests` and `data-requests` with `decision`, `plans`, `subscriptions` (with `renewal`, `usage`), `invoices` (with `payments`, `void`), `tickets`, `health`, `incidents` (with `updates`), `operators` and `audit`. Changes carry a `submissionKey`, and changes of a record its `version`.

Additions to what existed: more values of `PlatformPermission`, `PlatformAccess.tenantIds`, and the optional `Institution.whiteLabel`.

## Limitations

- Renewals are started by an operator. "Renews by itself" is only recorded, because nothing runs on a schedule.
- ~~Modules decide which workspaces a school shows. The separate school requests do not check them again.~~ Closed in Phase 15, see [Modules](PERMISSIONS.md#modules).
- A newly opened institution has no running school site, and its invitation is not sent.
- White label leaves the name of Zerosoft26 out of the sign-in and admission pages. An own domain is only recorded.
- There is no tax and no exchange rate. The currency is fixed once the trial ends.
- The five operators are fixed. Their rights can change, but no operator can be added.
- Language, time zone and colours of a school that runs here belong to that school and cannot be changed from the platform.
- An export prepares no file.

## Bringing it together with Phase 13

Both phases add to `contracts/openapi.yaml`, `src/api/schema.gen.ts`, `src/platform/navigation`, `src/i18n` and `messages/*.json`. All additions here stand in blocks of their own. Keep both, choose the next contract version, and run `pnpm api:types` again.
