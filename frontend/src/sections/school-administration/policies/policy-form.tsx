'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { get, useFieldArray, useFormContext, useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import { useMutation } from '@tanstack/react-query';
import { ApiProblem, toProblem } from '@/api/problem';
import { policiesService } from '@/api/services/administration';
import type {
  ApprovalPolicy,
  ExamRules,
  GradingTemplate,
  Policy,
  PolicyKind,
  PolicyRevision,
  PolicyUpdate,
  RoleId,
} from '@/api/types';
import { Button, IconButton } from '@/design-system/components/button';
import { Checkbox } from '@/design-system/components/choice';
import { FieldError } from '@/design-system/components/field';
import { Input } from '@/design-system/components/input';
import { toast } from '@/design-system/components/toast';
import { useFormat } from '@/i18n/use-format';
import { markApprovers, policyProblems, type PolicyBody } from '@/platform/policies/rules';
import {
  BothLanguages,
  CheckField,
  ChecksField,
  DateField,
  NumberField,
  SelectField,
  TextAreaField,
  TwoColumns,
} from '../kit/fields';
import { FormDrawer } from '../kit/form-drawer';
import { useReferenceQuery, useRefreshAdmin } from '../kit/queries';
import { day, text } from '../kit/schemas';
import { useErrorText } from '../kit/use-error-text';
import { examChoices } from './exam-choices';
import { GradeScale, ScaleCheck } from './grade-scale';

type Values = Omit<PolicyUpdate, 'expectedRevision'>;

/** The same rules the API applies, reported on the fields they concern. */
const schemaFor = (kind: PolicyKind) =>
  z.object({ effectiveFrom: day(), note: text(300), [kind]: z.any() }).check((context) => {
    const problems = policyProblems(kind, context.value as PolicyBody);
    for (const [field, code] of Object.entries(problems)) {
      context.issues.push({
        code: 'custom',
        input: context.value,
        message: code,
        path: [kind, ...field.split('.').map((part) => (/^\d+$/.test(part) ? Number(part) : part))],
      });
    }
  });

interface PolicyFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: PolicyKind;
  newest: PolicyRevision;
  onSaved: (policy: Policy) => void;
}

export function PolicyForm({ kind, newest, onSaved, ...drawer }: PolicyFormProps) {
  const t = useTranslations('Admin.policies');
  const refresh = useRefreshAdmin();
  const reference = useReferenceQuery();
  const save = useMutation({
    mutationFn: (values: Values) =>
      policiesService.save(kind, { ...values, expectedRevision: newest.revision }),
    onSuccess: async (saved) => {
      await refresh();
      onSaved(saved);
    },
  });
  if (!reference.data) return null;
  const { today } = reference.data;
  const earliest = newest.effectiveFrom > today ? newest.effectiveFrom : today;
  return (
    <FormDrawer<Values>
      {...drawer}
      title={t(`kind_${kind}`)}
      description={t(`about_${kind}`)}
      schema={schemaFor(kind)}
      values={{ effectiveFrom: earliest, note: '', [kind]: newest[kind] }}
      submitLabel={t('save')}
      onSubmit={async (values) => {
        try {
          await save.mutateAsync(values);
        } catch (error) {
          const problem = toProblem(error);
          // The API names fields inside the policy. The form keeps them one level deeper.
          throw new ApiProblem({
            status: problem.status,
            code: problem.code,
            title: problem.message,
            fields: Object.fromEntries(
              Object.entries(problem.fields).map(([field, code]) => [
                field === 'effectiveFrom' || field === 'note' ? field : `${kind}.${field}`,
                code,
              ]),
            ),
          });
        }
        toast.success(t('saved'));
      }}
    >
      {kind === 'attendance' ? <AttendanceFields /> : null}
      {kind === 'grading' ? <GradingFields /> : null}
      {kind === 'discipline' ? <DisciplineFields /> : null}
      {kind === 'approvals' ? <ApprovalFields /> : null}
      {kind === 'corrections' ? <CorrectionFields /> : null}
      <div className="grid gap-5 border-t border-line pt-5">
        <DateField
          name="effectiveFrom"
          label={t('effectiveFrom')}
          min={earliest}
          className="sm:max-w-xs"
        />
        <p className="-mt-3 text-caption text-ink-muted">{t('effectiveHint')}</p>
        <TextAreaField name="note" label={t('note')} required />
      </div>
    </FormDrawer>
  );
}

const staff: readonly RoleId[] = [
  'school_admin',
  'delegated_admin',
  'principal',
  'assistant_head',
  'class_teacher',
  'subject_teacher',
  'exam_controller',
  'finance',
  'inventory',
  'procurement',
  'cashier',
  'hr',
];

