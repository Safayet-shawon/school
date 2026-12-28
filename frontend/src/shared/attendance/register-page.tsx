'use client';

import { ArrowLeft, ClipboardPen, History, UsersRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import type { AttendanceRegister } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { DataTable } from '@/design-system/components/data-table';
import { Alert, SkeletonRows, StateMessage } from '@/design-system/components/states';
import { Text } from '@/design-system/components/typography';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useErrorText } from '@/shared/forms/use-error-text';
import { useMoment } from '@/shared/records/use-moment';
import { QueryView } from '@/shared/shell/query-view';
import { useRegister } from './queries';
import { Roll } from './roll';
import { RegisterRecorder } from './recorder';
import { markable, RegisterBadge, StatusMark } from './status';
import { useRegisterWords } from './use-register-words';

const CorrectionForm = whenOpened(() =>
  import('./correction-form').then((module) => module.CorrectionForm),
);

export type AttendanceBase = '/teacher/attendance' | '/admin/attendance';

/** One register: a form while it is open, and a record that only corrections change afterwards. */
export function RegisterPage({ sessionId, base }: { sessionId: string; base: AttendanceBase }) {
  const common = useTranslations('Common');
  const query = useRegister(sessionId);
  return (
    <QueryView
      query={query}
      page
      loading={
        <Card>
          <SkeletonRows rows={8} label={common('loading')} />
        </Card>
      }
    >
      {(register) => <Register register={register} base={base} />}
    </QueryView>
  );
}

function Register({ register, base }: { register: AttendanceRegister; base: AttendanceBase }) {
  const t = useTranslations('Teaching.register');
  const localized = useLocalized();
  const words = useRegisterWords();
  const errors = useErrorText('Teaching.errors');
  const { state, mayRecord, blocked, policy } = register;
  const heading = useRef<HTMLHeadingElement>(null);
  // Submitting takes the button away that had the focus. The heading tells what is there now.
  const [first] = useState(state);
  useEffect(() => {
    if (first !== 'submitted' && state === 'submitted') {
      window.scrollTo({ top: 0 });
      heading.current?.focus();
    }
  }, [first, state]);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <Link
            href={base}
            className="mb-1 inline-flex min-h-11 items-center gap-1.5 text-label font-semibold text-primary hover:underline md:min-h-8"
          >
            <ArrowLeft className="size-4" aria-hidden />
            {t('back')}
          </Link>
          <Text as="h1" variant="title" ref={heading} tabIndex={-1} className="outline-none">
            {words.title(register)}
          </Text>
          <p className="text-ink-secondary">
            {words.when(register)}
            {register.room ? ` · ${localized(register.room.name)}` : null}
          </p>
          <p className="mt-1.5 flex flex-wrap items-center gap-2 text-label text-ink-secondary">
            <RegisterBadge register={register} />
            {words.check(register)}
            {register.official ? ` · ${t('official')}` : null}
          </p>
          {register.substitute && register.teacher ? (
            <p className="mt-1 text-label text-ink-secondary">
              {t('substitute', { name: localized(register.teacher.name) })}
            </p>
          ) : null}
        </div>
      </div>
      {state === 'submitted' ? (
        <Submitted register={register} />
      ) : mayRecord ? (
        <RegisterRecorder register={register} />
      ) : (
        <Card>
          <StateMessage
            icon={UsersRound}
            title={(blocked && errors(blocked)) || t('notTaken')}
            description={t('notTakenBody', { count: register.entries.length })}
          />
        </Card>
      )}
      <p className="mt-4 text-caption text-ink-muted">
        {t('policy', {
          revision: policy.revision,
          late: policy.lateAfterMinutes,
          absent: policy.absentAfterMinutes,
        })}
        {policy.sample ? ` ${t('sample')}` : null}
      </p>
    </>
  );
}

