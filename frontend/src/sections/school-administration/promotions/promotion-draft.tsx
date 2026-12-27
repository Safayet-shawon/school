'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CircleAlert, TriangleAlert, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { toProblem } from '@/api/problem';
import { promotionsService } from '@/api/services/students';
import type {
  AcademicReference,
  Promotion,
  PromotionDecision,
  PromotionLine,
  PromotionLineInput,
} from '@/api/types';
import { Button, IconButton } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { Input } from '@/design-system/components/input';
import { Select } from '@/design-system/components/select';
import { Alert } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { cn } from '@/design-system/lib/cn';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useQueryKeys } from '@/platform/workspace-context';
import { Letters } from '@/shared/forms/letters';
import { usePlaceText } from '@/shared/student-records/use-place-text';
import { limits } from '@/shared/academic-planning/limits';
import { ProblemAlert } from '../kit/form-drawer';
import { useRefreshAdmin } from '../kit/queries';
import { WithReference } from '../kit/with-reference';

const ConfirmDialog = whenOpened(() =>
  import('@/design-system/components/overlay').then((module) => module.ConfirmDialog),
);
const ReasonDialog = whenOpened(() =>
  import('../kit/reason-dialog').then((module) => module.ReasonDialog),
);

const checkId = 'promotion-check';
const decisions: readonly PromotionDecision[] = ['promote', 'repeat', 'complete'];

const tooLong = (note: string) => note.trim().length > limits.reason;

const inputOf = ({
  studentId,
  decision,
  sectionId,
  roll,
  note,
}: PromotionLine): PromotionLineInput => ({ studentId, decision, sectionId, roll, note });

/**
 * One line for each student, with the decision and the place in the new year.
 * What is changed here is checked again when it is saved, and once more for
 * every line at the moment of confirming.
 */
export function Draft({ promotion }: { promotion: Promotion }) {
  return (
    <WithReference>
      {(reference) => <Editor promotion={promotion} reference={reference} />}
    </WithReference>
  );
}

