'use client';

import { Archive, ArchiveRestore, Clock, CopyPlus, Lock, Pencil, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { periodsService } from '@/api/services/planning';
import type { AcademicReference, PeriodTemplate, TemplateDay } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Disclosure } from '@/design-system/components/collapsible';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { cn } from '@/design-system/lib/cn';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useChange, usePeriodTemplates } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { useDates } from '@/shared/forms/use-dates';
import { ReasonDialog } from '@/shared/records/reason-dialog';
import { isOpenYear, type Lookup } from '@/shared/records/reference';
import { StatusBadge } from '@/shared/records/status-badge';
import { useWeekdays } from '@/shared/records/use-weekdays';
import { lengthOf } from '@/shared/school-time';
import { QueryView } from '@/shared/shell/query-view';

const TemplateForm = whenOpened(() =>
  import('./template-form').then((module) => module.TemplateForm),
);

interface TemplatesTabProps {
  reference: AcademicReference;
  lookup: Lookup;
}

export function TemplatesTab({ reference, lookup }: TemplatesTabProps) {
  const t = useTranslations('Planning.periods');
  const common = useTranslations('Common');
  const query = usePeriodTemplates();
  const [editing, setEditing] = useState<{
    key: number;
    open: boolean;
    template: PeriodTemplate | null;
    copy: boolean;
  }>({ key: 0, open: false, template: null, copy: false });
  const edit = (template: PeriodTemplate | null, copy = false) =>
    setEditing((now) => ({ key: now.key + 1, open: true, template, copy }));
  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-ink-secondary">{t('templatesHint')}</p>
        <Button onClick={() => edit(null)} className="max-sm:w-full">
          <Plus aria-hidden />
          {t('newTemplate')}
        </Button>
      </div>
      <QueryView
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={5} label={common('loading')} />
          </Card>
        }
      >
        {(templates) =>
          templates.length === 0 ? (
            <Card>
              <StateMessage
                icon={Clock}
                title={t('noTemplates')}
                description={t('noTemplatesBody')}
              />
            </Card>
          ) : (
            <ul className="grid gap-4">
              {templates.map((template) => (
                <li key={template.id}>
                  <Template
                    template={template}
                    reference={reference}
                    lookup={lookup}
                    onEdit={() => edit(template)}
                    onCopy={() => edit(template, true)}
                  />
                </li>
              ))}
            </ul>
          )
        }
      </QueryView>
      <TemplateForm
        key={editing.key}
        open={editing.open}
        onOpenChange={(open) => setEditing((now) => ({ ...now, open }))}
        reference={reference}
        lookup={lookup}
        template={editing.template}
        copy={editing.copy}
      />
    </div>
  );
}

