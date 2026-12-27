'use client';

import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toProblem } from '@/api/problem';
import { attendanceService } from '@/api/services/teaching';
import type { AttendanceRegister } from '@/api/types';
import { Button, IconButton } from '@/design-system/components/button';
import { Field, FieldError } from '@/design-system/components/field';
import { Textarea } from '@/design-system/components/input';
import { ConfirmDialog, Drawer } from '@/design-system/components/overlay';
import { Select } from '@/design-system/components/select';
import { Alert } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { limits } from '@/shared/academic-planning/limits';
import { useChange } from '@/shared/academic-planning/queries';
import { Letters } from '@/shared/forms/letters';
import { useErrorText } from '@/shared/forms/use-error-text';
import { ProblemAlert } from '@/shared/records/form-drawer';
import { useRefreshAdmin } from '@/shared/records/reference';
import { markProblems, marksOf, sameMarks, withStatus, type Marks } from './marks';
import { MarkFields } from './recorder-row';
import { StatusButtons } from './status';
import { useRegisterWords } from './use-register-words';

interface CorrectionFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  register: AttendanceRegister;
}

/** Asks for changes to a submitted register. Nothing changes until somebody else agrees. */
export function CorrectionForm({ open, onOpenChange, register }: CorrectionFormProps) {
  const t = useTranslations('Teaching.corrections');
  const names = useTranslations('Teaching.register');
  const common = useTranslations('Common');
  const admin = useTranslations('Admin.common');
  const errors = useErrorText('Teaching.errors');
  const localized = useLocalized();
  const format = useFormat();
  const words = useRegisterWords();
  const refresh = useRefreshAdmin();
  const saved = marksOf(register);
  const [marks, setMarks] = useState<Marks>({});
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const [asking, setAsking] = useState(false);
  const chosen = register.entries.filter(({ student }) => student.id in marks);
  const send = useChange(() =>
    attendanceService.requestCorrection(register.id, {
      version: register.version,
      reason: reason.trim(),
      entries: chosen.map(({ student }) => ({ studentId: student.id, ...marks[student.id]! })),
    }),
  );
  const problem = send.error ? toProblem(send.error) : null;
  const state = problem?.fields.session;

  const problemsOf = (id: string, index: number) => {
    const mark = marks[id]!;
    const found: Record<string, string> = markProblems(mark, register);
    if (tried && mark.status === 'unmarked') found.status = 'unmarked';
    else if (tried && sameMarks({ [id]: mark }, { [id]: saved[id]! })) found.status = 'same';
    for (const field of ['status', 'minutesLate', 'leftAt', 'note'] as const) {
      const code = problem?.fields[`entries.${index}.${field}`];
      if (code) found[field] ??= code;
    }
    return found;
  };
  const text = reason.trim();
  const missing = tried && !text;
  const tooLong = text.length > limits.reason;
  const dirty = chosen.length > 0 || text !== '';

  const submit = () => {
    setTried(true);
    const wrong = chosen.some(({ student: { id } }) => {
      const mark = marks[id]!;
      return (
        mark.status === 'unmarked' ||
        sameMarks({ [id]: mark }, { [id]: saved[id]! }) ||
        Object.keys(markProblems(mark, register)).length > 0
      );
    });
    if (chosen.length === 0 || wrong || !text || tooLong) return;
    send.mutate(undefined, {
      onSuccess: () => {
        onOpenChange(false);
        toast.success(t('sent'));
      },
    });
  };

  return (
    <>
      <Drawer
        open={open}
        onOpenChange={(next) => (next || !dirty ? onOpenChange(next) : setAsking(true))}
        size="wide"
        title={names('askCorrection')}
        description={`${words.title(register)}. ${words.when(register)}`}
        closeLabel={common('close')}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => (dirty ? setAsking(true) : onOpenChange(false))}
            >
              {common('cancel')}
            </Button>
            <Button loading={send.isPending} onClick={submit}>
              {t('send')}
            </Button>
          </>
        }
      >
        <div className="grid content-start gap-5 px-5 pt-1 pb-8 sm:px-6">
          {problem ? (
            state ? (
              <Alert live tone="danger" title={errors(state)} />
            ) : (
              <ProblemAlert
                problem={problem}
                onReload={() => {
                  onOpenChange(false);
                  void refresh();
                }}
              />
            )
          ) : null}
          <p className="text-label text-ink-secondary">{t('formBody')}</p>
          <div>
            <Field label={t('student')} required>
              <Select
                value=""
                placeholder={t('chooseStudent')}
                options={register.entries
                  .filter(({ student }) => !(student.id in marks))
                  .map(({ student, ...value }) => ({
                    value: student.id,
                    label: `${student.roll === null ? '–' : format.number(student.roll)} · ${localized(student.name)}`,
                    detail: words.value(value),
                  }))}
                onValueChange={(id) => {
                  if (id) setMarks((now) => ({ ...now, [id]: saved[id]! }));
                }}
              />
            </Field>
            {tried && chosen.length === 0 ? (
              <div className="mt-1.5">
                <FieldError message={t('nobodyChosen')} />
              </div>
            ) : null}
          </div>
          {chosen.length > 0 ? (
            <ul className="grid gap-3">
              {chosen.map(({ student }, index) => {
                const name = localized(student.name);
                const mark = marks[student.id]!;
                const found = problemsOf(student.id, index);
                return (
                  <li key={student.id} className="rounded-control border border-line p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold">{name}</p>
                        <p className="text-label text-ink-secondary">
                          {t('nowSaved', { value: words.value(saved[student.id]!) })}
                        </p>
                      </div>
                      <IconButton
                        label={t('removeStudent', { name })}
                        onClick={() =>
                          setMarks((now) =>
                            Object.fromEntries(
                              Object.entries(now).filter(([id]) => id !== student.id),
                            ),
                          )
                        }
                      >
                        <X aria-hidden />
                      </IconButton>
                    </div>
                    <StatusButtons
                      value={mark.status}
                      onChange={(status) =>
                        setMarks((now) => ({ ...now, [student.id]: withStatus(mark, status) }))
                      }
                      label={names('statusOf', { name })}
                      className="mt-2"
                    />
                    <div className="mt-1.5 empty:hidden">
                      <FieldError message={errors(found.status)} />
                    </div>
                    <MarkFields
                      value={mark}
                      onChange={(detail) =>
                        setMarks((now) => ({ ...now, [student.id]: { ...mark, ...detail } }))
                      }
                      errors={found}
                      trackEarlyExit={register.policy.trackEarlyExit}
                      className="mt-3"
                    />
                  </li>
                );
              })}
            </ul>
          ) : null}
          <Field
            label={admin('reason')}
            hint={t('reasonHint')}
            required
            error={
              missing ? errors('required') : tooLong ? errors('too_long', limits.reason) : undefined
            }
            count={<Letters text={reason} most={limits.reason} />}
          >
            <Textarea rows={3} value={reason} onChange={(event) => setReason(event.target.value)} />
          </Field>
        </div>
      </Drawer>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={admin('leaveTitle')}
        description={admin('leaveBody')}
        confirmLabel={admin('leave')}
        cancelLabel={admin('stay')}
        tone="danger"
        onConfirm={() => {
          setAsking(false);
          onOpenChange(false);
        }}
      />
    </>
  );
}
