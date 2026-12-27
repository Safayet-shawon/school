'use client';

import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  CalendarRange,
  CirclePause,
  CirclePlay,
  EllipsisVertical,
  History,
  KeyRound,
  PencilLine,
  UserRoundCog,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { membersService } from '@/api/services/administration';
import type { AssignmentRecord, MemberDetail } from '@/api/types';
import { Avatar } from '@/design-system/components/avatar';
import { Badge } from '@/design-system/components/badge';
import { Button, IconButton } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { DataTable } from '@/design-system/components/data-table';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/design-system/components/menu';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useCan, useCanAnywhere, useQueryKeys } from '@/platform/workspace-context';
import { QueryView } from '@/shared/shell/query-view';
import { permissionGroupNames, permissionGroups } from '../access/permission-groups';
import { useAccessDialogs } from '../access/use-access-dialogs';
import { usePermissionName, useScopeText } from '../access/use-access-words';
import { Facts } from '../kit/facts';
import { useLookup, useReferenceQuery } from '../kit/queries';
import { StatusBadge } from '../kit/status-badge';
import { useDates } from '../kit/use-dates';
import type { AccountStep } from './account-dialog';

const MemberForm = whenOpened(() => import('./member-form').then((module) => module.MemberForm));
const AccountDialog = whenOpened(() =>
  import('./account-dialog').then((module) => module.AccountDialog),
);

export function MemberPage({ memberId }: { memberId: string }) {
  const t = useTranslations('Admin.people');
  const common = useTranslations('Common');
  const keys = useQueryKeys();
  const query = useQuery({
    queryKey: keys.admin.member(memberId),
    queryFn: ({ signal }) => membersService.get(memberId, signal),
  });
  return (
    <>
      <Link
        href="/admin/people"
        className="mb-3 inline-flex min-h-11 items-center gap-1.5 text-label font-semibold text-primary hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t('back')}
      </Link>
      <QueryView
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={6} label={common('loading')} />
          </Card>
        }
      >
        {(member) => <Account member={member} />}
      </QueryView>
    </>
  );
}

function Account({ member }: { member: MemberDetail }) {
  const t = useTranslations('Admin.people');
  const localized = useLocalized();
  const mayManage = useCan()('members.manage');
  const mayGive = useCanAnywhere()('access.delegate');
  const maySeeRoutines = useCanAnywhere()('timetables.view');
  const words = useTranslations('Admin.common');
  const dialogs = useAccessDialogs();
  const name = localized(member.name);
  const open = member.assignments.filter(
    (item) => item.status === 'active' || item.status === 'paused',
  );
  const past = member.assignments.filter((item) => !open.includes(item));
  const giveable =
    mayGive &&
    !member.isSelf &&
    member.status !== 'suspended' &&
    member.category !== 'student' &&
    member.category !== 'guardian';

  return (
    <div className="grid gap-4">
      <header className="flex flex-wrap items-center gap-4">
        <Avatar name={name} size="lg" />
        <div className="min-w-0 flex-1 basis-60">
          <h1 className="flex flex-wrap items-center gap-x-3 gap-y-1 text-title font-semibold">
            {name}
            {member.isSelf ? <Badge tone="info">{t('you')}</Badge> : null}
          </h1>
          <p className="text-ink-secondary">{localized(member.title)}</p>
        </div>
        {member.category === 'teacher' && maySeeRoutines ? (
          <Button asChild variant="secondary">
            <Link href={`/admin/routines?teacherId=${encodeURIComponent(member.userId)}`}>
              <CalendarRange aria-hidden />
              {words('routine')}
            </Link>
          </Button>
        ) : null}
        {mayManage && member.manageable ? <AccountActions member={member} /> : null}
      </header>
      {mayManage && !member.manageable ? (
        <Alert tone="info" title={t('locked')} />
      ) : member.isSelf && mayGive ? (
        <Alert tone="info" title={t('self')} />
      ) : null}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid gap-4">
          <Card>
            <CardHeader
              title={t('current')}
              action={
                giveable ? (
                  <div className="flex flex-wrap gap-2">
                    <GiveButtons
                      onGive={(delegate) =>
                        dialogs.give({ delegate, person: { id: member.id, name } })
                      }
                    />
                  </div>
                ) : null
              }
            />
            <Assignments rows={open} empty={t('currentNone')} onOpen={dialogs.show} />
          </Card>
          <Effective member={member} />
          {past.length > 0 ? (
            <Card>
              <CardHeader title={t('past')} />
              <Assignments rows={past} empty="" onOpen={dialogs.show} />
            </Card>
          ) : null}
        </div>
        <Details member={member} />
      </div>
      {dialogs.element}
    </div>
  );
}

