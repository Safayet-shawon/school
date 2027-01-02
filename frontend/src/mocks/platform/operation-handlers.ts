import type {
  PlatformIncidentInput,
  PlatformIncidentUpdateInput,
  PlatformOperatorInput,
  PlatformTicketInput,
} from '@/api/types';
import { coversReach, lacksView, platformPermissions } from '@/platform/saas/access';
import { clock } from '../clock';
import { filtersOf } from '../filters';
import { fieldsProblem, missing, problem, queryOf } from '../http';
import { command, conflict, differences, newId, note, pageOf, reading, type Desk } from './desk';
import { contains, searchOf, typed } from './institution-handlers';
import { platformShapes } from './shapes';
import type { IncidentRow, OperatorRow, TicketRow } from './types';
import {
  assigneesFor,
  auditRows,
  auditView,
  incidentView,
  lockOf,
  nameOf,
  operatorView,
  serviceView,
  tenantById,
  ticketDetail,
  ticketView,
} from './views';

const urgency = ['urgent', 'high', 'normal', 'low'] as const;

const findTicket = (desk: Desk) =>
  desk.data.tickets.find((item) => item.id === desk.params.ticketId && desk.sees(item.tenantId));

const staffIdOf = ({ data }: Desk, id: string | null) =>
  data.operators.find((item) => item.id === id)?.staffId ?? '';

const oneIncident = (desk: Desk, id: string) =>
  incidentView(
    desk,
    desk.data.incidents.find((item) => item.id === id)!,
  );

