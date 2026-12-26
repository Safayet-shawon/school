# Route map

Every address starts with a language: `/en` or `/bn`.

## Open to everyone

| Path               | Page                                       |
| ------------------ | ------------------------------------------ |
| `/`                | Sends people to their workspace or sign-in |
| `/login`           | Sign in                                    |
| `/forgot-password` | Request a code, then set a new password    |
| `/session-expired` | Shown when a session ends during use       |
| `/unauthorized`    | Shown when a role may not open a page      |

## Workspaces

| Path                   | Role                              | Opens in | Now                |
| ---------------------- | --------------------------------- | -------- | ------------------ |
| `/admin`               | School or delegated administrator | Phase 01 | Dashboard          |
| `/admin/approvals`     | School administrator              | Phase 01 | Working page       |
| `/admin/*`             | Depends on the page, see below    | Phase 01 | Working pages      |
| `/admin/notices`       | School administrator              | Phase 01 | Working page       |
| `/leadership`          | Principal, assistant head         | Phase 13 | Introduction       |
| `/teacher`             | Class or subject teacher          | Phase 04 | Introduction       |
| `/examinations`        | Examination controller            | Phase 06 | Introduction       |
| `/student`             | Student                           | Phase 07 | Introduction       |
| `/guardian`            | Guardian                          | Phase 07 | Introduction       |
| `/finance`             | Accounts officer                  | Phase 08 | Introduction       |
| `/inventory`           | Inventory officer                 | Phase 09 | Introduction       |
| `/hr`                  | HR officer                        | Phase 10 | Introduction       |
| `/campus`              | Campus services                   | Phase 11 | Introduction       |
| `/platform`            | Zerosoft26 administrator          | Phase 14 | Introduction       |
| `/<workspace>/notices` | Every school workspace            |          | Notices, read only |

One dynamic route serves every introduction page. When a workspace is built it gets its own folder, which takes over automatically, as `/admin` does.

Someone who opens a workspace that is not theirs, or a page without its permission, goes to `/unauthorized`. `/platform` has no notices or other school pages. A person with several roles can switch between their workspaces.

## School administration

Each page needs the permission for the whole school, unless it says _any part_. That page then shows only the part the person was given.

| Path                 | Page                                        | Permission                 |
| -------------------- | ------------------------------------------- | -------------------------- |
| `/admin/institution` | Profile                                     | `settings.view`            |
| `/admin/branding`    | Colours and logo preview                    | `settings.view`            |
| `/admin/preferences` | Language, academic preferences, work areas  | `settings.view`            |
| `/admin/campuses`    | Campuses                                    | `settings.view`            |
| `/admin/setup`       | What is still missing before a year can run | `academics.view`           |
| `/admin/years`       | Years, sessions and terms                   | `academics.view`           |
| `/admin/shifts`      | Shifts and attendance times                 | `academics.view`           |
| `/admin/classes`     | Sections, classes and groups                | `academics.view`, any part |
| `/admin/subjects`    | Subjects, and which class takes which       | `academics.view`, any part |
| `/admin/rooms`       | Rooms                                       | `academics.view`           |
| `/admin/calendar`    | Calendar                                    | `calendar.view`            |
| `/admin/policies`    | Policies                                    | `policies.view`            |
| `/admin/people`      | Accounts                                    | `members.view`             |
| `/admin/people/<id>` | One account: access held and ended          | `members.view`             |
| `/admin/roles`       | Roles, and a comparison of permissions      | `members.view`             |
| `/admin/access`      | Access given, and delegation                | `members.view`             |
| `/admin/imports`     | Imports                                     | `imports.manage`           |
| `/admin/activity`    | Activity history                            | `audit.view`               |

Tabs and the year are kept in the address, for example `/admin/subjects?tab=mappings`. `/admin/people?role=` filters by role and `/admin/activity?record=` shows one record.

## Internal

`/api/v1/*` and `/api/demo/reset` exist only in mock mode.

`/dev/components` is the component showcase. It returns 404 unless `NEXT_PUBLIC_DEMO_TOOLS=true`.