function useRoleOptions() {
  const names = useTranslations('Admin.roles.names');
  return staff.map((value) => ({ value, label: names(value) }));
}

function useMessage(name: string) {
  const { formState } = useFormContext();
  const words = useErrorText();
  return words((get(formState.errors, name) as { message?: string } | undefined)?.message);
}

function AttendanceFields() {
  const t = useTranslations('Admin.policies');
  return (
    <>
      <TwoColumns>
        <NumberField
          name="attendance.targetPercent"
          label={t('targetPercent')}
          hint={t('percentHint')}
        />
        <NumberField
          name="attendance.minimumPercent"
          label={t('minimumPercent')}
          hint={t('percentHint')}
        />
        <NumberField
          name="attendance.lateAfterMinutes"
          label={t('lateAfterMinutes')}
          hint={t('minutesHint')}
        />
        <NumberField
          name="attendance.absentAfterMinutes"
          label={t('absentAfterMinutes')}
          hint={t('minutesHint')}
        />
      </TwoColumns>
      <SelectField
        name="attendance.countBy"
        label={t('countBy')}
        required
        className="sm:max-w-xs"
        options={(['day', 'session'] as const).map((value) => ({
          value,
          label: t(`countBy_${value}`),
        }))}
      />
      <CheckField name="attendance.lateCountsAsPresent" label={t('lateCountsAsPresent')} />
      <TwoColumns>
        <SelectField
          name="attendance.officialCheckpoint"
          label={t('officialCheckpoint')}
          required
          options={(['start_of_day', 'after_break'] as const).map((value) => ({
            value,
            label: t(`officialCheckpoint_${value}`),
          }))}
        />
        <SelectField
          name="attendance.excused"
          label={t('excused')}
          required
          options={(['left_out', 'absent'] as const).map((value) => ({
            value,
            label: t(`excused_${value}`),
          }))}
        />
      </TwoColumns>
      <div className="grid gap-2">
        <CheckField name="attendance.secondCheckpoint" label={t('secondCheckpoint')} />
        <p className="text-caption text-ink-muted">{t('secondCheckpointHint')}</p>
      </div>
      <CheckField name="attendance.lessonAttendance" label={t('lessonAttendance')} />
      <CheckField name="attendance.trackEarlyExit" label={t('trackEarlyExit')} />
      <CheckField name="attendance.tellGuardians" label={t('tellGuardians')} />
      <TwoColumns>
        <NumberField
          name="attendance.opensBeforeMinutes"
          label={t('opensBeforeMinutes')}
          hint={t('opensHint')}
        />
        <NumberField
          name="attendance.submitWithinDays"
          label={t('submitWithinDays')}
          hint={t('submitHint')}
        />
      </TwoColumns>
      <DateField
        name="attendance.registersFrom"
        label={t('registersFrom')}
        className="sm:max-w-xs"
      />
      <p className="-mt-3 text-caption text-ink-muted">{t('registersFromHint')}</p>
    </>
  );
}

function GradingFields() {
  const t = useTranslations('Admin.policies');
  const { control, getValues, setValue } = useFormContext<Values>();
  const { fields, append, remove } = useFieldArray({
    control,
    name: 'grading.templates',
    keyName: 'key',
  });
  const error = useMessage('grading.templates');
  const makeMain = (index: number) =>
    getValues('grading.templates')?.forEach((_, i) =>
      setValue(`grading.templates.${i}.isDefault`, i === index, { shouldDirty: true }),
    );
  return (
    <div className="grid gap-5">
      <FieldError message={error} />
      {fields.map((field, index) => (
        <Scale
          key={field.key}
          index={index}
          onMain={() => makeMain(index)}
          onRemove={fields.length > 1 ? () => remove(index) : undefined}
        />
      ))}
      <Button
        variant="secondary"
        className="justify-self-start"
        onClick={() => {
          const first = getValues('grading.templates.0') as GradingTemplate;
          append({
            ...structuredClone(first),
            id: `scale_${crypto.randomUUID().slice(0, 8)}`,
            name: { en: '', bn: '' },
            isDefault: false,
          });
        }}
      >
        <Plus aria-hidden />
        {t('addScale')}
      </Button>
      <ExamRuleFields />
    </div>
  );
}

const rules = 'grading.examinations';