function Template({
  template,
  reference,
  lookup,
  onEdit,
  onCopy,
}: TemplatesTabProps & { template: PeriodTemplate; onEdit: () => void; onCopy: () => void }) {
  const t = useTranslations('Planning.periods');
  const words = useTranslations('Admin.common');
  const localized = useLocalized();
  const refusal = useRefusal();
  const [asking, setAsking] = useState(false);
  const status = useChange((next: 'active' | 'archived') =>
    periodsService.setTemplateStatus(template.id, { version: template.version, status: next }),
  );
  const archived = template.status === 'archived';
  const year = reference.years.find((item) => item.id === template.yearId);
  const open = Boolean(year && isOpenYear(year));
  const name = localized(template.name);
  const change = (next: 'active' | 'archived') =>
    status.mutate(next, {
      onSuccess: () => {
        setAsking(false);
        toast.success(words(next === 'archived' ? 'archived' : 'restored', { name }));
      },
      onError: (error) => (next === 'active' ? toast.error(refusal(error) ?? '') : undefined),
    });
  return (
    <Card aria-label={name}>
      <CardHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            {name}
            {archived ? <StatusBadge status="archived" /> : null}
          </span>
        }
        description={[
          lookup.name(template.yearId),
          lookup.name(template.shiftId),
          template.campusId ? lookup.name(template.campusId) : null,
          t('usedBy', { count: template.uses }),
        ]
          .filter(Boolean)
          .join(' · ')}
        action={
          open ? (
            <div className="flex flex-wrap gap-2">
              {archived ? (
                <Button
                  variant="secondary"
                  size="sm"
                  loading={status.isPending}
                  onClick={() => change('active')}
                >
                  <ArchiveRestore aria-hidden />
                  {words('restore')}
                </Button>
              ) : (
                <>
                  {template.locked ? null : (
                    <Button variant="secondary" size="sm" onClick={onEdit}>
                      <Pencil aria-hidden />
                      {words('edit')}
                      <span className="sr-only">: {name}</span>
                    </Button>
                  )}
                  <Button variant="secondary" size="sm" onClick={onCopy}>
                    <CopyPlus aria-hidden />
                    {t('copy')}
                    <span className="sr-only">: {name}</span>
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setAsking(true)}>
                    <Archive aria-hidden />
                    {words('archive')}
                    <span className="sr-only">: {name}</span>
                  </Button>
                </>
              )}
            </div>
          ) : undefined
        }
      />
      {template.locked && open && !archived ? (
        <p className="flex items-start gap-2 px-4 pb-3 text-label text-ink-secondary md:px-6">
          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
          {t('locked')}
        </p>
      ) : null}
      <div className="grid gap-5 border-t border-line px-4 py-4 md:px-6">
        {template.days.map((day) => (
          <Day key={day.weekdays.join()} day={day} />
        ))}
      </div>
      <ReasonDialog
        open={asking}
        onOpenChange={(next) => {
          status.reset();
          setAsking(next);
        }}
        title={words('archiveNamed', { name })}
        description={words('archiveBody')}
        confirmLabel={words('archive')}
        reason="none"
        loading={status.isPending}
        problem={refusal(status.error)}
        onConfirm={() => change('archived')}
      />
    </Card>
  );
}

/** The day as a line, drawn to scale. The same facts stand below it in words. */
function Day({ day }: { day: TemplateDay }) {
  const t = useTranslations('Planning.periods');
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const weekdays = useWeekdays();
  const lessons = day.periods.filter((item) => item.kind === 'lesson').length;
  return (
    <div>
      <p className="font-semibold">{day.weekdays.map((item) => weekdays[item]).join(', ')}</p>
      <p className="mb-2 text-label text-ink-secondary">
        {t('lessonCount', { count: lessons })}
        {day.periods.length > 0
          ? ` · ${dates.hours(day.periods[0]!.startsAt, day.periods.at(-1)!.endsAt)}`
          : null}
      </p>
      <div aria-hidden className="flex h-9 gap-0.5 overflow-hidden rounded-control">
        {day.periods.map((item) => (
          <span
            key={item.id}
            style={{ flexGrow: lengthOf(item), flexBasis: 0 }}
            className={cn(
              'grid min-w-0 place-items-center text-label font-semibold tabular-nums',
              item.kind === 'lesson' ? 'bg-primary-soft text-primary' : 'bg-line-strong/50',
            )}
          >
            {item.number === null ? null : format.number(item.number)}
          </span>
        ))}
      </div>
      <Disclosure title={t('showTimes')} triggerClassName="text-label text-primary">
        <ol className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
          {day.periods.map((item) => (
            <li
              key={item.id}
              className="flex justify-between gap-3 border-b border-line py-2 text-label"
            >
              <span className={item.kind === 'lesson' ? 'font-medium' : 'text-ink-secondary'}>
                {localized(item.name)}
              </span>
              <span className="tabular-nums">{dates.hours(item.startsAt, item.endsAt)}</span>
            </li>
          ))}
        </ol>
      </Disclosure>
    </div>
  );
}
