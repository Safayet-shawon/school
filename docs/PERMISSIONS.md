# Permissions

> The frontend uses permissions to hide controls people cannot use. **This is not security.** Anyone can change what their browser does. The backend must check the session, institution, role, scope and record on every request.

## How access is described

```
Person
├── Membership in an institution (none, or one per institution)
│   ├── Assignments   role + scope, and an end date if delegated
│   └── Grants        permission + scope, worked out by the backend
└── Platform access   Zerosoft26 staff only
```

- **Membership.** A person can belong to several institutions, with a different title, ID and roles in each. Without an active membership nothing opens there.
- **Scope.** The part of the school a role reaches: the whole institution, one shift, some sections, or one subject in some sections.
- **Grants.** The backend adds up the assignments and sends the result with the session. Screens read only grants and never ask which role someone has.
- **Platform access** is separate. Zerosoft26 staff hold no school permission, and no school role gives platform access.

## Roles

| Role              | Usual scope           | Workspace      |
| ----------------- | --------------------- | -------------- |
| `school_admin`    | Institution           | `admin`        |
| `delegated_admin` | Institution           | `admin`        |
| `principal`       | Institution           | `leadership`   |
| `assistant_head`  | One shift             | `leadership`   |
| `class_teacher`   | Their sections        | `teacher`      |
| `subject_teacher` | A subject in sections | `teacher`      |
| `exam_controller` | Institution           | `examinations` |
| `student`         | Institution           | `student`      |
| `guardian`        | Institution           | `guardian`     |
| `finance`         | Institution           | `finance`      |
| `inventory`       | Institution           | `inventory`    |
| `hr`              | Institution           | `hr`           |
| `campus_services` | Institution           | `campus`       |

A person can hold several roles. Workspaces and roles are separate lists, so several roles can share a workspace. An institution can change what a role allows without affecting any other.

## Delegated administrators

An administrator hands over chosen permissions until a date.

- They receive only what is named, and only while the person who delegated still holds it.
- They can never pass it on: `access.delegate` and `members.manage` cannot be delegated.
- After the last day the access ends by itself.

## Permissions

| Permission                           | Allows                          | Administrator, principal | Others                                           |
| ------------------------------------ | ------------------------------- | ------------------------ | ------------------------------------------------ |
| `dashboard.view`                     | School figures                  | Yes                      | If delegated                                     |
| `attendance.view`                    | Attendance                      | Yes                      | Assistant head: shift. Class teacher: section    |
| `attendance.export`                  | Attendance download             | Yes                      | Assistant head: shift                            |
| `approvals.view`, `approvals.decide` | See and decide requests         | Yes                      | If delegated                                     |
| `cover.assign`                       | Send a teacher to a class       | Yes                      | If delegated                                     |
| `notices.view`                       | Read notices addressed to them  | Yes                      | Every member                                     |
| `notices.publish`                    | Publish, and see scheduled ones | Yes                      | If delegated                                     |
| `settings.view`, `settings.manage`   | Reserved for Phase 01           | Yes                      | If delegated                                     |
| `academics.view`, `academics.manage` | Reserved for Phase 01           | Yes                      | View: assistant head, class and subject teachers |
| `members.view`, `members.manage`     | Reserved for Phase 01           | Yes                      | View: assistant head, class teacher              |
| `access.delegate`                    | Reserved for Phase 01           | Yes                      | Never                                            |
| `platform.*`                         | Institutions, plans and billing | No                       | Zerosoft26 staff                                 |

The reserved permissions exist in the contract and the rules, but no screen uses them yet. All of these are assumptions for the prototype, and the school's own rules should be confirmed in Phase 01.

## Notices and notifications

- A reader receives notices for everyone and for their own groups (students, guardians, staff), from the publication date onwards.
- People with `notices.publish` can list every notice, and scheduled ones are marked. Their notifications follow the same rule as everyone else's.
- Read status belongs to one person at one institution.
- Marking a notification the person never received answers 404 and changes nothing, including the valid IDs in the same request.

## In code

- Reading grants: `frontend/src/platform/access/permissions.ts`
- In a component: `const can = useCan(); can('notices.publish')`. It is true only for the whole institution. Use `reachesShift` where a smaller scope is enough.
- In a page: `await requireSession('approvals.view')`
- Navigation: a rule in `nav-items.ts` names the permission it needs
- Rules used by the demo, standing in for the backend: `frontend/src/mocks/access.ts`

## For the backend

- Work out grants on the server and send them with the session.
- Scope by record as well: a guardian sees their own children, a teacher their own classes.
- Record who approved, declined, published, assigned or delegated, and when.