function GiveButtons({ onGive }: { onGive: (delegate: boolean) => void }) {
  const t = useTranslations('Admin.access');
  return (
    <>
      <Button variant="secondary" onClick={() => onGive(true)}>
        <UserRoundCog aria-hidden />
        {t('delegate')}
      </Button>
      <Button onClick={() => onGive(false)}>{t('give')}</Button>
    </>
  );
}

function AccountActions({ member }: { member: MemberDetail }) {
  const t = useTranslations('Admin.people');
  const words = useTranslations('Admin.common');
  const name = useLocalized()(member.name);
  const [form, setForm] = useState({ open: false, key: 0 });
  const [asked, setAsked] = useState<{ open: boolean; key: number; step: AccountStep }>({
    open: false,
    key: 0,
    step: 'suspend',
  });
  const ask = (step: AccountStep) => setAsked(({ key }) => ({ open: true, key: key + 1, step }));
  const next: AccountStep =
    member.status === 'active' ? 'suspend' : member.status === 'invited' ? 'accept' : 'reactivate';
  const Icon = next === 'suspend' ? CirclePause : CirclePlay;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        variant="secondary"
        onClick={() => setForm(({ key }) => ({ open: true, key: key + 1 }))}
      >
        <PencilLine aria-hidden />
        {words('edit')}
      </Button>
      {member.isSelf ? null : (
        <Button variant={next === 'suspend' ? 'secondary' : 'primary'} onClick={() => ask(next)}>
          <Icon aria-hidden />
          {t(next)}
        </Button>
      )}
      <Menu>
        <MenuTrigger asChild>
          <IconButton label={words('moreFor', { name })}>
            <EllipsisVertical aria-hidden />
          </IconButton>
        </MenuTrigger>
        <MenuContent align="end">
          <MenuItem icon={KeyRound} onSelect={() => ask('reset')}>
            {t('reset')}
          </MenuItem>
          <MenuItem asChild>
            <Link href={`/admin/activity?record=${member.id}`}>
              <History aria-hidden />
              {words('history')}
            </Link>
          </MenuItem>
        </MenuContent>
      </Menu>
      <MemberForm
        key={`form-${form.key}`}
        open={form.open}
        onOpenChange={(open: boolean) => setForm((current) => ({ ...current, open }))}
        member={member}
      />
      <AccountDialog
        key={`ask-${asked.key}`}
        open={asked.open}
        onOpenChange={(open: boolean) => setAsked((current) => ({ ...current, open }))}
        member={member}
        step={asked.step}
      />
    </div>
  );
}

function Assignments({
  rows,
  empty,
  onOpen,
}: {
  rows: readonly AssignmentRecord[];
  empty: string;
  onOpen: (row: AssignmentRecord) => void;
}) {
  const t = useTranslations('Admin.access');
  const roles = useTranslations('Admin.roles');
  const words = useTranslations('Admin.common');
  const dates = useDates();
  const scopeText = useScopeText();
  if (rows.length === 0) {
    return <p className="px-4 pb-6 text-ink-secondary md:px-6">{empty}</p>;
  }
  return (
    <DataTable
      caption={t('kind_all')}
      rows={rows}
      getKey={(row) => row.id}
      columns={[
        {
          key: 'role',
          header: roles('role'),
          role: 'lead',
          cell: (row) => (
            <>
              <span className="block font-semibold">{roles(`names.${row.role}`)}</span>
              {row.endsOn ? (
                <span className="block text-label text-ink-muted">
                  {t('until', { date: dates.date(row.endsOn) })}
                </span>
              ) : null}
            </>
          ),
        },
        { key: 'scope', header: t('scope'), cell: (row) => scopeText(row.scope) },
        {
          key: 'status',
          header: words('status'),
          cell: (row) => <StatusBadge status={row.status} />,
        },
        {
          key: 'actions',
          header: words('actions'),
          role: 'action',
          align: 'end',
          cell: (row) => (
            <Button
              variant="secondary"
              size="sm"
              aria-label={`${t('details')}: ${roles(`names.${row.role}`)}`}
              onClick={() => onOpen(row)}
              className="max-md:w-full"
            >
              {t('details')}
            </Button>
          ),
        },
      ]}
    />
  );
}

