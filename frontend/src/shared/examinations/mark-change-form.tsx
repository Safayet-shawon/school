'use client';

import { useTranslations } from 'next-intl';
import { useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import type { ComponentMark, ExamComponent } from '@/api/types';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { limits } from '@/shared/academic-planning/limits';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { NumberField, RadioField, SelectField, TextAreaField } from '@/shared/forms/fields';
import { choice, text } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import { useMarkText } from './marks-sheet';

export interface MarkChange {
  componentId: string;
  state: 'present' | 'absent' | 'exempt';
  marks: number | null;
  reason: string;
  submissionKey: string;
}
interface Values {
  componentId: string;
  state: MarkChange['state'];
  marks: number;
  reason: string;
}

const schema = z
  .object({
    componentId: choice(),
    state: z.enum(['present', 'absent', 'exempt']),
    // An empty box reads as "not a number", which only matters when marks are asked for.
    marks: z.any(),
    reason: text(limits.reason),
  })
  .check(
    z.refine((value) => value.state !== 'present' || Number.isFinite(value.marks), {
      error: 'number',
      path: ['marks'],
    }),
  );

/**
 * Proposes another mark. The one that was handed in stays as it is until somebody else decides,
 * and it stays in the history afterwards.
 */
export function MarkChangeForm({
  open,
  onOpenChange,
  title,
  description,
  components,
  marks,
  allowExempt,
  send,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  components: readonly Pick<ExamComponent, 'id' | 'name' | 'maxMarks'>[];
  marks: readonly Pick<ComponentMark, 'componentId' | 'state' | 'marks'>[];
  allowExempt: boolean;
  send: (change: MarkChange) => Promise<unknown>;
}) {
  const t = useTranslations('Examinations.marks');
  const keyFor = useSubmissionKey();
  return (
    <FormDrawer<Values>
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      schema={schema}
      values={{
        componentId: components.length === 1 ? components[0]!.id : '',
        state: 'present',
        reason: '',
      }}
      submitLabel={t('sendProposal')}
      onSubmit={(values) => {
        const facts = {
          componentId: values.componentId,
          state: values.state,
          marks: values.state === 'present' ? values.marks : null,
          reason: values.reason.trim(),
        };
        return send({ ...facts, submissionKey: keyFor(facts) });
      }}
    >
      <Fields components={components} marks={marks} allowExempt={allowExempt} />
    </FormDrawer>
  );
}

function Fields({
  components,
  marks,
  allowExempt,
}: Pick<Parameters<typeof MarkChangeForm>[0], 'components' | 'marks' | 'allowExempt'>) {
  const t = useTranslations('Examinations.marks');
  const localized = useLocalized();
  const format = useFormat();
  const mark = useMarkText();
  const { componentId, state } = useWatch<Values>();
  const component = components.find((item) => item.id === componentId);
  const now = marks.find((item) => item.componentId === componentId);
  return (
    <>
      <SelectField
        name="componentId"
        label={t('part')}
        required
        options={components.map((item) => ({ value: item.id, label: localized(item.name) }))}
        hint={now ? t('markNow', { mark: mark(now) }) : undefined}
      />
      <RadioField
        name="state"
        label={t('newState')}
        required
        columns="sm:grid-cols-3"
        options={(
          ['present', 'absent', ...(allowExempt ? (['exempt'] as const) : [])] as const
        ).map((value) => ({ value, label: t(`state.${value}`) }))}
      />
      {state === 'present' ? (
        <NumberField
          name="marks"
          label={t('newMark')}
          inputMode="decimal"
          step="any"
          min={0}
          hint={component ? t('outOf', { marks: format.number(component.maxMarks) }) : undefined}
        />
      ) : null}
      <TextAreaField name="reason" label={t('why')} required most={limits.reason} />
    </>
  );
}
