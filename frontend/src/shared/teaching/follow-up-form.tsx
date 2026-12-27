'use client';

import { CheckCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toProblem } from '@/api/problem';
import { teachingService } from '@/api/services/teaching';
import type { HomeworkFollowUp, HomeworkMark } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Checkbox } from '@/design-system/components/choice';
import { Field } from '@/design-system/components/field';
import { Input } from '@/design-system/components/input';
import { ConfirmDialog, Drawer } from '@/design-system/components/overlay';
import { SkeletonRows } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { cn } from '@/design-system/lib/cn';
import { useLocalized } from '@/i18n/localized';
import { limits } from '@/shared/academic-planning/limits';
import { useChange } from '@/shared/academic-planning/queries';
import { Roll } from '@/shared/attendance/roll';
import { useErrorText } from '@/shared/forms/use-error-text';
import { ProblemAlert } from '@/shared/records/form-drawer';
import { useMoment } from '@/shared/records/use-moment';
import { QueryView } from '@/shared/shell/query-view';
import { useFollowUp } from './queries';

interface FollowUpFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  homeworkId: string;
  /** The homework and its section. */
  title: string;
}

const marks = ['done', 'not_done', 'excused'] as const satisfies HomeworkMark[];

/** Who has done the work. Only the teacher sees it; it is a note and never a grade. */
export function FollowUpForm({ open, onOpenChange, homeworkId, title }: FollowUpFormProps) {
  const t = useTranslations('Planning.followUp');
  const admin = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const [dirty, setDirty] = useState(false);
  const [asking, setAsking] = useState(false);
  const close = () => {
    setAsking(false);
    onOpenChange(false);
  };
  return (
    <>
      <Drawer
        open={open}
        onOpenChange={(next) => (next || !dirty ? onOpenChange(next) : setAsking(true))}
        size="wide"
        title={t('title')}
        description={title}
        closeLabel={common('close')}
      >
        {homeworkId ? (
          <Loaded
            homeworkId={homeworkId}
            onDirty={setDirty}
            onClose={close}
            onCancel={() => (dirty ? setAsking(true) : close())}
          />
        ) : null}
      </Drawer>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={admin('leaveTitle')}
        description={admin('leaveBody')}
        confirmLabel={admin('leave')}
        cancelLabel={admin('stay')}
        tone="danger"
        onConfirm={close}
      />
    </>
  );
}

interface PartProps {
  onDirty: (dirty: boolean) => void;
  onClose: () => void;
  onCancel: () => void;
}

function Loaded({ homeworkId, ...props }: PartProps & { homeworkId: string }) {
  const common = useTranslations('Common');
  const query = useFollowUp(homeworkId);
  return (
    <QueryView query={query} loading={<SkeletonRows rows={6} label={common('loading')} />}>
      {(data) => <Marks key={data.version} data={data} {...props} />}
    </QueryView>
  );
}

function Marks({ data, onDirty, onClose, onCancel }: PartProps & { data: HomeworkFollowUp }) {
  const t = useTranslations('Planning.followUp');
  const admin = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const errors = useErrorText('Teaching.errors');
  const moment = useMoment();
  const [rows, setRows] = useState(data.students);
  const [reviewed, setReviewed] = useState(data.reviewed);
  const save = useChange(() =>
    teachingService.saveFollowUp(data.homeworkId, {
      version: data.version,
      reviewed,
      students: rows.map(({ student, mark, note }) => ({
        studentId: student.id,
        mark,
        note: note.trim(),
      })),
    }),
  );
  const pending = rows.filter((row) => row.mark === 'pending').length;
  const tooLong = rows.some((row) => row.note.trim().length > limits.studentNote);
  const change = (id: string, next: Partial<(typeof rows)[number]>) => {
    onDirty(true);
    setRows((now) => now.map((row) => (row.student.id === id ? { ...row, ...next } : row)));
    if (next.mark === 'pending') setReviewed(false);
  };
  const problem = save.error ? toProblem(save.error) : null;
  return (
    <>
      <div className="grid flex-1 content-start gap-4 px-5 pt-1 pb-6 sm:px-6">
        {problem ? (
          <ProblemAlert
            problem={problem}
            onReload={() => {
              onDirty(false);
              onClose();
            }}
          />
        ) : null}
        <p className="text-label text-ink-secondary">
          {t('body')}
          {data.savedBy && data.savedAt
            ? ` ${t('savedBy', { name: localized(data.savedBy), at: moment(data.savedAt) })}`
            : null}
        </p>
        <Button
          variant="secondary"
          className="justify-self-start max-sm:w-full"
          disabled={pending === 0}
          onClick={() => {
            onDirty(true);
            setRows((now) =>
              now.map((row) => (row.mark === 'pending' ? { ...row, mark: 'done' as const } : row)),
            );
          }}
        >
          <CheckCheck aria-hidden />
          {t('restDone', { count: pending })}
        </Button>
        <ul className="divide-y divide-line border-y border-line">
          {rows.map(({ student, mark, note }) => {
            const name = localized(student.name);
            return (
              <li key={student.id} className="grid gap-2 py-3">
                <p className="font-semibold">
                  <Roll roll={student.roll} className="mr-2" />
                  {name}
                </p>
                <div role="group" aria-label={name} className="grid grid-cols-3 gap-1.5">
                  {marks.map((value) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={mark === value}
                      onClick={() =>
                        change(student.id, { mark: mark === value ? 'pending' : value })
                      }
                      className={cn(
                        'min-h-11 rounded-control border border-line-strong px-2 text-label font-semibold text-ink-secondary transition-colors hover:border-ink-muted hover:text-ink aria-pressed:text-white',
                        value === 'done' && 'aria-pressed:border-success aria-pressed:bg-success',
                        value === 'not_done' && 'aria-pressed:border-danger aria-pressed:bg-danger',
                        value === 'excused' &&
                          'aria-pressed:border-primary aria-pressed:bg-primary',
                      )}
                    >
                      {t(`mark_${value}`)}
                    </button>
                  ))}
                </div>
                {mark === 'not_done' || mark === 'excused' || note ? (
                  <Field
                    label={t('noteFor', { name })}
                    optionalText={common('optional')}
                    error={
                      note.trim().length > limits.studentNote
                        ? errors('too_long', limits.studentNote)
                        : undefined
                    }
                  >
                    <Input
                      value={note}
                      onChange={(event) => change(student.id, { note: event.target.value })}
                    />
                  </Field>
                ) : null}
              </li>
            );
          })}
        </ul>
        <Checkbox
          label={t('reviewed')}
          hint={pending > 0 ? t('reviewedNotYet', { count: pending }) : t('reviewedHint')}
          disabled={pending > 0}
          checked={reviewed && pending === 0}
          onCheckedChange={(checked) => {
            onDirty(true);
            setReviewed(checked === true);
          }}
        />
      </div>
      <div className="sticky bottom-0 flex flex-col-reverse gap-2 border-t border-line bg-surface px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-6">
        <Button variant="secondary" onClick={onCancel}>
          {common('cancel')}
        </Button>
        <Button
          loading={save.isPending}
          disabled={tooLong || rows.length === 0}
          onClick={() =>
            save.mutate(undefined, {
              onSuccess: () => {
                onDirty(false);
                onClose();
                toast.success(t('saved'));
              },
            })
          }
        >
          {admin('save')}
        </Button>
      </div>
    </>
  );
}