/** The sum of every role, because that is what the person really has. */
function Effective({ member }: { member: MemberDetail }) {
  const t = useTranslations('Admin.people');
  const roles = useTranslations('Admin.roles');
  const permissionName = usePermissionName();
  const scopeText = useScopeText();
  const through = (sources: readonly string[]) =>
    [
      ...new Set(
        member.assignments
          .filter((item) => sources.includes(item.id))
          .map((item) => roles(`names.${item.role}`)),
      ),
    ].join(', ');
  const groups = permissionGroupNames
    .map((group) => ({
      group,
      items: member.effective.filter((grant) =>
        (permissionGroups[group] as readonly string[]).includes(grant.permission),
      ),
    }))
    .filter(({ items }) => items.length > 0);
  return (
    <Card>
      <CardHeader title={t('effective')} description={t('effectiveBody')} />
      <div className="grid gap-5 px-4 pb-6 md:px-6">
        {groups.length === 0 ? <p className="text-ink-secondary">{t('effectiveNone')}</p> : null}
        {groups.map(({ group, items }) => (
          <section key={group}>
            <h3 className="text-label font-semibold text-ink-secondary">
              {roles(`group_${group}`)}
            </h3>
            <ul className="divide-y divide-line">
              {items.map((grant) => (
                <li
                  key={`${grant.permission}-${JSON.stringify(grant.scope)}`}
                  className="grid gap-x-6 py-2 sm:grid-cols-[1fr_1fr]"
                >
                  <span className="font-medium">{permissionName(grant.permission)}</span>
                  <span className="text-label text-ink-muted">
                    {scopeText(grant.scope)} · {through(grant.sources)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Card>
  );
}

function Details({ member }: { member: MemberDetail }) {
  const t = useTranslations('Admin.people');
  const words = useTranslations('Admin.common');
  const localized = useLocalized();
  const reference = useReferenceQuery().data;
  return (
    <Card>
      <CardHeader title={t('about')} action={<StatusBadge status={member.status} />} />
      <div className="px-4 pb-4 md:px-6">
        <Facts
          items={[
            [t('institutionalId'), member.institutionalId],
            [words('category'), t(`cat_${member.category}`)],
            [t('department'), localized(member.department) || words('notSet')],
            ...(member.otherInstitutions.length > 0
              ? ([
                  [
                    t('otherSchools'),
                    member.otherInstitutions.map((item) => localized(item)).join(', '),
                  ],
                ] as const)
              : []),
          ]}
        />
        {reference ? <Teaching member={member} reference={reference} /> : null}
      </div>
    </Card>
  );
}

function Teaching({
  member,
  reference,
}: {
  member: MemberDetail;
  reference: Parameters<typeof useLookup>[0];
}) {
  const t = useTranslations('Admin.people');
  const lookup = useLookup(reference);
  // Section names repeat every year, so only this year's are listed.
  const current = (id: string) =>
    reference.sections.some((item) => item.id === id && item.yearId === reference.activeYearId);
  const classTeacherOf = member.classTeacherOf.filter(current);
  const teaches = member.teaches.filter((item) => current(item.sectionId));
  const subjects = [...new Set(teaches.map((item) => item.subjectId))];
  return (
    <>
      {classTeacherOf.length > 0 ? (
        <section className="border-t border-line py-3">
          <h3 className="text-ink-secondary">{t('classTeacherOf')}</h3>
          <p className="font-semibold">{classTeacherOf.map(lookup.name).join('; ')}</p>
        </section>
      ) : null}
      {subjects.length > 0 ? (
        <section className="border-t border-line py-3">
          <h3 className="text-ink-secondary">{t('teaches')}</h3>
          <ul className="grid gap-1.5">
            {subjects.map((subject) => (
              <li key={subject}>
                <span className="block font-semibold">{lookup.name(subject)}</span>
                <span className="block text-label text-ink-muted">
                  {teaches
                    .filter((item) => item.subjectId === subject)
                    .map((item) => lookup.name(item.sectionId))
                    .join('; ')}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