function Editor({ promotion, reference }: { promotion: Promotion; reference: AcademicReference }) {
  const t = useTranslations('Students.promotion');
  const problems = useTranslations('Problems');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const client = useQueryClient();
  const keys = useQueryKeys();
  const refresh = useRefreshAdmin();
  const saved = promotion.lines.map(inputOf);
  const [lines, setLines] = useState(saved);
  const [asking, setAsking] = useState<'confirm' | 'cancel' | null>(null);
  const changed = JSON.stringify(lines) !== JSON.stringify(saved);
  const wrong = promotion.lines.filter((line) => line.problems.length > 0).length;

  useEffect(() => {
    if (!changed) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [changed]);

  const act = useMutation({
    mutationFn: ({ send }: { send: () => Promise<Promotion>; done: string }) => send(),
    onSuccess: (next, { done }) => {
      client.setQueryData(keys.admin.promotion(next.id), next);
      toast.success(done);
      setAsking(null);
      void refresh();
      // The result of the check stands above the list, so that is where to go next.
      setTimeout(() => document.getElementById(checkId)?.focus(), 0);
    },
  });
  const failed = act.error ? toProblem(act.error) : null;
  const { id, version } = promotion;
  const change = (studentId: string, next: Partial<PromotionLineInput>) =>
    setLines((current) =>
      current.map((line) => (line.studentId === studentId ? { ...line, ...next } : line)),
    );
  const save = () =>
    act.mutate({
      send: () =>
        promotionsService.update(id, {
          version,
          lines: lines.map((line) => ({ ...line, note: line.note.trim() })),
        }),
      done: t('saved'),
    });

  return (
    <div className="grid gap-4">
      <Alert tone="info" title={t('marks')} />
      {failed && asking !== 'cancel' ? (
        <ProblemAlert
          problem={failed}
          onReload={() => {
            act.reset();
            void refresh();
          }}
        />
      ) : null}
      <div id={checkId} tabIndex={-1} className="scroll-mt-24 outline-none">
        {changed ? (
          <Alert tone="warning" title={t('unsaved')} />
        ) : wrong > 0 ? (
          <Alert tone="warning" title={t('problems', { count: wrong })}>
            {t('problemsBody')}
          </Alert>
        ) : (
          <Alert tone="success" title={t('ready')} />
        )}
      </div>
      <Card>
        <div
          aria-hidden
          className="hidden gap-3 border-b border-line px-6 py-3 text-caption font-semibold text-ink-secondary lg:grid lg:grid-cols-(--line)"
          style={columns}
        >
          <span>{t('student')}</span>
          <span>{t('decision')}</span>
          <span>{t('section')}</span>
          <span>{t('roll')}</span>
        </div>
        <ul className="divide-y divide-line">
          {lines.map((line) => (
            <Line
              key={line.studentId}
              line={line}
              checked={promotion.lines.find((item) => item.studentId === line.studentId)!}
              // Results of the last check no longer hold for a line that was changed since.
              current={
                JSON.stringify(line) ===
                JSON.stringify(saved.find((item) => item.studentId === line.studentId))
              }
              toYearId={promotion.toYear.id}
              reference={reference}
              onChange={(next) => change(line.studentId, next)}
              onRemove={
                lines.length > 1
                  ? () => setLines((all) => all.filter((item) => item.studentId !== line.studentId))
                  : undefined
              }
            />
          ))}
        </ul>
      </Card>
      <div className="flex flex-wrap justify-end gap-2 max-sm:grid max-sm:justify-stretch">
        <Button
          variant="ghost"
          className="sm:mr-auto"
          onClick={() => {
            act.reset();
            setAsking('cancel');
          }}
        >
          {t('cancel')}
        </Button>
        <Button
          variant="secondary"
          // What does not fit is never cut. The line says so until it is shorter.
          disabled={!changed || lines.some(({ note }) => tooLong(note))}
          loading={act.isPending && !asking}
          onClick={save}
        >
          {t('save')}
        </Button>
        <Button
          disabled={changed || !promotion.ready}
          onClick={() => {
            act.reset();
            setAsking('confirm');
          }}
        >
          {t('confirm')}
        </Button>
      </div>
      <ConfirmDialog
        open={asking === 'confirm'}
        onOpenChange={(open: boolean) => setAsking(open ? 'confirm' : null)}
        title={t('confirmTitle', { count: promotion.lines.length })}
        description={t('confirmBody', { year: localized(promotion.toYear.name) })}
        confirmLabel={t('confirm')}
        cancelLabel={common('cancel')}
        loading={act.isPending}
        onConfirm={() =>
          act.mutate(
            { send: () => promotionsService.confirm(id, { version }), done: t('done') },
            // The reason is shown above the list, next to the lines it is about.
            {
              onError: () => {
                setAsking(null);
                void refresh();
              },
            },
          )
        }
      />
      <ReasonDialog
        open={asking === 'cancel'}
        onOpenChange={(open: boolean) => setAsking(open ? 'cancel' : null)}
        title={t('cancelTitle')}
        description={t('cancelBody')}
        confirmLabel={t('cancel')}
        tone="danger"
        reason="required"
        loading={act.isPending}
        problem={failed ? problems(failed.code) : null}
        onConfirm={(reason: string) =>
          act.mutate({
            send: () => promotionsService.cancel(id, { version, reason }),
            done: t('cancelled'),
          })
        }
      />
    </div>
  );
}

const columns = {
  '--line': 'minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1.4fr) 6.5rem 2.75rem',
} as React.CSSProperties;

/** Seen on small screens, where there is no heading row. The control has its own full name. */
const Labelled = ({ label, children }: { label: string; children: ReactNode }) => (
  <div>
    <span aria-hidden className="mb-1 block text-caption text-ink-muted lg:hidden">
      {label}
    </span>
    {children}
  </div>
);

function Line({
  line,
  checked,
  current,
  toYearId,
  reference,
  onChange,
  onRemove,
}: {
  line: PromotionLineInput;
  checked: PromotionLine;
  current: boolean;
  toYearId: string;
  reference: AcademicReference;
  onChange: (next: Partial<PromotionLineInput>) => void;
  onRemove?: () => void;
}) {
  const t = useTranslations('Students.promotion');
  const localized = useLocalized();
  const format = useFormat();
  const place = usePlaceText();
  const noteCount = useId();
  const name = localized(checked.name);
  const fromClass = checked.from?.class.id;
  const sectionsFor = (decision: PromotionDecision) => {
    const classes = reference.classes.filter(
      (item) => item.status === 'active' || item.id === fromClass,
    );
    const at = classes.findIndex((item) => item.id === fromClass);
    const target = decision === 'repeat' ? fromClass : classes[at + 1]?.id;
    return reference.sections.filter(
      (item) => item.yearId === toYearId && item.classId === target && item.status === 'active',
    );
  };
  const options = sectionsFor(line.decision);
  const problems = current ? checked.problems : [];
  const warnings = current ? checked.warnings : [];
  return (
    <li className={cn('grid gap-3 px-4 py-4 md:px-6', problems.length > 0 && 'bg-warning-soft/40')}>
      <div
        className="grid gap-3 max-lg:grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-(--line) lg:items-center"
        style={columns}
      >
        <div className="min-w-0">
          <p className="font-semibold">{name}</p>
          <p className="text-label text-ink-muted">
            {[
              checked.institutionalId,
              checked.from && place.class(checked.from),
              checked.fromRoll !== null && t('rollNow', { roll: format.number(checked.fromRoll) }),
            ]
              .filter(Boolean)
              .join(', ')}
          </p>
        </div>
        <div className="grid gap-3 max-lg:order-last max-lg:col-span-2 max-sm:grid-cols-1 sm:max-lg:grid-cols-[1fr_1fr_6.5rem] lg:contents">
          <Labelled label={t('decision')}>
            <Select
              aria-label={t('decisionFor', { name })}
              value={line.decision}
              onValueChange={(value) => {
                const decision = value as PromotionDecision;
                const [only, ...others] = sectionsFor(decision);
                if (decision === checked.decision) {
                  onChange({ decision, sectionId: checked.sectionId, roll: checked.roll });
                  return;
                }
                onChange(
                  decision === 'complete'
                    ? { decision, sectionId: null, roll: null }
                    : {
                        decision,
                        sectionId: only && others.length === 0 ? only.id : null,
                        roll: line.roll ?? checked.fromRoll,
                      },
                );
              }}
              options={decisions.map((value) => ({ value, label: t(`decision_${value}`) }))}
            />
          </Labelled>
          {line.decision === 'complete' ? (
            <p className="text-ink-muted max-lg:hidden lg:col-span-2">{t('left')}</p>
          ) : (
            <>
              <Labelled label={t('section')}>
                <Select
                  aria-label={t('sectionFor', { name })}
                  value={line.sectionId ?? ''}
                  placeholder={t('chooseSection')}
                  onValueChange={(sectionId) => onChange({ sectionId })}
                  options={options.map((item) => ({
                    value: item.id,
                    label: localized(item.name),
                  }))}
                />
              </Labelled>
              <Labelled label={t('roll')}>
                <Input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={9999}
                  aria-label={t('rollFor', { name })}
                  value={line.roll ?? ''}
                  onChange={(event) =>
                    onChange({
                      roll: event.target.value === '' ? null : Number(event.target.value),
                    })
                  }
                />
              </Labelled>
            </>
          )}
        </div>
        {onRemove ? (
          <IconButton label={t('remove', { name })} onClick={onRemove}>
            <X aria-hidden />
          </IconButton>
        ) : (
          <span aria-hidden />
        )}
      </div>
      {line.decision === 'repeat' ? (
        <Labelled label={t('why')}>
          <Input
            aria-label={t('whyFor', { name })}
            placeholder={t('why')}
            aria-invalid={tooLong(line.note) || undefined}
            aria-describedby={noteCount}
            value={line.note}
            onChange={(event) => onChange({ note: event.target.value })}
          />
          <div id={noteCount} className="mt-1">
            <Letters text={line.note} most={limits.reason} />
          </div>
        </Labelled>
      ) : null}
      {problems.length + warnings.length > 0 ? (
        <ul className="grid gap-1 text-label">
          {problems.map((code) => (
            <li key={code} className="flex items-start gap-2 font-semibold text-danger">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              {t(`problem_${code}`)}
            </li>
          ))}
          {warnings.map((code) => (
            <li key={code} className="flex items-start gap-2 text-warning">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              {t(`problem_${code}`)}
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}
