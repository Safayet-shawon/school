# Product scope

Zerosoft26 School OS connects a school's academic, administrative, financial and operational work in one product. The launch client is Rajarbag Police Lines School & College. The product serves many institutions, so nothing in the code may assume that one.

## Phases

| Phase | Scope                                   | Status            |
| ----- | --------------------------------------- | ----------------- |
| 00    | Foundation and design system            | Awaiting approval |
| 01    | School administration                   | Not started       |
| 02    | Admission and student management        | Not started       |
| 03    | Academic management                     | Not started       |
| 04    | Teacher panel                           | Not started       |
| 05    | Discipline management                   | Not started       |
| 06    | Examination management                  | Not started       |
| 07    | Student and guardian portals            | Not started       |
| 08    | Finance and accounting                  | Not started       |
| 09    | Inventory, procurement and POS          | Not started       |
| 10    | HR and staff management                 | Not started       |
| 11    | Approved campus services                | Not started       |
| 12    | AI features                             | Not started       |
| 13    | Leadership and communication            | Not started       |
| 14    | Zerosoft26 SaaS administration          | Not started       |
| 15    | Final integration and quality assurance | Not started       |

Each phase starts only after the previous one is approved. Modules not listed here need confirmation first.

## Excluded

These are not part of the system. They have no screens, navigation or sample records, and a unit test fails if one comes back.

- Transport management
- Library management
- Student transfer and transfer certificates
- Testimonials
- Certificates
- Student leave applications

Leave for **staff** stays, because it belongs to HR.

## People

Students, guardians, teachers, accountants, office staff, administrators and leadership. Some have little experience with software, so screens use familiar words, labelled icons, one clear main action and large touch targets.

## What Phase 00 contains

- Sign-in, password recovery, session-expired and no-access screens
- A desktop and mobile application shell with search, notifications, language and workspace switching
- One representative dashboard for School Administration, with approvals and notices pages behind it
- The design system and an internal component showcase
- A typed API client, an OpenAPI contract and a mock API
- Three institution configurations: the launch client's branding, plus two fictional schools

The other ten workspaces have an address and a short page naming the phase that opens them. They have no features.
