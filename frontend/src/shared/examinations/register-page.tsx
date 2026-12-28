'use client';

import { ArrowLeft, BadgeCheck, CheckCheck, Undo2, UserRoundPen } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { examinationService } from '@/api/services/examinations';
import type { MarksRegister } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Disclosure } from '@/design-system/components/collapsible';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useChange } from '@/shared/academic-planning/queries';
import { useDates } from '@/shared/forms/use-dates';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { AssignForm } from './assign-form';
import { ExamBadge, SampleRules } from './badges';
import { ExamHistory } from './history';
import { MarkChangeForm } from './mark-change-form';
import { MarksEntryCard } from './marks-entry';
import { MarksSheet, useMarkText } from './marks-sheet';
import { useMarksRegister, useExamKeys } from './queries';
import { StepButton } from './step-button';

/** One subject of one section. What can be done here follows from the state and the person. */
export function RegisterPage({ registerId, back }: { registerId: string; back: string }) {
  const t = useTranslations('Examinations.marks');
  const common = useTranslations('Common');
  const query = useMarksRegister(registerId);
  return (
    <>
      <Link
        href={back}
        className="mb-3 inline-flex min-h-11 items-center gap-1.5 text-label font-semibold text-primary hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t('back')}
      </Link>
      <QueryView
        page
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={8} label={common('loading')} />
          </Card>
        }
      >
        {(register) => <Register register={register} />}
      </QueryView>
    </>
  );
}

function Register({ register }: { register: MarksRegister }) {
  const t = useTranslations('Examinations.marks');
  const keys = useExamKeys();
  const localized = useLocalized();
  const format = useFormat();
  const dates = useDates();
  const { summary, rules } = register;
  const { may, counts } = summary;
  const [changing, setChanging] = useState<{
    key: number;
    open: boolean;
    entry: MarksRegister['entries'][number] | null;
  }>({ key: 0, open: false, entry: null });
  const propose = useChange(
    (change: Parameters<typeof examinationService.proposeMark>[1]) =>
      examinationService.proposeMark(summary.id, change),
    keys.register(summary.id),
  );
  const facts = [summary.id, summary.version];
  const subject = `${localized(summary.subject.name)}, ${localized(summary.section.name)}`;
  return (
    <>
      <PageHeader
        title={subject}
        description={`${localized(summary.exam.name)} · ${
          summary.teacher
            ? t('teacherIs', { name: localized(summary.teacher.name) })
            : t('nobodyAssigned')
        }`}
        action={
          <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
            <ExamBadge kind="registerState" value={summary.state} />
            {may.assign ? <Assign register={register} /> : null}
          </div>
        }
      />
      <div className="mb-4 grid gap-3 empty:hidden">
        <SampleRules policy={rules} />
        {summary.returned !== null ? (
          <Alert tone="warning" title={t('returnedTitle')}>
            {summary.returned}
          </Alert>
        ) : null}
        {summary.blocked ? (
          <Alert tone="info" title={t(`blocked.${summary.blocked}`)}>
            {t('openDays', {
              from: dates.date(summary.opensOn),
              to: dates.date(summary.closesOn),
            })}
          </Alert>
        ) : null}
        {!may.enter && summary.state !== 'not_started' && register.issues.length > 0 ? (
          <Issues register={register} />
        ) : null}
      </div>
      {may.enter ? (
        <MarksEntryCard register={register} />
      ) : (
        <Card>
          <CardHeader
            title={t('sheet')}
            description={t('counts', {
              students: format.number(counts.students),
              complete: format.number(counts.complete),
              absent: format.number(counts.absent),
            })}
          />
          <MarksSheet
            register={register}
            propose={
              may.propose
                ? (entry) => setChanging(({ key }) => ({ key: key + 1, open: true, entry }))
                : undefined
            }
          />
        </Card>
      )}
      {may.verify || may.return || may.approve ? (
        <Card className="mt-4">
          <CardHeader
            title={t('decide')}
            description={t(
              may.verify ? 'decideVerify' : may.approve ? 'decideApprove' : 'decideReturn',
            )}
          />
          <div className="flex flex-wrap gap-2 px-4 pb-5 md:px-6 max-sm:[&>*]:w-full">
            {may.verify ? (
              <StepButton
                label={t('verify')}
                icon={CheckCheck}
                title={t('verifyTitle')}
                description={t('verifyBody')}
                reason="optional"
                facts={['verify', facts]}
                record={keys.register(summary.id)}
                send={(note, submissionKey) =>
                  examinationService.verifyMarks(summary.id, {
                    version: summary.version,
                    submissionKey,
                    note,
                  })
                }
              />
            ) : null}
            {may.approve ? (
              <StepButton
                label={t('approve')}
                icon={BadgeCheck}
                title={t('approveTitle')}
                description={t('approveBody', {
                  given: format.number(summary.approvals),
                  needed: format.number(summary.approvalsNeeded),
                })}
                reason="optional"
                facts={['approve', facts]}
                record={keys.register(summary.id)}
                send={(note, submissionKey) =>
                  examinationService.approveMarks(summary.id, {
                    version: summary.version,
                    submissionKey,
                    note,
                  })
                }
              />
            ) : null}
            {may.return ? (
              <StepButton
                label={t('return')}
                icon={Undo2}
                variant="secondary"
                title={t('returnTitle')}
                description={t('returnBody')}
                reason="required"
                facts={['return', facts]}
                record={keys.register(summary.id)}
                send={(reason, submissionKey) =>
                  examinationService.returnMarks(summary.id, {
                    version: summary.version,
                    submissionKey,
                    reason,
                  })
                }
              />
            ) : null}
          </div>
        </Card>
      ) : null}
      {register.adjustments.length > 0 ? <Adjustments register={register} /> : null}
      <Card className="mt-4 px-4 py-2 md:px-6">
        <Disclosure title={t('history')}>
          <div className="pt-2 pb-4">
            <ExamHistory items={register.history} />
          </div>
        </Disclosure>
      </Card>
      {changing.entry ? (
        <MarkChangeForm
          key={changing.key}
          open={changing.open}
          onOpenChange={(open) => setChanging((now) => ({ ...now, open }))}
          title={`${t('propose')}: ${localized(changing.entry.student.name)}`}
          description={t('proposeBody')}
          components={register.components}
          marks={changing.entry.components}
          allowExempt={rules.allowExempt}
          send={(change) =>
            propose
              .mutateAsync({
                ...change,
                version: summary.version,
                studentId: changing.entry!.student.id,
              })
              .then(() => toast.success(t('proposed')))
          }
        />
      ) : null}
    </>
  );
}

