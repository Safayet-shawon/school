'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { coversService } from '@/api/services/planning';
import type { ScheduledLesson } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { RadioCards } from '@/design-system/components/choice';
import { Field, FieldError } from '@/design-system/components/field';
import { Textarea } from '@/design-system/components/input';
import { Dialog } from '@/design-system/components/overlay';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useCan } from '@/platform/workspace-context';
import { limits } from '@/shared/academic-planning/limits';
import { useChange, useCoverOptions } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { Letters } from '@/shared/forms/letters';
import { useErrorText } from '@/shared/forms/use-error-text';
import { useDates } from '@/shared/forms/use-dates';
import { QueryView } from '@/shared/shell/query-view';

interface AssignDialogProps {
  open: boolean;
  lesson: ScheduledLesson | null;
  onClose: () => void;
}

/** Offers only teachers who are free at that time. The API checks again when it is saved. */
export function AssignDialog({ open, lesson, onClose }: AssignDialogProps) {
  const t = useTranslations('Planning.substitutes');
  const admin = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const dates = useDates();
  const refusal = useRefusal();
  const words = useErrorText();
  const can = useCan();
  const everywhere = can('cover.assign') || can('timetables.view');
  const query = useCoverOptions(lesson?.id ?? null);
  const assign = useChange(coversService.assign);
  const [teacherId, setTeacherId] = useState('');
  const [reason, setReason] = useState('');
  const [missing, setMissing] = useState(false);
  const tooLong = reason.trim().length > limits.reason;
  const teachers = query.data?.teachers ?? [];
  const submit = () => {
    const teacher = teachers.find((item) => item.id === teacherId);
    if (!lesson || !teacher || !reason.trim()) return setMissing(true);
    if (tooLong) return;
    assign.mutate(
      { lessonId: lesson.id, teacherId, reason: reason.trim() },
      {
        onSuccess: () => {
          toast.success(
            t('assigned', {
              teacher: localized(teacher.name),
              section: localized(lesson.section.name),
            }),
          );
          onClose();
        },
      },
    );
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => (next ? undefined : onClose())}
      title={t('assign')}
      description={
        lesson
          ? [
              `${localized(lesson.section.name)}, ${localized(lesson.subject.name)}`,
              dates.date(lesson.date),
              dates.hours(lesson.startsAt, lesson.endsAt),
            ].join(' · ')
          : undefined
      }
      closeLabel={common('close')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {common('cancel')}
          </Button>
          <Button
            loading={assign.isPending}
            disabled={query.isSuccess && teachers.length === 0}
            onClick={submit}
          >
            {t('assign')}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        {assign.error ? <Alert live tone="danger" title={refusal(assign.error)} /> : null}
        <QueryView query={query} loading={<SkeletonRows rows={3} label={common('loading')} />}>
          {(options) =>
            options.teachers.length === 0 ? (
              <Alert tone="warning" title={t('nobody')}>
                {t('nobodyBody')}
              </Alert>
            ) : (
              <div className="grid gap-3">
                <p id="free-teachers" className="text-label font-semibold">
                  {t('free')}
                </p>
                {everywhere ? null : (
                  <p className="text-label text-ink-secondary">{t('ownPart')}</p>
                )}
                <RadioCards
                  aria-labelledby="free-teachers"
                  value={teacherId}
                  onValueChange={(value) => {
                    setTeacherId(value);
                  }}
                  className="max-h-72 auto-rows-max overflow-y-auto p-0.5"
                  options={options.teachers.map((teacher) => ({
                    value: teacher.id,
                    label: localized(teacher.name),
                    hint: [
                      teacher.teachesSubject ? t('sameSubject') : null,
                      t('thatDay', { count: teacher.lessonsThatDay }),
                      teacher.prefersNot ? t('prefersNot') : null,
                    ]
                      .filter(Boolean)
                      .join(' · '),
                  }))}
                />
                <FieldError message={missing && !teacherId ? t('chooseTeacher') : undefined} />
              </div>
            )
          }
        </QueryView>
        <Field
          label={admin('reason')}
          hint={admin('reasonHint')}
          required
          error={
            missing && !reason.trim()
              ? words('required')
              : tooLong
                ? words('too_long', limits.reason)
                : undefined
          }
          count={<Letters text={reason} most={limits.reason} />}
        >
          <Textarea rows={2} value={reason} onChange={(event) => setReason(event.target.value)} />
        </Field>
      </div>
    </Dialog>
  );
}
