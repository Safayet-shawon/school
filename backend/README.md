# Backend

**Not started.** There is no server code here yet. These folders only reserve the structure. Work begins after approval.

The frontend already expects the API described in [`contracts/openapi.yaml`](../contracts/openapi.yaml), so that is the starting point.

## Planned technology

NestJS on Fastify, PostgreSQL, Redis, BullMQ and private file storage.

## Sections

The folders match the frontend, so each part of the software has the same name on both sides.

| Section                                                                  | Phase          | Status      |
| ------------------------------------------------------------------------ | -------------- | ----------- |
| [School administration](./sections/school-administration)                | 01, 02, 03, 05 | Not started |
| [Principal and leadership](./sections/leadership)                        | 13             | Not started |
| [Teacher](./sections/teacher)                                            | 04             | Not started |
| [Examination controller](./sections/examinations)                        | 06             | Not started |
| [Student](./sections/student)                                            | 07             | Not started |
| [Guardian](./sections/guardian)                                          | 07             | Not started |
| [Finance and accounting](./sections/finance)                             | 08             | Not started |
| [Inventory, procurement and POS](./sections/inventory)                   | 09             | Not started |
| [HR and staff](./sections/hr)                                            | 10             | Not started |
| [Campus services](./sections/campus-services)                            | 11             | Not started |
| [Zerosoft26 platform administration](./sections/platform-administration) | 14             | Not started |

Sign-in, institutions, permissions and audit records serve every section, so they will sit outside `sections/`.
