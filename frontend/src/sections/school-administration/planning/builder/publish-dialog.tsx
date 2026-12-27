'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toProblem } from '@/api/problem';
import { timetablesService } from '@/api/services/planning';
import type { TimetableSummary } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Field } from '@/design-system/components/field';
import { DateInput, Textarea } from '@/design-system/components/input';
import { Dialog } from '@/design-system/components/overlay';
import { Alert } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useQueryKeys } from '@/platform/workspace-context';
import { limits } from '@/shared/academic-planning/limits';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { isCalendarDay } from '@/shared/calendar-day';
import { Letters } from '@/shared/forms/letters';
import { useDates } from '@/shared/forms/use-dates';
import { useErrorText } from '@/shared/forms/use-error-text';
import { addDays } from '@/shared/school-time';
import { ConflictList } from './conflict-panel';

interface PublishDialogProps {
  open: boolean;
  onClose: () => void;
  items: readonly TimetableSummary[];
  today: string;
  /** The lessons as they are saved, for a last check on the chosen day. Only for one routine. */
  entries?: Parameters<typeof timetablesService.check>[0]['entries'];
  onPublished?: () => void;
}

/** The last step. Several routines are published together or not at all. */
export function PublishDialog({
  open,
  onClose,
  items,
  today,
  entries,
  onPublished,
}: PublishDialogProps) {
  const t = useTranslations('Planning.publish');
  const admin = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const dates = useDates();
  const format = useFormat();
  const refusal = useRefusal();
  const words = useErrorText();
  const keys = useQueryKeys();
  const [from, setFrom] = useState(addDays(today, 1));
  const [note, setNote] = useState('');
  const only = items.length === 1 ? items[0] : undefined;
  const valid = isCalendarDay(from);
  const tooLong = note.trim().length > limits.reason;

  const check = useQuery({
    queryKey: keys.admin.planning.check(only?.id ?? '', `publish ${only?.version} ${from}`),
    queryFn: ({ signal }) =>
      timetablesService.check(
        {
          timetableId: only!.id,
          templateId: only!.templateId,
          entries: entries!,
          effectiveFrom: from,
        },
        signal,
      ),
    enabled: open && valid && Boolean(only && entries),
  });
  const publish = useChange(() =>
    timetablesService.publish({
      items: items.map(({ id, version }) => ({ id, version })),
      effectiveFrom: from,
      note: note.trim(),
    }),
  );
  const dateProblem = publish.error ? toProblem(publish.error).fields.effectiveFrom : undefined;
  const blocking = check.data?.blocking ?? 0;

  const close = () => {
    publish.reset();
    onClose();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => (next ? undefined : close())}
      title={
        only
          ? t('titleOne', { name: localized(only.section.name) })
          : t('titleMany', { count: items.length })
      }
      description={t('description')}
      closeLabel={common('close')}
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            {common('cancel')}
          </Button>
          <Button
            loading={publish.isPending}
            disabled={!valid || blocking > 0 || tooLong}
            onClick={() =>
              publish.mutate(undefined, {
                onSuccess: () => {
                  toast.success(t('done', { count: items.length, date: dates.date(from) }));
                  close();
                  onPublished?.();
                },
              })
            }
          >
            {t('submit')}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        {publish.error && !dateProblem ? (
          <Alert live tone="danger" title={refusal(publish.error)}>
            {t('nothingChanged')}
          </Alert>
        ) : null}
        {only ? null : (
          <p className="text-label text-ink-secondary">
            {items.map((item) => localized(item.section.name)).join(', ')}
          </p>
        )}
        <Field
          label={t('from')}
          required
          hint={
            valid
              ? format.dateTime(new Date(`${from}T12:00:00Z`), 'fullDate', { timeZone: 'UTC' })
              : undefined
          }
          error={words(dateProblem)}
        >
          <DateInput
            value={from}
            min={today}
            onChange={(event) => {
              setFrom(event.target.value);
              publish.reset();
            }}
          />
        </Field>
        <p className="text-label text-ink-secondary">{t('replaces')}</p>
        {check.data && check.data.conflicts.length > 0 ? (
          <div className="-mx-1 max-h-64 overflow-y-auto rounded-control border border-line pt-3">
            <ConflictList conflicts={check.data.conflicts} />
          </div>
        ) : null}
        <Field
          label={t('note')}
          hint={admin('reasonHint')}
          optionalText={common('optional')}
          error={tooLong ? words('too_long', limits.reason) : undefined}
          count={<Letters text={note} most={limits.reason} />}
        >
          <Textarea rows={2} value={note} onChange={(event) => setNote(event.target.value)} />
        </Field>
      </div>
    </Dialog>
  );
}