function Submitted({ register }: { register: AttendanceRegister }) {
  const t = useTranslations('Teaching.register');
  const status = useTranslations('Teaching.status');
  const localized = useLocalized();
  const format = useFormat();
  const moment = useMoment();
  const words = useRegisterWords();
  const [form, setForm] = useState({ key: 0, open: false });
  const { counts, entries } = register;
  return (
    <div className="grid grid-cols-1 gap-4">
      {register.openCorrection ? <Alert tone="info" title={t('correctionOpen')} /> : null}
      <Card aria-labelledby="register-summary">
        <CardHeader
          title={t('summary')}
          titleId="register-summary"
          description={
            register.submittedBy && register.submittedAt
              ? t('submittedBy', {
                  name: localized(register.submittedBy),
                  at: moment(register.submittedAt),
                })
              : undefined
          }
          action={
            register.mayRequest && !register.openCorrection ? (
              <Button
                variant="secondary"
                onClick={() => setForm(({ key }) => ({ key: key + 1, open: true }))}
              >
                <ClipboardPen aria-hidden />
                {t('askCorrection')}
              </Button>
            ) : null
          }
        />
        <dl className="grid grid-cols-2 gap-px border-t border-line bg-line sm:grid-cols-5">
          {(['total', ...markable] as const).map((key) => (
            <div key={key} className="bg-surface px-4 py-3.5 first:max-sm:col-span-2 md:px-6">
              <dt className="text-label text-ink-secondary">
                {key === 'total' ? t('students') : status(key)}
              </dt>
              <dd className="text-heading font-semibold tabular-nums">
                {format.number(counts?.[key] ?? 0)}
              </dd>
            </div>
          ))}
        </dl>
        {register.told > 0 ? (
          <p className="border-t border-line px-4 py-3 text-label text-ink-secondary md:px-6">
            {t('told', { count: register.told })}
          </p>
        ) : null}
      </Card>
      <Card aria-labelledby="register-students" className="overflow-hidden">
        <CardHeader title={t('students')} titleId="register-students" />
        <DataTable
          caption={t('students')}
          rows={entries}
          getKey={(entry) => entry.student.id}
          columns={[
            {
              key: 'name',
              header: t('name'),
              role: 'lead',
              cell: ({ student }) => (
                <span className="flex items-baseline gap-3">
                  <Roll roll={student.roll} />
                  <span className="font-semibold">{localized(student.name)}</span>
                </span>
              ),
            },
            {
              key: 'status',
              header: t('status'),
              cell: (entry) => <StatusMark status={entry.status} />,
            },
            {
              key: 'details',
              header: t('details'),
              cell: (entry) => words.extras(entry) || '–',
            },
          ]}
        />
      </Card>
      <RegisterHistory register={register} />
      {register.mayRequest ? (
        <CorrectionForm
          key={form.key}
          open={form.open}
          onOpenChange={(open) => setForm((now) => ({ ...now, open }))}
          register={register}
        />
      ) : null}
    </div>
  );
}

/** Everything that ever happened to the register. A corrected mark keeps its old value here. */
function RegisterHistory({ register }: { register: AttendanceRegister }) {
  const t = useTranslations('Teaching.register');
  const localized = useLocalized();
  const moment = useMoment();
  const words = useRegisterWords();
  return (
    <Card aria-labelledby="register-history">
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <History className="size-5 text-primary" aria-hidden />
            {t('history')}
          </span>
        }
        titleId="register-history"
      />
      <ol className="divide-y divide-line border-t border-line">
        {register.history.map((event) => (
          <li key={`${event.kind} ${event.at}`} className="px-4 py-3.5 md:px-6">
            <p className="font-semibold">{t(`event_${event.kind}`)}</p>
            <p className="text-label text-ink-secondary">
              {localized(event.by)}, {moment(event.at)}
            </p>
            {event.reason ? <p className="mt-1 break-words">{event.reason}</p> : null}
            {event.changes.length > 0 ? (
              <ul className="mt-1.5 grid gap-1 border-l-2 border-line pl-3 text-label">
                {event.changes.map((change) => (
                  <li key={change.student.id}>
                    <span className="font-medium">{localized(change.student.name)}: </span>
                    <span className="text-ink-secondary">
                      {t('beforeAfter', {
                        before: words.value(change.before),
                        after: words.value(change.after),
                      })}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ol>
    </Card>
  );
}
