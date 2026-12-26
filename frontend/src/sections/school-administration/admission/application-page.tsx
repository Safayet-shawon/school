'use client';

import { ArrowLeft, EllipsisVertical, History, PencilLine } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { Application } from '@/api/types';
import { Avatar } from '@/design-system/components/avatar';
import { Badge } from '@/design-system/components/badge';
import { Button, IconButton } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/design-system/components/menu';
import { SkeletonRows } from '@/design-system/components/states';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useDigits, useFormat } from '@/i18n/use-format';
import { useCan } from '@/platform/workspace-context';
import { QueryView } from '@/shared/shell/query-view';
import { stageOf, stages, Stages } from '@/shared/student-records/stages';
import { useRecordWords } from '@/shared/student-records/use-record-words';
import { Facts } from '../kit/facts';
import { StatusBadge } from '../kit/status-badge';
import { useDates } from '../kit/use-dates';
import { useMoment } from '../kit/use-moment';
import { usePersonalFacts } from '../students/use-personal-facts';
import { ApplicationFiles } from './application-files';
import { NextStep } from './next-step';
import { useApplication } from './queries';

const CorrectForm = whenOpened(() =>
  import('./application-forms').then((module) => module.CorrectForm),
);

export function ApplicationPage({ applicationId }: { applicationId: string }) {
  const t = useTranslations('Admission.application');
  const common = useTranslations('Common');
  const query = useApplication(applicationId);
  return (
    <>
      <Link
        href="/admin/admission/applications"
        className="mb-3 inline-flex min-h-11 items-center gap-1.5 text-label font-semibold text-primary hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t('back')}
      </Link>
      <QueryView
        page
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={8} label={common('loading')} />
          </Card>
        }
      >
        {(application) => <Details application={application} />}
      </QueryView>
    </>
  );
}

function Details({ application }: { application: Application }) {
  const t = useTranslations('Admission.application');
  const personal = usePersonalFacts();
  const { status } = application;
  return (
    <div className="grid gap-4">
      <Header application={application} />
      <Card className="px-4 py-5 md:px-6">
        <Stages
          label={t('stages')}
          names={(status === 'rejected' ? stages.slice(0, 3) : stages).map((stage) =>
            t(`stage_${stage}`),
          )}
          at={stageOf[status]}
        />
      </Card>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="grid gap-4">
          <NextStep application={application} />
          <ApplicationFiles application={application} />
          <Assessments application={application} />
          <Card>
            <CardHeader title={t('student')} />
            <div className="px-4 pb-4 md:px-6">
              <Facts items={personal(application.student)} />
            </div>
          </Card>
          <Guardians application={application} />
        </div>
        <div className="grid gap-4">
          <Choice application={application} />
          <Timeline application={application} />
          <Messages application={application} />
        </div>
      </div>
    </div>
  );
}

function Header({ application }: { application: Application }) {
  const t = useTranslations('Admission.application');
  const words = useTranslations('Admin.common');
  const localized = useLocalized();
  const mayAudit = useCan()('audit.view');
  const [form, setForm] = useState({ open: false, key: 0 });
  const name = localized(application.name);
  return (
    <header className="flex flex-wrap items-center gap-4">
      <Avatar name={name} size="lg" />
      <div className="min-w-0 flex-1 basis-60">
        <h1 className="flex flex-wrap items-center gap-x-3 gap-y-1 text-title font-semibold">
          {name}
          <StatusBadge status={application.status} />
        </h1>
        <p className="text-ink-secondary">
          {[
            application.reference,
            localized(application.class.name),
            localized(application.year.name),
          ].join(', ')}
        </p>
      </div>
      <div className="flex items-center gap-1.5">
        {application.allowed.includes('correct') ? (
          <Button
            variant="secondary"
            onClick={() => setForm(({ key }) => ({ open: true, key: key + 1 }))}
          >
            <PencilLine aria-hidden />
            {t('correct')}
          </Button>
        ) : null}
        {mayAudit ? (
          <Menu>
            <MenuTrigger asChild>
              <IconButton label={words('moreFor', { name })}>
                <EllipsisVertical aria-hidden />
              </IconButton>
            </MenuTrigger>
            <MenuContent align="end">
              <MenuItem asChild>
                <Link href={`/admin/activity?record=${encodeURIComponent(application.id)}`}>
                  <History className="size-4.5 shrink-0 text-ink-muted" aria-hidden />
                  {t('history')}
                </Link>
              </MenuItem>
            </MenuContent>
          </Menu>
        ) : null}
      </div>
      <CorrectForm
        key={form.key}
        open={form.open}
        onOpenChange={(open: boolean) => setForm((current) => ({ ...current, open }))}
        application={application}
      />
    </header>
  );
}

