'use client';

import { useTranslations } from 'next-intl';
import type {
  ApprovalPolicy,
  AttendancePolicy,
  CorrectionPolicy,
  DisciplinePolicy,
  ExamRules,
  GradingTemplate,
  PolicyRevision,
  RoleId,
  WarningPolicy,
} from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { DataTable } from '@/design-system/components/data-table';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useDates } from '@/shared/forms/use-dates';
import { Facts } from '../kit/facts';
import { GradeScale } from './grade-scale';

/** One version of a policy, read as sentences and tables rather than as a form. */
export function PolicyView({ revision }: { revision: PolicyRevision }) {
  if (revision.attendance) return <Attendance policy={revision.attendance} />;
  if (revision.grading) {
    return (
      <div className="grid gap-8">
        {revision.grading.templates.map((template) => (
          <Grading key={template.id} template={template} />
        ))}
        {revision.grading.examinations ? (
          <Examinations rules={revision.grading.examinations} />
        ) : null}
      </div>
    );
  }
  if (revision.discipline) return <Discipline policy={revision.discipline} />;
  if (revision.approvals) return <Approvals policy={revision.approvals} />;
  if (revision.corrections) return <Corrections policy={revision.corrections} />;
  return null;
}

function useWords() {
  const t = useTranslations('Admin.policies');
  const names = useTranslations('Admin.roles.names');
  const format = useFormat();
  return {
    t,
    format,
    yes: (value: boolean) => t(value ? 'yes' : 'no'),
    roles: (ids: readonly RoleId[]) => ids.map((id) => names(id)).join(', '),
    percent: (value: number) => t('percent', { count: format.number(value) }),
  };
}

function Attendance({ policy }: { policy: AttendancePolicy }) {
  const { t, yes, percent } = useWords();
  const { date: day } = useDates();
  return (
    <>
      <div className="mb-3" aria-hidden>
        <div className="relative h-3 rounded-full bg-sunken">
          <span
            className="absolute inset-y-0 left-0 rounded-full bg-primary"
            style={{ width: `${policy.targetPercent}%` }}
          />
          <span
            className="absolute -inset-y-1 w-0.5 bg-ink"
            style={{ left: `${policy.minimumPercent}%` }}
          />
        </div>
      </div>
      <Facts
        items={[
          [t('targetPercent'), percent(policy.targetPercent)],
          [t('minimumPercent'), percent(policy.minimumPercent)],
          [t('lateAfterMinutes'), t('minutes', { count: policy.lateAfterMinutes })],
          [t('absentAfterMinutes'), t('minutes', { count: policy.absentAfterMinutes })],
          [t('lateCountsAsPresent'), yes(policy.lateCountsAsPresent)],
          [t('countBy'), t(`countBy_${policy.countBy}`)],
          [t('officialCheckpoint'), t(`officialCheckpoint_${policy.officialCheckpoint}`)],
          [t('secondCheckpoint'), yes(policy.secondCheckpoint)],
          [t('lessonAttendance'), yes(policy.lessonAttendance)],
          [t('trackEarlyExit'), yes(policy.trackEarlyExit)],
          [t('excused'), t(`excused_${policy.excused}`)],
          [t('tellGuardians'), yes(policy.tellGuardians)],
          [t('opensBeforeMinutes'), t('beforeLesson', { count: policy.opensBeforeMinutes })],
          [t('submitWithinDays'), t('days', { count: policy.submitWithinDays })],
          [t('registersFrom'), day(policy.registersFrom)],
        ]}
      />
    </>
  );
}

function Grading({ template }: { template: GradingTemplate }) {
  const { t, yes, percent, format } = useWords();
  const localized = useLocalized();
  const bands = [...template.bands].sort((a, b) => b.from - a.from);
  return (
    <section>
      <h3 className="mb-3 flex items-center gap-3 text-lead font-semibold">
        {localized(template.name)}
        {template.isDefault ? <Badge tone="info">{t('main')}</Badge> : null}
      </h3>
      <GradeScale bands={template.bands} passPercent={template.passPercent} />
      <DataTable
        caption={localized(template.name)}
        className="mt-4"
        rows={bands}
        getKey={(band) => band.grade}
        columns={[
          {
            key: 'grade',
            header: t('grade'),
            role: 'lead',
            cell: (band) => <span className="font-semibold">{band.grade}</span>,
          },
          {
            key: 'marks',
            header: t('scale'),
            cell: (band) =>
              t('marksRange', { from: format.number(band.from), to: format.number(band.to) }),
          },
          {
            key: 'point',
            header: t('point'),
            align: 'end',
            cell: (band) => format.number(band.point, { minimumFractionDigits: 2 }),
          },
        ]}
      />
      <Facts
        items={[
          [t('passPercent'), percent(template.passPercent)],
          [t('maxPoint'), format.number(template.maxPoint, { minimumFractionDigits: 2 })],
          [t('optionalSubjectBonus'), yes(template.optionalSubjectBonus)],
        ]}
      />
    </section>
  );
}

function Examinations({ rules }: { rules: ExamRules }) {
  const { t, yes, roles, format } = useWords();
  return (
    <section>
      <h3 className="text-lead font-semibold">{t('examRules')}</h3>
      <p className="mt-1 mb-3 text-label text-ink-secondary">{t('examRulesAbout')}</p>
      <Facts
        items={[
          [t('exam_fractions'), t(`exam_fractions_${rules.fractions}`)],
          [t('exam_marksDecimals'), format.number(rules.marksDecimals)],
          [t('exam_absent'), t(`exam_absent_${rules.absent}`)],
          [t('exam_allowExempt'), yes(rules.allowExempt)],
          [t('exam_componentPassing'), yes(rules.componentPassing)],
          [t('exam_failedCompulsory'), t(`exam_failedCompulsory_${rules.failedCompulsory}`)],
          [t('exam_gpaMethod'), t(`exam_gpaMethod_${rules.gpaMethod}`)],
          [t('exam_gpaRounding'), t(`exam_gpaRounding_${rules.gpaRounding}`)],
          [t('exam_gpaDecimals'), format.number(rules.gpaDecimals)],
          [t('exam_optionalAbovePoint'), format.number(rules.optionalAbovePoint)],
          [t('exam_approvalBy'), roles(rules.approvalBy)],
        ]}
      />
    </section>
  );
}

