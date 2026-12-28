'use client';

import { Globe, UserPlus, UserRoundPen, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import { examinationService } from '@/api/services/examinations';
import type { DutyBoard, ExamScheduleItem, InvigilationDuty, NamedRef } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { RadioCards } from '@/design-system/components/choice';
import { Disclosure } from '@/design-system/components/collapsible';
import { FieldError } from '@/design-system/components/field';
import { SkeletonRows } from '@/design-system/components/states';
import { Segmented } from '@/design-system/components/tabs';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { limits } from '@/shared/academic-planning/limits';
import { useChange } from '@/shared/academic-planning/queries';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { ExamHistory } from '@/shared/examinations/history';
import { useDuties, useDutyStaff, useExamKeys } from '@/shared/examinations/queries';
import { SessionLine } from '@/shared/examinations/schedule-items';
import { StepButton } from '@/shared/examinations/step-button';
import { TextAreaField } from '@/shared/forms/fields';
import { choice, optionalText, text } from '@/shared/forms/schemas';
import { useErrorText } from '@/shared/forms/use-error-text';
import { FormDrawer } from '@/shared/records/form-drawer';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { ExamChoice } from './exam-choice';

export function InvigilatorsPage() {
  const t = useTranslations('Examinations.duties');
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      <ExamChoice>{(exam) => <Board key={exam.id} examId={exam.id} />}</ExamChoice>
    </>
  );
}

interface Work {
  session: ExamScheduleItem;
  room: NamedRef;
  /** The duty somebody else takes over. Without it a place is filled for the first time. */
  duty: InvigilationDuty | null;
}

function Board({ examId }: { examId: string }) {
  const common = useTranslations('Common');
  const query = useDuties(examId);
  return (
    <QueryView
      query={query}
      loading={
        <Card>
          <SkeletonRows rows={6} label={common('loading')} />
        </Card>
      }
    >
      {(board) => <Duties board={board} />}
    </QueryView>
  );
}