/** What a school without rules for examinations starts from. Each value is shown before saving. */
const firstExamRules: ExamRules = {
  fractions: 'down',
  marksDecimals: 0,
  absent: 'incomplete',
  allowExempt: false,
  componentPassing: true,
  gpaMethod: 'equal',
  gpaDecimals: 2,
  gpaRounding: 'half_up',
  failedCompulsory: 'fails_overall',
  optionalAbovePoint: 2,
  approvalBy: ['principal'],
};

/** How marks of an examination become a result, and who approves them. */
function ExamRuleFields() {
  const t = useTranslations('Admin.policies');
  const names = useTranslations('Admin.roles.names');
  const { control, setValue } = useFormContext<Values>();
  const current = useWatch({ control, name: rules });
  const select = (
    key: 'fractions' | 'absent' | 'gpaMethod' | 'gpaRounding' | 'failedCompulsory',
  ) => (
    <SelectField
      name={`${rules}.${key}`}
      label={t(`exam_${key}`)}
      required
      options={examChoices[key].map((value) => ({
        value,
        label: t(`exam_${key}_${value}` as 'exam_fractions_down'),
      }))}
    />
  );
  return (
    <section aria-labelledby="exam-rules" className="grid gap-5 border-t border-line pt-5">
      <div className="grid gap-1">
        <h3 id="exam-rules" className="text-lead font-semibold">
          {t('examRules')}
        </h3>
        <p className="text-label text-ink-secondary">{t('examRulesAbout')}</p>
      </div>
      {current ? (
        <>
          <TwoColumns>
            {select('fractions')}
            <NumberField
              name={`${rules}.marksDecimals`}
              label={t('exam_marksDecimals')}
              hint={t('exam_decimalsHint', { most: 2 })}
              min={0}
              max={2}
            />
            {select('absent')}
            {select('failedCompulsory')}
            {select('gpaMethod')}
            {select('gpaRounding')}
            <NumberField
              name={`${rules}.gpaDecimals`}
              label={t('exam_gpaDecimals')}
              hint={t('exam_decimalsHint', { most: 3 })}
              min={0}
              max={3}
            />
            <NumberField
              name={`${rules}.optionalAbovePoint`}
              label={t('exam_optionalAbovePoint')}
              hint={t('exam_optionalHint')}
              step="0.01"
              min={0}
              max={10}
            />
          </TwoColumns>
          <CheckField name={`${rules}.componentPassing`} label={t('exam_componentPassing')} />
          <CheckField name={`${rules}.allowExempt`} label={t('exam_allowExempt')} />
          <ChecksField
            name={`${rules}.approvalBy`}
            label={t('exam_approvalBy')}
            options={markApprovers.map((value) => ({ value, label: names(value) }))}
          />
        </>
      ) : (
        <Button
          variant="secondary"
          className="justify-self-start"
          onClick={() => setValue(rules, firstExamRules, { shouldDirty: true })}
        >
          <Plus aria-hidden />
          {t('addExamRules')}
        </Button>
      )}
    </section>
  );
}