function Discipline({ policy }: { policy: DisciplinePolicy }) {
  const { t, format, roles } = useWords();
  const localized = useLocalized();
  return (
    <>
      <Facts items={[[t('countWithinDays'), t('days', { count: policy.countWithinDays })]]} />
      <ol className="mt-4 grid">
        {policy.steps.map((step, index) => (
          <li
            key={step.afterIncidents}
            className="relative grid grid-cols-[2.25rem_1fr] gap-3 pb-6 before:absolute before:top-9 before:bottom-0 before:left-4.5 before:w-px before:bg-line last:pb-0 last:before:hidden"
          >
            <span className="grid size-9 place-items-center rounded-full bg-primary-soft font-semibold text-primary">
              {format.number(index + 1)}
            </span>
            <div>
              <h3 className="font-semibold">{localized(step.name)}</h3>
              <p className="text-label text-ink-secondary">
                {t('afterCount', { count: step.afterIncidents })}. {t('handledBy')}:{' '}
                {roles([step.handledBy])}
              </p>
              {step.informGuardian ? (
                <p className="text-label text-ink-muted">{t('informGuardian')}</p>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
      <section aria-labelledby="case-levels" className="mt-6 border-t border-line pt-5">
        <h3 id="case-levels" className="text-lead font-semibold">
          {t('levels')}
        </h3>
        {policy.warnings ? (
          <WarningLevels rules={policy.warnings} />
        ) : (
          <p className="mt-1 text-label text-ink-secondary">{t('noLevels')}</p>
        )}
      </section>
    </>
  );
}

function WarningLevels({ rules }: { rules: WarningPolicy }) {
  const { t, format, roles, yes } = useWords();
  const localized = useLocalized();
  const days = (count: number) => t('days', { count });
  const level = (number: number) => t('level', { number: format.number(number) });
  return (
    <>
      <p className="mt-1 mb-4 text-label text-ink-secondary">{t('levelsAbout')}</p>
      <ol className="mb-5 grid gap-3 sm:grid-cols-2">
        {rules.levels.map((item, index) => (
          <li key={index} className="rounded-card border border-line p-4">
            <p className="text-caption text-ink-muted">{level(index + 1)}</p>
            <h4 className="font-semibold">{localized(item.name)}</h4>
            <p className="text-label text-ink-secondary">
              {t('handledBy')}: {roles(item.handledBy)}
            </p>
            <p className="text-label text-ink-secondary">
              {t('reviewWithinDays')}: {days(item.reviewWithinDays)}
            </p>
          </li>
        ))}
      </ol>
      <Facts
        items={[
          [t('requireVerification'), yes(rules.requireVerification)],
          [t('mostDeferrals'), t('times', { count: rules.mostDeferrals })],
          [
            t('mayMoveUp'),
            (['escalateWhenIncomplete', 'escalateWhenOverdue', 'escalateWhenNotImproved'] as const)
              .filter((key) => rules[key])
              .map((key) => t(key))
              .join('. ') || t('no'),
          ],
          [t('allowSkipping'), yes(rules.allowSkipping)],
          [t('informGuardianFromLevel'), level(rules.informGuardianFromLevel)],
          [t('guardianAnswerWithinDays'), days(rules.guardianAnswerWithinDays)],
          [t('warningEndsAfterDays'), days(rules.warningEndsAfterDays)],
          [t('clearanceFromLevel'), level(rules.clearanceFromLevel)],
          [t('clearanceBy'), roles(rules.clearanceBy)],
          [t('allowRestriction'), yes(rules.allowRestriction)],
          [t('overrideBy'), roles(rules.overrideBy)],
        ]}
      />
    </>
  );
}

function Approvals({ policy }: { policy: ApprovalPolicy }) {
  const { t, roles } = useWords();
  const words = useTranslations('Admin.policies');
  return (
    <DataTable
      caption={t('kind_approvals')}
      rows={policy.rules}
      getKey={(rule) => rule.kind}
      columns={[
        {
          key: 'kind',
          header: t('kind_approvals'),
          role: 'lead',
          cell: (rule) => <span className="font-semibold">{words(`request_${rule.kind}`)}</span>,
        },
        { key: 'by', header: t('approvers'), cell: (rule) => roles(rule.approvers) },
        {
          key: 'second',
          header: t('secondApprover'),
          cell: (rule) =>
            rule.secondApprover ? (
              roles([rule.secondApprover])
            ) : (
              <span className="text-ink-muted">{t('noSecond')}</span>
            ),
        },
        {
          key: 'days',
          header: t('answerWithinDays'),
          cell: (rule) => t('days', { count: rule.answerWithinDays }),
        },
      ]}
    />
  );
}

function Corrections({ policy }: { policy: CorrectionPolicy }) {
  const { t, yes, roles } = useWords();
  return (
    <Facts
      items={[
        [t('requestedBy'), roles(policy.requestedBy)],
        [t('approvedBy'), roles(policy.approvedBy)],
        [t('windowDays'), t('days', { count: policy.windowDays })],
        [t('reasonRequired'), yes(policy.reasonRequired)],
        [t('allowInClosedYear'), yes(policy.allowInClosedYear)],
      ]}
    />
  );
}