function Duties({ board }: { board: DutyBoard }) {
  const t = useTranslations('Examinations.duties');
  const keys = useExamKeys();
  const localized = useLocalized();
  const format = useFormat();
  const [only, setOnly] = useState<'all' | 'open'>('all');
  const [work, setWork] = useState<{ key: number; open: boolean; work: Work | null }>({
    key: 0,
    open: false,
    work: null,
  });
  const examId = board.exam.id;
  const problems = new Map(board.problems.map((row) => [row.dutyId, row.code]));
  const drafts = board.needs
    .flatMap(({ duties }) => duties)
    .filter(({ status }) => status === 'draft');
  const missing = (row: DutyBoard['needs'][number]) => Math.max(0, row.needed - row.duties.length);
  const open = board.needs.reduce((sum, row) => sum + missing(row), 0);
  const shown = only === 'open' ? board.needs.filter((row) => missing(row) > 0) : board.needs;
  const sessions = [...new Map(shown.map(({ session }) => [session.sessionId, session])).values()];
  const start = (next: Work) => setWork(({ key }) => ({ key: key + 1, open: true, work: next }));
  return (
    <>
      <Card className="mb-4 flex flex-wrap items-center justify-between gap-4 p-4 md:px-6">
        <div>
          <p className="font-semibold">
            {open > 0 ? t('openPlaces', { count: open }) : t('allFilled')}
          </p>
          <p className="text-label text-ink-secondary">
            {drafts.length > 0 ? t('drafts', { count: drafts.length }) : t('noDrafts')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
          <Segmented<'all' | 'open'>
            label={t('show')}
            value={only}
            onValueChange={setOnly}
            options={[
              { value: 'all', label: t('showAll') },
              { value: 'open', label: t('showOpen') },
            ]}
          />
          {board.may.publish && drafts.length > 0 ? (
            <StepButton
              label={t('publish')}
              icon={Globe}
              disabled={drafts.some(({ id }) => problems.has(id))}
              title={t('publishTitle')}
              description={t('publishBody', { count: drafts.length })}
              facts={drafts.map(({ id, version }) => [id, version])}
              done={t('published')}
              record={keys.duties(examId)}
              send={(_, submissionKey) =>
                examinationService.publishDuties(examId, {
                  submissionKey,
                  duties: drafts.map(({ id, version }) => ({ id, version })),
                })
              }
            />
          ) : null}
        </div>
      </Card>
      {sessions.length === 0 ? (
        <Card className="p-6 text-ink-secondary">
          {t(only === 'open' ? 'nothingOpen' : 'none')}
        </Card>
      ) : null}
      <div className="grid gap-4">
        {sessions.map((session) => (
          <Card key={session.sessionId}>
            <div className="border-b border-line px-4 py-4 md:px-6">
              <SessionLine item={session} withExam={false} />
            </div>
            <ul className="divide-y divide-line">
              {shown
                .filter((row) => row.session.sessionId === session.sessionId)
                .map((row) => (
                  <li
                    key={row.room.id}
                    className="grid gap-3 px-4 py-3 md:px-6 lg:grid-cols-[12rem_minmax(0,1fr)_auto]"
                  >
                    <div>
                      <h3 className="font-semibold">{localized(row.room.name)}</h3>
                      <p className="text-label text-ink-secondary">
                        {t('filled', {
                          done: format.number(row.duties.length),
                          needed: format.number(row.needed),
                        })}
                      </p>
                    </div>
                    <ul className="grid gap-2">
                      {row.duties.length === 0 ? (
                        <li className="text-ink-secondary">{t('nobody')}</li>
                      ) : null}
                      {row.duties.map((duty) => {
                        const problem = problems.get(duty.id);
                        const name = localized(duty.staff.name);
                        return (
                          <li key={duty.id} className="flex flex-wrap items-center gap-2">
                            <span className="font-medium">{name}</span>
                            <Badge tone={duty.status === 'published' ? 'success' : 'neutral'}>
                              {t(`status.${duty.status}`)}
                            </Badge>
                            {problem ? (
                              <span className="text-label text-danger">
                                {t(`problem.${problem}`)}
                              </span>
                            ) : null}
                            {board.may.assign ? (
                              <span className="flex gap-1">
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => start({ session, room: row.room, duty })}
                                >
                                  <UserRoundPen aria-hidden />
                                  {t('replace')}
                                  <span className="sr-only">: {name}</span>
                                </Button>
                                <StepButton
                                  label={t('cancel')}
                                  about={name}
                                  icon={X}
                                  size="sm"
                                  variant="ghost"
                                  tone="danger"
                                  title={t('cancelTitle', { name })}
                                  description={t('cancelBody')}
                                  reason="required"
                                  facts={['cancel', duty.id, duty.version]}
                                  record={keys.duties(examId)}
                                  send={(reason, submissionKey) =>
                                    examinationService.cancelDuty(examId, duty.id, {
                                      version: duty.version,
                                      submissionKey,
                                      reason,
                                    })
                                  }
                                />
                              </span>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                    {board.may.assign && missing(row) > 0 ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        className="lg:self-start"
                        onClick={() => start({ session, room: row.room, duty: null })}
                      >
                        <UserPlus aria-hidden />
                        {t('assign')}
                        <span className="sr-only">
                          : {localized(session.subject.name)}, {localized(row.room.name)}
                        </span>
                      </Button>
                    ) : null}
                  </li>
                ))}
            </ul>
          </Card>
        ))}
        {board.past.length > 0 ? (
          <Card className="px-4 py-2 md:px-6">
            <Disclosure title={t('past')}>
              <ul className="grid gap-4 pt-2 pb-4">
                {board.past.map((duty) => (
                  <li key={duty.id}>
                    <p className="font-semibold">
                      {localized(duty.staff.name)}, {localized(duty.room.name)}{' '}
                      <Badge>{t(`status.${duty.status}`)}</Badge>
                    </p>
                    <SessionLine item={duty.session} withExam={false} />
                    <ExamHistory items={duty.history} />
                  </li>
                ))}
              </ul>
            </Disclosure>
          </Card>
        ) : null}
      </div>
      {work.work ? (
        <StaffForm
          key={work.key}
          open={work.open}
          onOpenChange={(value) => setWork((now) => ({ ...now, open: value }))}
          examId={examId}
          work={work.work}
        />
      ) : null}
    </>
  );
}

interface Values {
  staffId: string;
  reason: string;
}
const first = z.object({ staffId: choice(), reason: optionalText(limits.reason) });
const again = z.object({ staffId: choice(), reason: text(limits.reason) });

function StaffForm({
  open,
  onOpenChange,
  examId,
  work: { session, room, duty },
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  examId: string;
  work: Work;
}) {
  const t = useTranslations('Examinations.duties');
  const keys = useExamKeys();
  const localized = useLocalized();
  const keyFor = useSubmissionKey();
  const save = useChange(({ staffId, reason }: Values) => {
    const submissionKey = keyFor([session.sessionId, room.id, duty?.version, staffId, reason]);
    return duty
      ? examinationService.replaceDuty(examId, duty.id, {
          version: duty.version,
          submissionKey,
          staffId,
          reason,
        })
      : examinationService.assignDuty(examId, {
          submissionKey,
          sessionId: session.sessionId,
          roomId: room.id,
          staffId,
        });
  }, keys.duties(examId));
  return (
    <FormDrawer<Values>
      open={open}
      onOpenChange={onOpenChange}
      title={duty ? t('replaceTitle', { name: localized(duty.staff.name) }) : t('assign')}
      description={`${localized(session.subject.name)}, ${localized(room.name)}`}
      schema={duty ? again : first}
      values={{ staffId: '', reason: '' }}
      submitLabel={t(duty ? 'replace' : 'assign')}
      onSubmit={(values) =>
        save.mutateAsync(values).then(() => toast.success(t(duty ? 'replaced' : 'assigned')))
      }
    >
      <StaffFields examId={examId} sessionId={session.sessionId} />
      {duty ? (
        <TextAreaField name="reason" label={t('reason')} required most={limits.reason} />
      ) : null}
    </FormDrawer>
  );
}

function StaffFields({ examId, sessionId }: { examId: string; sessionId: string }) {
  const t = useTranslations('Examinations.duties');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const words = useErrorText('Examinations.errors');
  const form = useFormContext<Values>();
  const { staffId } = useWatch<Values>();
  const query = useDutyStaff(examId, sessionId, true);
  return (
    <fieldset>
      <legend className="mb-1.5 text-label font-semibold">{t('who')}</legend>
      <p className="mb-2 text-caption text-ink-muted">{t('whoHint')}</p>
      <QueryView query={query} loading={<SkeletonRows rows={5} label={common('loading')} />}>
        {(staff) => (
          <RadioCards
            aria-label={t('who')}
            value={staffId ?? ''}
            onValueChange={(value) =>
              form.setValue('staffId', value, { shouldDirty: true, shouldValidate: true })
            }
            // Whoever can take the duty stands first, the least busy at the top.
            options={[...staff]
              .sort(
                (a, b) =>
                  Number(Boolean(a.problem)) - Number(Boolean(b.problem)) || a.duties - b.duties,
              )
              .map((row) => ({
                value: row.staff.id,
                label: localized(row.staff.name),
                hint: `${localized(row.title)} · ${
                  row.problem ? t(`problem.${row.problem}`) : t('dutyCount', { count: row.duties })
                }`,
                disabled: row.problem !== null,
              }))}
          />
        )}
      </QueryView>
      <div className="mt-1.5 empty:hidden">
        <FieldError message={words(form.formState.errors.staffId?.message)} />
      </div>
    </fieldset>
  );
}
