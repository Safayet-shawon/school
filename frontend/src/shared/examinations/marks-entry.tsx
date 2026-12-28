'use client';

import { RotateCcw, Save, Send } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { MarksRegister } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { Dialog } from '@/design-system/components/overlay';
import { Alert } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useFormat } from '@/i18n/use-format';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { Facts } from '@/shared/forms/facts';
import { LeaveGuard } from '@/shared/forms/leave-guard';
import { MarksGrid } from './marks-grid';
import { useMarksEntry } from './use-marks-entry';

/** Typing the marks, saving them as a draft, looking over the figures and handing them in. */
export function MarksEntryCard({ register }: { register: MarksRegister }) {
  const t = useTranslations('Examinations.marks');
  const common = useTranslations('Common');
  const format = useFormat();
  const refusal = useRefusal('Examinations.errors');
  const entry = useMarksEntry(register);
  const [strict, setStrict] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const { counts, sheet } = entry;
  const students = entry.base.entries.length;
  const busy = entry.save.isPending || entry.submission.isPending;
  const ready = counts.boxesMissing === 0 && counts.invalid === 0 && students > 0;

  const save = () => entry.save.mutate(sheet, { onSuccess: () => toast.success(t('draftSaved')) });
  const review = () => {
    setStrict(true);
    if (ready) setReviewing(true);
  };

  return (
    <>
      {entry.found ? (
        <Alert
          tone={entry.found.kind === 'restored' ? 'info' : 'warning'}
          title={t(`${entry.found.kind}Title`)}
          className="mb-4"
        >
          {t(`${entry.found.kind}Body`)}
          {entry.found.kind === 'restored' ? (
            <Button variant="secondary" size="sm" className="mt-2" onClick={entry.startOver}>
              <RotateCcw aria-hidden />
              {t('startOver')}
            </Button>
          ) : null}
        </Alert>
      ) : null}
      {entry.newer ? (
        <Alert live tone="warning" title={t('newerTitle')} className="mb-4">
          {t('newerBody')}
          <Button variant="secondary" size="sm" className="mt-2" onClick={entry.startOver}>
            {t('loadNewer')}
          </Button>
        </Alert>
      ) : null}
      <Card>
        <div className="border-b border-line px-4 py-3 text-label text-ink-secondary md:px-6">
          <p className="max-md:hidden">{t('keys')}</p>
          <p>
            {t(entry.base.rules.allowExempt ? 'lettersExempt' : 'letters')} {t('emptyIsMissing')}
          </p>
        </div>
        <MarksGrid entry={entry} strict={strict} />
      </Card>
      {/* Always in reach, however long the class is. */}
      <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 -mx-4 mt-4 border-y border-line bg-surface px-4 py-3 shadow-float md:bottom-4 md:mx-0 md:rounded-card md:border md:px-6">
        {entry.error ? (
          <Alert live tone="danger" title={refusal(entry.error) ?? ''} className="mb-3" />
        ) : strict && !ready ? (
          <Alert live tone="warning" title={t('notReadyTitle')} className="mb-3">
            {t('notReadyBody', {
              missing: format.number(counts.boxesMissing),
              invalid: format.number(counts.invalid),
            })}
          </Alert>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-label" aria-live="polite">
            <span className="font-semibold">
              {t('progress', {
                done: format.number(counts.complete),
                all: format.number(students),
              })}
            </span>
            <span className="block text-ink-secondary">
              {entry.dirty ? t(entry.isKept ? 'unsavedKept' : 'unsaved') : t('allSaved')}
            </span>
          </p>
          <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:[&>*]:flex-1">
            <Button
              variant="secondary"
              onClick={save}
              disabled={!entry.dirty || busy || counts.invalid > 0}
              loading={entry.save.isPending}
            >
              <Save aria-hidden />
              {t('saveDraft')}
            </Button>
            <Button onClick={review} disabled={busy}>
              <Send aria-hidden />
              {t('reviewSubmit')}
            </Button>
          </div>
        </div>
        {counts.invalid > 0 ? (
          <p className="mt-2 text-label text-danger">
            {t('invalidStopsSaving', { count: counts.invalid })}
          </p>
        ) : null}
      </div>
      <Dialog
        open={reviewing}
        onOpenChange={setReviewing}
        title={t('reviewTitle')}
        description={t('reviewBody')}
        closeLabel={common('close')}
        footer={
          <>
            <Button variant="secondary" onClick={() => setReviewing(false)}>
              {t('keepEditing')}
            </Button>
            <Button
              loading={entry.submission.isPending}
              onClick={() =>
                entry.submission.mutate(sheet, {
                  onSuccess: () => toast.success(t('submitted')),
                  onSettled: () => setReviewing(false),
                })
              }
            >
              {t('submit')}
            </Button>
          </>
        }
      >
        <Facts
          items={[
            [t('students'), format.number(students)],
            [t('complete'), format.number(counts.complete)],
            [t('withAbsence'), format.number(counts.absent)],
            [t('missing'), format.number(counts.missing)],
          ]}
        />
      </Dialog>
      <LeaveGuard active={entry.dirty} onLeave={entry.leave} />
    </>
  );
}