/** What still stops this register, by student. The first ones are named, the rest counted. */
function Issues({ register }: { register: MarksRegister }) {
  const t = useTranslations('Examinations.marks');
  const localized = useLocalized();
  const format = useFormat();
  const shown = register.issues.slice(0, 8);
  return (
    <Alert tone="warning" title={t('issuesTitle', { count: register.issues.length })}>
      <ul className="list-disc pl-5">
        {shown.map((issue, index) => {
          const student = register.entries.find((row) => row.student.id === issue.studentId);
          const part = register.components.find((item) => item.id === issue.componentId);
          return (
            <li key={index}>
              {student
                ? `${format.number(student.student.roll)}. ${localized(student.student.name)}${
                    part ? `, ${localized(part.name)}` : ''
                  }: `
                : ''}
              {t(`issue.${issue.code}`)}
            </li>
          );
        })}
      </ul>
      {register.issues.length > shown.length ? (
        <p>{t('issuesMore', { count: register.issues.length - shown.length })}</p>
      ) : null}
    </Alert>
  );
}

/** Proposed changes next to what was handed in. The original is never replaced. */
function Adjustments({ register }: { register: MarksRegister }) {
  const t = useTranslations('Examinations.marks');
  const keys = useExamKeys();
  const localized = useLocalized();
  const mark = useMarkText();
  return (
    <Card className="mt-4">
      <CardHeader title={t('adjustments')} description={t('adjustmentsBody')} />
      <ul className="divide-y divide-line">
        {register.adjustments.map((item) => {
          const student = register.entries.find((row) => row.student.id === item.studentId);
          const part = register.components.find((row) => row.id === item.componentId);
          const name = student ? localized(student.student.name) : '';
          const decide = (decision: 'approved' | 'rejected') => (
            <StepButton
              label={t(decision === 'approved' ? 'accept' : 'decline')}
              about={name}
              size="sm"
              variant={decision === 'approved' ? 'primary' : 'secondary'}
              title={t(decision === 'approved' ? 'acceptTitle' : 'declineTitle')}
              description={t('acceptBody', { before: mark(item.before), after: mark(item.after) })}
              reason={decision === 'approved' ? 'optional' : 'required'}
              facts={[item.id, item.version, decision]}
              record={keys.register(register.summary.id)}
              send={(note, submissionKey) =>
                examinationService.decideMark(register.summary.id, item.id, {
                  version: item.version,
                  submissionKey,
                  decision,
                  note,
                })
              }
            />
          );
          return (
            <li key={item.id} className="px-4 py-4 md:px-6">
              <p className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{name}</span>
                {part ? localized(part.name) : ''}
                <ExamBadge kind="decision" value={item.status} />
              </p>
              <p>{t('fromTo', { before: mark(item.before), after: mark(item.after) })}</p>
              <p className="text-label text-ink-secondary">
                {t('proposedBy', { name: localized(item.by) })} {item.reason}
              </p>
              {item.decidedBy ? (
                <p className="text-label text-ink-secondary">
                  {t('decidedBy', { name: localized(item.decidedBy) })} {item.note}
                </p>
              ) : null}
              {item.mayDecide ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {decide('approved')}
                  {decide('rejected')}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function Assign({ register }: { register: MarksRegister }) {
  const t = useTranslations('Examinations.marks');
  const [round, setRound] = useState(0);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="secondary"
        onClick={() => {
          setRound((now) => now + 1);
          setOpen(true);
        }}
      >
        <UserRoundPen aria-hidden />
        {t(register.summary.teacher ? 'changeTeacher' : 'assignTeacher')}
      </Button>
      <AssignForm key={round} register={register} open={open} onOpenChange={setOpen} />
    </>
  );
}
