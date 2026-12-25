# Permissions

> The frontend uses permissions to hide controls people cannot use. **This is not security.** Anyone can change what their browser does. The backend must check the session, institution, role and record on every request.

## Roles

`school_admin`, `principal`, `teacher`, `exam_controller`, `student`, `guardian`, `finance`, `inventory`, `hr`, `campus_services`, `platform_admin`. A person can hold several.

## Phase 00 permissions

| Permission          | Allows                          | School administrator, principal | All other roles |
| ------------------- | ------------------------------- | ------------------------------- | --------------- |
| `dashboard.view`    | School figures                  | Yes                             | No              |
| `attendance.view`   | Attendance chart                | Yes                             | No              |
| `attendance.export` | Attendance download             | Yes                             | No              |
| `approvals.view`    | Requests waiting for a decision | Yes                             | No              |
| `approvals.decide`  | Approve or decline              | Yes                             | No              |
| `cover.assign`      | Send a teacher to a class       | Yes                             | No              |
| `notices.publish`   | Publish a notice                | Yes                             | No              |
| `notices.view`      | Read notices                    | Yes                             | Yes             |

These are assumptions for the prototype. The school's own rules should be confirmed in Phase 01. The principal holds these permissions, but the leadership workspace does not show the screens until Phase 13.

## In code

- The table: `frontend/src/platform/access/permissions.ts`
- In a component: `const can = useCan(); can('notices.publish')`
- Navigation: a rule in `nav-items.ts` names the permission it needs

The mock API makes the same checks and answers 401 or 403, so refused requests can be tested now.

## For the backend

- Return permissions with the session, so institutions can configure roles. The frontend table is then only a fallback.
- Scope by record as well as role: a guardian sees their own children, a teacher their own classes.
- Record who approved, declined, published or assigned, and when.
