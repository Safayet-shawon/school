'use client';

import { LifeBuoy } from 'lucide-react';
import { useTranslations } from 'next-intl';
import * as z from 'zod/mini';
import { useState } from 'react';
import { platformService as service, type TicketQuery } from '@/api/services/platform';
import type {
  PlatformTicketDetail,
  PlatformTicketPriority,
  PlatformTicketStatus,
} from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { useNamed } from '@/shared/finance/use-scope-filters';
import { BackLink } from '@/shared/finance/parts';
import { Facts } from '@/shared/forms/facts';
import { SelectField, TextAreaField, TwoColumns } from '@/shared/forms/fields';
import { choice, maybe, optionalText } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import { choicesOf, ticketPriorities, ticketStatuses } from './choices';
import {
  Changes,
  ListCard,
  LoadingCard,
  PriorityBadge,
  RowLink,
  TenantLink,
  TicketBadge,
  TimeLine,
  useMay,
} from './parts';
import { usePlatformKey, usePlatformOptions, useTicket, useTickets } from './queries';
import { ticketKeys } from './views';

export function TicketsPage() {
  const t = useTranslations('Platform');
  const localized = useLocalized();
  const moment = useMoment();
  const named = useNamed();
  const list = useUrlList(ticketKeys);
  const query = useTickets(list.query as TicketQuery);
  const operators = named(usePlatformOptions().data?.operators);
  return (
    <>
      <PageHeader title={t('tickets.title')} description={t('tickets.about')} />
      <ListCard
        title={t('tickets.title')}
        list={list}
        query={query}
        search={t('tickets.search')}
        filters={[
          {
            key: 'status',
            label: t('common.status'),
            all: t('common.allStatuses'),
            options: choicesOf(ticketStatuses, (value) => t(`ticketStatus.${value}`)),
          },
          {
            key: 'priority',
            label: t('tickets.priority'),
            all: t('tickets.allPriorities'),
            options: choicesOf(ticketPriorities, (value) => t(`priority.${value}`)),
          },
          {
            key: 'assignee',
            label: t('tickets.assignee'),
            all: t('tickets.allAssignees'),
            options: [{ value: 'none', label: t('tickets.nobody') }, ...operators],
          },
        ]}
        empty={{ icon: LifeBuoy, title: t('tickets.none'), body: t('tickets.noneBody') }}
        columns={[
          {
            key: 'subject',
            header: t('tickets.subject'),
            role: 'lead',
            cell: (row) => (
              <>
                <RowLink href={`/platform/tickets/${row.id}`}>{localized(row.subject)}</RowLink>
                <span className="block text-label text-ink-secondary">
                  {row.number} · {localized(row.tenant.name)}
                </span>
              </>
            ),
          },
          {
            key: 'priority',
            header: t('tickets.priority'),
            cell: (row) => <PriorityBadge priority={row.priority} />,
          },
          {
            key: 'status',
            header: t('common.status'),
            cell: (row) => <TicketBadge status={row.status} />,
          },
          {
            key: 'assignee',
            header: t('tickets.assignee'),
            cell: (row) => (row.assignee ? localized(row.assignee.name) : t('tickets.nobody')),
          },
          { key: 'updated', header: t('tickets.updated'), cell: (row) => moment(row.updatedAt) },
        ]}
        getKey={(row) => row.id}
      />
    </>
  );
}

export function TicketPage({ ticketId }: { ticketId: string }) {
  const t = useTranslations('Platform.tickets');
  const query = useTicket(ticketId);
  return (
    <>
      <BackLink href="/platform/tickets">{t('back')}</BackLink>
      <QueryView query={query} page loading={<LoadingCard />}>
        {(detail) => <Ticket detail={detail} />}
      </QueryView>
    </>
  );
}