function Scale({
  index,
  onMain,
  onRemove,
}: {
  index: number;
  onMain: () => void;
  onRemove?: () => void;
}) {
  const t = useTranslations('Admin.policies');
  const words = useTranslations('Admin.common');
  const format = useFormat();
  const name = `grading.templates.${index}` as const;
  const { control, register } = useFormContext<Values>();
  const { fields, append, remove } = useFieldArray({ control, name: `${name}.bands` });
  const template = useWatch({ control, name }) as GradingTemplate | undefined;
  const error = useMessage(name);
  if (!template) return null;
  const number = format.number(index + 1);
  return (
    <section
      aria-label={t('scaleNumber', { number })}
      className="grid gap-4 rounded-card border border-line p-4"
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-lead font-semibold">{t('scaleNumber', { number })}</h3>
        {onRemove && !template.isDefault ? (
          <IconButton label={t('removeScale', { number })} onClick={onRemove}>
            <Trash2 aria-hidden />
          </IconButton>
        ) : null}
      </div>
      <FieldError message={error} />
      <BothLanguages name={`${name}.name`} label={words('name')} />
      <Checkbox
        label={t(template.isDefault ? 'main' : 'makeMain')}
        checked={template.isDefault}
        disabled={template.isDefault}
        onCheckedChange={onMain}
      />
      <TwoColumns>
        <NumberField name={`${name}.passPercent`} label={t('passPercent')} min={0} max={100} />
        <NumberField name={`${name}.maxPoint`} label={t('maxPoint')} step="0.01" />
      </TwoColumns>
      <GradeScale bands={template.bands} passPercent={template.passPercent} />
      <ScaleCheck bands={template.bands} maxPoint={template.maxPoint} />
      <table className="w-full border-separate border-spacing-x-2 border-spacing-y-1.5">
        <caption className="sr-only">{t('scale')}</caption>
        <thead>
          <tr className="text-left text-caption text-ink-secondary">
            {(['grade', 'fromMark', 'toMark', 'point'] as const).map((key) => (
              <th key={key} scope="col" className="font-semibold">
                {t(key)}
              </th>
            ))}
            <td />
          </tr>
        </thead>
        <tbody>
          {fields.map((field, row) => (
            <tr key={field.id}>
              <td>
                <Input
                  aria-label={t('grade')}
                  maxLength={4}
                  {...register(`${name}.bands.${row}.grade`)}
                />
              </td>
              {(['from', 'to', 'point'] as const).map((key) => (
                <td key={key}>
                  <Input
                    type="number"
                    step={key === 'point' ? '0.01' : '1'}
                    aria-label={t(key === 'point' ? key : `${key}Mark`)}
                    {...register(`${name}.bands.${row}.${key}`, { valueAsNumber: true })}
                  />
                </td>
              ))}
              <td className="w-11">
                <IconButton
                  label={t('removeBand', { name: template.bands[row]?.grade ?? '' })}
                  onClick={() => remove(row)}
                >
                  <Trash2 aria-hidden />
                </IconButton>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Button
        variant="secondary"
        size="sm"
        className="justify-self-start"
        onClick={() => append({ grade: '', from: 0, to: 0, point: 0 })}
      >
        <Plus aria-hidden />
        {t('addBand')}
      </Button>
      <CheckField name={`${name}.optionalSubjectBonus`} label={t('optionalSubjectBonus')} />
    </section>
  );
}

function DisciplineFields() {
  const t = useTranslations('Admin.policies');
  const format = useFormat();
  const roles = useRoleOptions();
  const { control } = useFormContext<Values>();
  const { fields, append, remove } = useFieldArray({ control, name: 'discipline.steps' });
  const error = useMessage('discipline.steps');
  return (
    <>
      <NumberField
        name="discipline.countWithinDays"
        label={t('countWithinDays')}
        hint={t('daysUnit')}
        className="sm:max-w-xs"
      />
      <FieldError message={error} />
      <ol className="grid gap-4">
        {fields.map((field, index) => {
          const number = format.number(index + 1);
          const name = `discipline.steps.${index}`;
          return (
            <li key={field.id} className="grid gap-4 rounded-card border border-line p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lead font-semibold">{t('step', { number })}</h3>
                {fields.length > 1 ? (
                  <IconButton label={t('removeStep', { number })} onClick={() => remove(index)}>
                    <Trash2 aria-hidden />
                  </IconButton>
                ) : null}
              </div>
              <BothLanguages name={`${name}.name`} label={t('stepName')} />
              <TwoColumns>
                <NumberField name={`${name}.afterIncidents`} label={t('afterIncidents')} min={1} />
                <SelectField
                  name={`${name}.handledBy`}
                  label={t('handledBy')}
                  required
                  options={roles}
                />
              </TwoColumns>
              <CheckField name={`${name}.informGuardian`} label={t('informGuardian')} />
            </li>
          );
        })}
      </ol>
      <Button
        variant="secondary"
        className="justify-self-start"
        onClick={() =>
          append({
            name: { en: '', bn: '' },
            afterIncidents: fields.length + 1,
            handledBy: 'class_teacher',
            informGuardian: true,
          })
        }
      >
        <Plus aria-hidden />
        {t('addStep')}
      </Button>
      <WarningFields />
    </>
  );
}

const at = 'discipline.warnings';

/** The levels of an open case. A school that never had them starts from what is shown here. */
function WarningFields() {
  const t = useTranslations('Admin.policies');
  const format = useFormat();
  // Only people who follow students can handle a case.
  const roles = useRoleOptions().slice(0, 6);
  const { control } = useFormContext<Values>();
  const levels = useWatch({ control, name: `${at}.levels` });
  if (!Array.isArray(levels)) return null;
  return (
    <section aria-labelledby="warning-levels" className="grid gap-5 border-t border-line pt-5">
      <div className="grid gap-1">
        <h3 id="warning-levels" className="text-lead font-semibold">
          {t('levels')}
        </h3>
        <p className="text-label text-ink-secondary">{t('levelsAbout')}</p>
      </div>
      <ol className="grid gap-4">
        {levels.map((_, index) => (
          <li key={index} className="grid gap-4 rounded-card border border-line p-4">
            <h4 className="font-semibold">{t('level', { number: format.number(index + 1) })}</h4>
            <BothLanguages name={`${at}.levels.${index}.name`} label={t('levelName')} />
            <ChecksField
              name={`${at}.levels.${index}.handledBy`}
              label={t('handledBy')}
              options={roles}
            />
            <NumberField
              name={`${at}.levels.${index}.reviewWithinDays`}
              label={t('reviewWithinDays')}
              hint={t('daysUnit')}
              min={1}
              max={60}
              className="sm:max-w-xs"
            />
          </li>
        ))}
      </ol>
      <CheckField name={`${at}.requireVerification`} label={t('requireVerification')} />
      <fieldset className="grid gap-3">
        <legend className="mb-3 text-label font-semibold">{t('mayMoveUp')}</legend>
        <CheckField name={`${at}.escalateWhenIncomplete`} label={t('escalateWhenIncomplete')} />
        <CheckField name={`${at}.escalateWhenOverdue`} label={t('escalateWhenOverdue')} />
        <CheckField name={`${at}.escalateWhenNotImproved`} label={t('escalateWhenNotImproved')} />
      </fieldset>
      <TwoColumns>
        <NumberField
          name={`${at}.mostDeferrals`}
          label={t('mostDeferrals')}
          hint={t('timesHint')}
          min={0}
          max={10}
        />
        <NumberField
          name={`${at}.informGuardianFromLevel`}
          label={t('informGuardianFromLevel')}
          hint={t('levelHint')}
          min={1}
          max={4}
        />
        <NumberField
          name={`${at}.guardianAnswerWithinDays`}
          label={t('guardianAnswerWithinDays')}
          hint={t('daysUnit')}
          min={1}
          max={60}
        />
        <NumberField
          name={`${at}.warningEndsAfterDays`}
          label={t('warningEndsAfterDays')}
          hint={t('daysUnit')}
          min={0}
        />
        <NumberField
          name={`${at}.clearanceFromLevel`}
          label={t('clearanceFromLevel')}
          hint={t('levelHint')}
          min={1}
          max={4}
        />
      </TwoColumns>
      <ChecksField name={`${at}.clearanceBy`} label={t('clearanceBy')} options={roles} />
      <ChecksField name={`${at}.overrideBy`} label={t('overrideBy')} options={roles} />
      <CheckField name={`${at}.allowSkipping`} label={t('allowSkipping')} />
      <div className="grid gap-2">
        <CheckField name={`${at}.allowRestriction`} label={t('allowRestriction')} />
        <p className="text-caption text-ink-muted">{t('restrictionHint')}</p>
      </div>
    </section>
  );
}

function ApprovalFields() {
  const t = useTranslations('Admin.policies');
  const roles = useRoleOptions();
  const { control } = useFormContext<Values>();
  const rules = useWatch({ control, name: 'approvals.rules' }) as ApprovalPolicy['rules'];
  return (
    <ul className="grid gap-4">
      {rules.map((rule, index) => (
        <li key={rule.kind} className="grid gap-4 rounded-card border border-line p-4">
          <h3 className="text-lead font-semibold">{t(`request_${rule.kind}`)}</h3>
          <RuleError index={index} />
          <ChecksField
            name={`approvals.rules.${index}.approvers`}
            label={t('approvers')}
            options={roles}
          />
          <TwoColumns>
            <SelectField
              name={`approvals.rules.${index}.secondApprover`}
              label={t('secondApprover')}
              noneLabel={t('noSecond')}
              options={roles}
            />
            <NumberField
              name={`approvals.rules.${index}.answerWithinDays`}
              label={t('answerWithinDays')}
              hint={t('daysUnit')}
              min={1}
              max={60}
            />
          </TwoColumns>
        </li>
      ))}
    </ul>
  );
}

function RuleError({ index }: { index: number }) {
  return <FieldError message={useMessage(`approvals.rules.${index}`)} />;
}

function CorrectionFields() {
  const t = useTranslations('Admin.policies');
  const roles = useRoleOptions();
  return (
    <>
      <ChecksField name="corrections.requestedBy" label={t('requestedBy')} options={roles} />
      <ChecksField name="corrections.approvedBy" label={t('approvedBy')} options={roles} />
      <NumberField
        name="corrections.windowDays"
        label={t('windowDays')}
        hint={t('windowHint')}
        className="sm:max-w-xs"
      />
      <CheckField name="corrections.reasonRequired" label={t('reasonRequired')} />
      <CheckField name="corrections.allowInClosedYear" label={t('allowInClosedYear')} />
    </>
  );
}
