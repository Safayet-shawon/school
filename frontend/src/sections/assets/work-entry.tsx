'use client';

import { Ban, CircleCheck, Play } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import * as z from 'zod/mini';
import { assetsService as service } from '@/api/services/assets';
import type { AssetCondition, AssetMaintenance } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { toast } from '@/design-system/components/toast';
import { useCanAnywhere } from '@/platform/workspace-context';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { MoneyField } from '@/shared/finance/money-field';
import { useMoney } from '@/shared/finance/use-money';
import { DateField, SelectField, TextAreaField, TwoColumns } from '@/shared/forms/fields';
import { day, text } from '@/shared/forms/schemas';
import { useDates } from '@/shared/forms/use-dates';
import { FormDrawer } from '@/shared/records/form-drawer';
import { conditionSchema, minorOf, optionalTaka } from './form-parts';
import { AssetName, Step, useAssetChoices, WorkBadge } from './parts';

/** One piece of work with its next step. The same entry stands on the asset and in the list. */
export function WorkEntry({
  job,
  readOnly,
  bare,
}: {
  job: AssetMaintenance;
  readOnly?: boolean;
  /** On the page of the asset its name would only repeat the heading. */
  bare?: boolean;
}) {
  const t = useTranslations('Assets.work');
  const conditions = useTranslations('Assets.condition');
  const dates = useDates();
  const money = useMoney();
  const can = useCanAnywhere();
  const [finishing, setFinishing] = useState(false);
  const waits = job.status === 'scheduled' || job.status === 'reported';
  const open = waits || job.status === 'in_progress';
  const facts = [
    job.dueOn && open ? t(job.overdue ? 'late' : 'due', { date: dates.date(job.dueOn) }) : '',
    job.completedOn ? dates.date(job.completedOn) : '',
    job.repeatMonths ? t('repeats', { count: job.repeatMonths }) : '',
    job.provider,
    job.costMinor === null
      ? job.estimatedCostMinor === null
        ? ''
        : t('expected', { amount: money(job.estimatedCostMinor) })
      : t('paid', { amount: money(job.costMinor) }),
  ].filter(Boolean);
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0 flex-1 basis-64">
        {bare ? null : <AssetName asset={job.asset} />}
        <p className="mt-1 wrap-anywhere">{job.description}</p>
        <p className="text-label text-ink-secondary">
          {job.number} · {t(`kinds.${job.kind}`)}
        </p>
        {facts.length > 0 ? (
          <p className="text-label text-ink-secondary">{facts.join(' · ')}</p>
        ) : null}
        {job.result ? (
          <p className="text-label wrap-anywhere">
            {job.result}
            {job.condition ? ` (${conditions(job.condition)})` : ''}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <WorkBadge status={job.status} />
        {!readOnly && open && can('assets.maintain') ? (
          <>
            {waits ? (
              <Step
                label={t('start')}
                about={job.number}
                icon={<Play aria-hidden />}
                title={`${t('start')}: ${job.number}`}
                description={t('startBody')}
                facts={[job.id, job.version, 'start']}
                send={(_, submissionKey) =>
                  service.startWork(job.id, { version: job.version, submissionKey, provider: '' })
                }
                done={t('started')}
              />
            ) : (
              <Button onClick={() => setFinishing(true)}>
                <CircleCheck aria-hidden />
                {t('finish')}
                <span className="sr-only">: {job.number}</span>
              </Button>
            )}
            <Step
              label={t('cancel')}
              about={job.number}
              icon={<Ban aria-hidden />}
              variant="secondary"
              tone="danger"
              title={`${t('cancel')}: ${job.number}`}
              description={t('cancelBody')}
              reason="required"
              facts={[job.id, job.version, 'cancel']}
              send={(reason, submissionKey) =>
                service.cancelWork(job.id, { version: job.version, submissionKey, reason })
              }
              done={t('cancelled')}
            />
          </>
        ) : null}
      </div>
      {finishing ? <FinishForm job={job} onClose={() => setFinishing(false)} /> : null}
    </div>
  );
}

interface FinishValues {
  completedOn: string;
  result: string;
  condition: AssetCondition;
  cost: string;
}

function FinishForm({ job, onClose }: { job: AssetMaintenance; onClose: () => void }) {
  const t = useTranslations('Assets.work');
  const common = useTranslations('Assets.common');
  const choices = useAssetChoices();
  const can = useCanAnywhere();
  const keyFor = useSubmissionKey();
  const save = useChange(({ cost, ...rest }: FinishValues) =>
    service.finishWork(job.id, {
      ...rest,
      costMinor: minorOf(cost),
      version: job.version,
      submissionKey: keyFor([job.id, job.version, rest, cost]),
    }),
  );
  return (
    <FormDrawer<FinishValues>
      open
      onOpenChange={onClose}
      title={`${t('finish')}: ${job.number}`}
      description={t('finishBody')}
      submitLabel={t('finish')}
      schema={z.object({
        completedOn: day(),
        result: text(500),
        condition: conditionSchema(),
        cost: optionalTaka(),
      })}
      values={{ completedOn: '', result: '', condition: 'good', cost: '' }}
      onSubmit={async (values) => {
        await save.mutateAsync(values);
        toast.success(t('finished'));
      }}
    >
      <TwoColumns>
        <DateField name="completedOn" label={t('completedOn')} />
        <SelectField
          name="condition"
          label={common('condition')}
          required
          options={choices.conditions}
        />
      </TwoColumns>
      <TextAreaField name="result" label={t('result')} required most={500} />
      {can('assets.costs') ? <MoneyField name="cost" label={t('cost')} /> : null}
    </FormDrawer>
  );
}