export const operationPart = [
  reading('/platform/tickets', 'platform.support.view', (desk) => {
    const { data } = desk;
    const wrong = filtersOf(
      desk.request,
      {
        status: ['open', 'in_progress', 'waiting', 'resolved', 'closed'],
        priority: urgency,
        assignee: ['none', ...data.operators.map((item) => item.id)],
      },
      [],
    );
    if (wrong) return wrong;
    const query = queryOf(desk.request);
    const [status, priority, assignee] = ['status', 'priority', 'assignee'].map((key) =>
      query.get(key),
    );
    const words = searchOf(desk);
    const done = (item: TicketRow) => ['resolved', 'closed'].includes(item.status);
    const rows = data.tickets
      .filter((item) => {
        const name = nameOf(desk, tenantById(data, item.tenantId));
        return (
          desk.sees(item.tenantId) &&
          (!status || item.status === status) &&
          (!priority || item.priority === priority) &&
          (!assignee || (item.assigneeId ?? 'none') === assignee) &&
          contains(words, item.number, item.subject.en, item.subject.bn, name.en, name.bn)
        );
      })
      // What still needs somebody comes first, and the most urgent of that before the rest.
      .sort(
        (a, b) =>
          Number(done(a)) - Number(done(b)) ||
          urgency.indexOf(a.priority) - urgency.indexOf(b.priority) ||
          b.updatedAt.localeCompare(a.updatedAt),
      );
    return pageOf(desk, rows, (item) => ticketView(desk, item));
  }),

  reading('/platform/tickets/:ticketId', 'platform.support.view', (desk) => {
    const row = findTicket(desk);
    return row ? ticketDetail(desk, row.id) : missing();
  }),

  command<PlatformTicketInput, TicketRow>({
    method: 'put',
    path: '/platform/tickets/:ticketId',
    permission: 'platform.support.manage',
    shape: platformShapes.ticket,
    find: findTicket,
    refusal: (_, body, row) =>
      row.status === 'closed' && body.status !== 'open' ? conflict('status', 'closed') : null,
    run: (desk, body, row) => {
      const words = body.note.trim();
      const assigned = body.assigneeId !== row.assigneeId && body.assigneeId !== null;
      if (
        assigned &&
        !assigneesFor(desk.data, row.tenantId).some((item) => item.id === body.assigneeId)
      ) {
        return fieldsProblem({ assigneeId: 'not_possible' });
      }
      const facts = (from: Pick<TicketRow, 'status' | 'priority' | 'assigneeId'>) => ({
        status: from.status,
        priority: from.priority,
        assignee: staffIdOf(desk, from.assigneeId),
      });
      const changes = differences(facts(row), facts(body));
      if (changes.length === 0 && !words) return fieldsProblem({ note: 'nothing_changed' });
      if (body.status === 'resolved' && row.status !== 'resolved' && !words) {
        return fieldsProblem({ note: 'required' });
      }
      row.status = body.status;
      row.priority = body.priority;
      row.assigneeId = body.assigneeId;
      row.updatedAt = clock.now;
      row.version += 1;
      row.history.push({
        id: newId(desk.data, 'tev'),
        at: clock.now,
        byId: desk.me,
        changes,
        note: typed(words),
      });
      note(desk, {
        action: 'updated',
        resource: 'ticket',
        resourceId: row.id,
        resourceName: { en: row.number, bn: row.number },
        tenantId: row.tenantId,
        changes,
        reason: words,
      });
    },
    view: ticketDetail,
  }),

  reading('/platform/health', 'platform.operations.view', (desk) => ({
    services: desk.data.services.map((item) => serviceView(desk, item)),
    incidents: desk.data.incidents.map((item) => incidentView(desk, item)),
  })),

  command<PlatformIncidentInput>({
    path: '/platform/incidents',
    creates: true,
    permission: 'platform.operations.manage',
    shape: platformShapes.incident,
    run: (desk, body) => {
      const { data } = desk;
      if (body.serviceIds.length === 0) return fieldsProblem({ serviceIds: 'required' });
      const known = data.services.map((item) => item.id);
      if (!body.serviceIds.every((id) => known.includes(id))) {
        return fieldsProblem({ serviceIds: 'unknown' });
      }
      const id = newId(data, 'inc');
      const number = `ZS-I-${String(data.incidents.length + 31).padStart(4, '0')}`;
      data.incidents.unshift({
        id,
        version: 1,
        number,
        title: typed(body.title),
        impact: body.impact,
        status: 'investigating',
        serviceIds: body.serviceIds,
        startedAt: clock.now,
        resolvedAt: null,
        updates: [
          {
            id: newId(data, 'upd'),
            at: clock.now,
            byId: desk.me,
            status: 'investigating',
            message: typed(body.message),
          },
        ],
      });
      note(desk, {
        action: 'created',
        resource: 'incident',
        resourceId: id,
        resourceName: typed(body.title),
        changes: [{ field: 'impact', before: '', after: body.impact }],
      });
      return id;
    },
    view: oneIncident,
  }),

  command<PlatformIncidentUpdateInput, IncidentRow>({
    path: '/platform/incidents/:incidentId/updates',
    permission: 'platform.operations.manage',
    shape: platformShapes.incidentUpdate,
    find: (desk) => desk.data.incidents.find((item) => item.id === desk.params.incidentId),
    refusal: (_, _body, row) => (row.status === 'resolved' ? conflict('status', 'resolved') : null),
    run: (desk, body, row) => {
      const changes = differences({ status: row.status }, { status: body.status });
      row.updates.unshift({
        id: newId(desk.data, 'upd'),
        at: clock.now,
        byId: desk.me,
        status: body.status,
        message: typed(body.message),
      });
      row.status = body.status;
      if (body.status === 'resolved') row.resolvedAt = clock.now;
      row.version += 1;
      note(desk, {
        action: 'updated',
        resource: 'incident',
        resourceId: row.id,
        resourceName: row.title,
        changes,
        reason: body.message,
      });
    },
    view: oneIncident,
  }),

  reading('/platform/operators', 'platform.operators.view', (desk) => ({
    items: desk.data.operators.map((item) => operatorView(desk, item)),
  })),

  command<PlatformOperatorInput, OperatorRow>({
    method: 'put',
    path: '/platform/operators/:operatorId',
    permission: 'platform.operators.manage',
    shape: platformShapes.operator,
    find: (desk) => desk.data.operators.find((item) => item.id === desk.params.operatorId),
    refusal: (desk, body, row) => {
      const lock = lockOf(desk, row);
      if (lock) return problem(403, 'escalation', 'Beyond your own rights', { permissions: lock });
      return coversReach(desk.session.platform!, body)
        ? null
        : problem(403, 'escalation', 'Beyond your own rights', { permissions: 'holds_more' });
    },
    run: (desk, body, row) => {
      if (lacksView(body.permissions)) return fieldsProblem({ permissions: 'needs_view' });
      if (body.tenantIds?.some((id) => !desk.data.tenants.some((item) => item.id === id))) {
        return fieldsProblem({ tenantIds: 'unknown' });
      }
      const facts = (from: Pick<OperatorRow, 'permissions' | 'tenantIds' | 'active'>) => ({
        permissions: platformPermissions.filter((item) => from.permissions.includes(item)),
        tenants: from.tenantIds ? [...from.tenantIds].sort() : ['all'],
        active: from.active,
      });
      const changes = differences(facts(row), facts(body));
      if (changes.length === 0) return;
      row.permissions = facts(body).permissions;
      row.tenantIds = body.tenantIds;
      row.active = body.active;
      row.version += 1;
      note(desk, {
        action: 'updated',
        resource: 'operator',
        resourceId: row.id,
        resourceName: row.name,
        changes,
        reason: body.reason,
      });
    },
    view: (desk, id) =>
      operatorView(
        desk,
        desk.data.operators.find((item) => item.id === id)!,
      ),
  }),

  reading('/platform/audit', 'platform.audit.view', (desk) => {
    const { data } = desk;
    const wrong = filtersOf(
      desk.request,
      {
        resource: [
          'tenant',
          'configuration',
          'entitlements',
          'lifecycle',
          'data_request',
          'plan',
          'subscription',
          'invoice',
          'usage',
          'ticket',
          'incident',
          'operator',
        ],
        operatorId: data.operators.map((item) => item.id),
        tenantId: desk.tenants.map((item) => item.id),
      },
      ['from', 'to'],
    );
    if (wrong) return wrong;
    const query = queryOf(desk.request);
    const [resource, operatorId, tenantId, from, to] = [
      'resource',
      'operatorId',
      'tenantId',
      'from',
      'to',
    ].map((key) => query.get(key));
    const words = searchOf(desk);
    const rows = auditRows(desk).filter((item) => {
      const day = item.at.slice(0, 10);
      return (
        (!resource || item.resource === resource) &&
        (!operatorId || item.operatorId === operatorId) &&
        (!tenantId || item.tenantId === tenantId) &&
        (!from || day >= from) &&
        (!to || day <= to) &&
        contains(words, item.resourceName.en, item.resourceName.bn, item.reason)
      );
    });
    return pageOf(desk, rows, (item) => auditView(desk, item));
  }),
];