function Ticket({ detail }: { detail: PlatformTicketDetail }) {
  const t = useTranslations('Platform');
  const localized = useLocalized();
  const moment = useMoment();
  const may = useMay();
  const [editing, setEditing] = useState(false);
  const { ticket } = detail;
  return (
    <>
      <PageHeader
        title={localized(ticket.subject)}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {ticket.number}
            <TicketBadge status={ticket.status} />
            <PriorityBadge priority={ticket.priority} />
          </span>
        }
        action={
          may('platform.support.manage') && ticket.status !== 'closed' ? (
            <Button onClick={() => setEditing(true)}>{t('tickets.work')}</Button>
          ) : null
        }
      />
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="grid grid-cols-1 gap-6">
          <Card>
            <CardHeader title={t('tickets.problem')} />
            <p className="px-4 pb-5 wrap-anywhere md:px-6">{localized(detail.description)}</p>
          </Card>
          <Card>
            <CardHeader title={t('audit.history')} />
            <TimeLine
              label={t('audit.history')}
              entries={detail.history.map((event) => ({
                id: event.id,
                at: event.at,
                by: event.by?.name ?? null,
                title: localized(event.note) || t('tickets.changed'),
                body: <Changes changes={event.changes} />,
              }))}
            />
          </Card>
        </div>
        <Card>
          <CardHeader title={t('tenant.facts')} />
          <div className="px-4 pb-4 md:px-6">
            <Facts
              items={[
                [t('common.institution'), <TenantLink key="tenant" tenant={ticket.tenant} />],
                [t('tickets.contact'), localized(detail.contact)],
                [t('tickets.categoryLabel'), t(`tickets.category.${ticket.category}`)],
                [
                  t('tickets.assignee'),
                  ticket.assignee ? localized(ticket.assignee.name) : t('tickets.nobody'),
                ],
                [t('tickets.opened'), moment(ticket.openedAt)],
                [t('tickets.updated'), moment(ticket.updatedAt)],
              ]}
            />
            <p className="mt-3 text-label text-ink-secondary">{t('tickets.noAccess')}</p>
          </div>
        </Card>
      </div>
      {editing ? <TicketForm detail={detail} onClose={() => setEditing(false)} /> : null}
    </>
  );
}

interface TicketValues {
  status: PlatformTicketStatus;
  priority: PlatformTicketPriority;
  assigneeId: string | null;
  note: string;
}

function TicketForm({ detail, onClose }: { detail: PlatformTicketDetail; onClose: () => void }) {
  const t = useTranslations('Platform');
  const named = useNamed();
  const { ticket } = detail;
  const keyFor = useSubmissionKey();
  const save = useChange(
    (values: TicketValues) =>
      service.changeTicket(ticket.id, {
        ...values,
        version: ticket.version,
        submissionKey: keyFor([ticket.version, values]),
      }),
    usePlatformKey('tickets', ticket.id),
  );
  return (
    <FormDrawer<TicketValues>
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={t('tickets.work')}
      description={ticket.number}
      schema={z.object({
        status: choice(),
        priority: choice(),
        assigneeId: maybe(),
        note: optionalText(500),
      })}
      values={{
        status: ticket.status,
        priority: ticket.priority,
        assigneeId: ticket.assignee?.id ?? null,
        note: '',
      }}
      onSubmit={(values) => save.mutateAsync(values).then(() => toast.success(t('common.saved')))}
    >
      <TwoColumns>
        <SelectField
          name="status"
          label={t('common.status')}
          required
          options={choicesOf(ticketStatuses, (value) => t(`ticketStatus.${value}`))}
        />
        <SelectField
          name="priority"
          label={t('tickets.priority')}
          required
          options={choicesOf(ticketPriorities, (value) => t(`priority.${value}`))}
        />
      </TwoColumns>
      <SelectField
        name="assigneeId"
        label={t('tickets.assignee')}
        noneLabel={t('tickets.nobody')}
        options={named(detail.assignees)}
      />
      <TextAreaField
        name="note"
        label={t('tickets.note')}
        hint={t('tickets.noteHint')}
        most={500}
      />
    </FormDrawer>
  );
}