function Assessments({ application }: { application: Application }) {
  const t = useTranslations('Admission.application');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  if (application.assessments.length === 0) return null;
  return (
    <Card>
      <CardHeader title={t('assessments')} />
      <ul className="divide-y divide-line px-4 pb-3 md:px-6">
        {application.assessments.map((item) => (
          <li
            key={item.id}
            className="flex flex-wrap items-start justify-between gap-x-6 gap-y-1 py-3"
          >
            <div className="min-w-0">
              <p className="font-semibold">{dates.date(item.heldOn)}</p>
              {item.note ? <p className="text-label text-ink-secondary">{item.note}</p> : null}
              {item.recordedBy ? (
                <p className="text-label text-ink-muted">{localized(item.recordedBy)}</p>
              ) : null}
            </div>
            <div className="flex items-center gap-3">
              {item.score === null ? null : (
                <span className="font-semibold tabular-nums">
                  {t('scoreOf', { score: format.number(item.score) })}
                </span>
              )}
              <StatusBadge status={item.status} />
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Guardians({ application }: { application: Application }) {
  const t = useTranslations('Admission.application');
  const records = useTranslations('Records');
  const words = useRecordWords();
  const localized = useLocalized();
  const digits = useDigits();
  return (
    <Card>
      <CardHeader
        title={t('guardians')}
        description={application.guardians ? t('guardiansBody') : t('guardiansHidden')}
      />
      {application.guardians ? (
        <ul className="divide-y divide-line px-4 pb-3 md:px-6">
          {application.guardians.map((item, index) => (
            <li
              key={index}
              className="flex flex-wrap items-start justify-between gap-x-6 gap-y-1 py-3"
            >
              <div>
                <p className="flex flex-wrap items-center gap-2 font-semibold">
                  {localized(item.name)}
                  {item.primary ? <Badge tone="info">{records('firstContact')}</Badge> : null}
                </p>
                <p className="text-label text-ink-secondary">
                  {[words.relationship(item.relationship), item.occupation]
                    .filter(Boolean)
                    .join(', ')}
                </p>
              </div>
              <div className="text-label sm:text-right">
                <p className="font-medium">{digits(item.phone)}</p>
                {item.email ? <p className="break-all text-ink-secondary">{item.email}</p> : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  );
}

function Choice({ application }: { application: Application }) {
  const t = useTranslations('Admission.application');
  const records = useTranslations('Records');
  const localized = useLocalized();
  const format = useFormat();
  const { seats } = application;
  return (
    <Card>
      <CardHeader title={t('choice')} />
      <div className="px-4 pb-4 md:px-6">
        <Facts
          items={[
            [records('class'), localized(application.class.name)],
            ...(application.group
              ? ([[records('group'), localized(application.group.name)]] as const)
              : []),
            [records('shift'), localized(application.shift.name)],
            [records('campus'), localized(application.campus.name)],
            ...(seats ? ([[t('seatsFree'), format.number(seats.available)]] as const) : []),
          ]}
        />
        {seats ? (
          <p className="border-t border-line pt-2.5 text-label text-ink-muted">
            {t('seatsNote', {
              capacity: format.number(seats.capacity),
              enrolled: format.number(seats.enrolled),
              accepted: format.number(seats.accepted),
            })}
          </p>
        ) : null}
      </div>
    </Card>
  );
}

/** Every step with who took it and why. Earlier decisions are never replaced. */
function Timeline({ application }: { application: Application }) {
  const t = useTranslations('Admission.application');
  const localized = useLocalized();
  const when = useMoment();
  return (
    <Card>
      <CardHeader title={t('timeline')} />
      <ol className="grid gap-4 px-4 pb-5 md:px-6">
        {[...application.events].reverse().map((event) => (
          <li key={event.id} className="grid gap-1 border-l-2 border-line pl-3.5">
            <span className="flex flex-wrap items-center gap-2">
              <StatusBadge status={event.to} />
              {event.exceptional ? <Badge tone="warning">{t('exception')}</Badge> : null}
            </span>
            {event.reason ? <span className="whitespace-pre-line">{event.reason}</span> : null}
            <span className="text-label text-ink-muted">
              {localized(event.actor)}, {when(event.at)}
            </span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function Messages({ application }: { application: Application }) {
  const t = useTranslations('Admission.application');
  const when = useMoment();
  return (
    <Card>
      <CardHeader title={t('messages')} description={t('messagesBody')} />
      <ul className="divide-y divide-line px-4 pb-3 md:px-6">
        {application.messages.map((message) => (
          <li key={message.id} className="py-2.5">
            <span className="block">{t(`told_${message.about as 'submitted'}`)}</span>
            <span className="mt-0.5 flex flex-wrap items-center gap-2 text-label text-ink-muted">
              <Badge>{t('simulated')}</Badge>
              {when(message.at)}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
