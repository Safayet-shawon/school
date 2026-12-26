'use client';

import { Award, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toProblem } from '@/api/problem';
import { studentsService } from '@/api/services/students';
import type { Achievement, StudentProfile } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { StateMessage } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useLocalized } from '@/i18n/localized';
import { useRefreshAdmin } from '../kit/queries';
import { useDates } from '../kit/use-dates';
import { useStudentChange } from './queries';

const AddAchievement = whenOpened(() =>
  import('./student-forms').then((module) => module.AddAchievement),
);
const ReasonDialog = whenOpened(() =>
  import('../kit/reason-dialog').then((module) => module.ReasonDialog),
);

export function AchievementsTab({ student }: { student: StudentProfile }) {
  const t = useTranslations('Students.achievements');
  const profile = useTranslations('Students.profile');
  const problems = useTranslations('Problems');
  const localized = useLocalized();
  const dates = useDates();
  const change = useStudentChange(student);
  const refresh = useRefreshAdmin();
  const [adding, setAdding] = useState({ open: false, key: 0 });
  const [asked, setAsked] = useState<{ open: boolean; key: number; row: Achievement | null }>({
    open: false,
    key: 0,
    row: null,
  });
  const mayChange = student.allowed.includes('add_achievement');
  const problem = change.error ? toProblem(change.error) : null;
  return (
    <Card className="max-w-4xl">
      <CardHeader
        title={profile('achievements')}
        description={t('body')}
        action={
          mayChange ? (
            <Button
              variant="secondary"
              onClick={() => setAdding(({ key }) => ({ open: true, key: key + 1 }))}
            >
              <Plus aria-hidden />
              {t('add')}
            </Button>
          ) : null
        }
      />
      {student.achievements.length === 0 ? <StateMessage icon={Award} title={t('none')} /> : null}
      <ul className="divide-y divide-line px-4 pb-3 empty:hidden md:px-6">
        {student.achievements.map((row) => (
          <li
            key={row.id}
            className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 py-3"
          >
            <div className="min-w-0 flex-1 basis-56">
              <p className="flex flex-wrap items-center gap-2 font-semibold">
                {localized(row.title)}
                {row.withdrawnReason ? <Badge>{t('withdrawn')}</Badge> : null}
              </p>
              <p className="text-label text-ink-muted">
                {t(`kind_${row.kind}`)}, {dates.date(row.awardedOn)}
              </p>
              {row.note ? <p className="text-label">{row.note}</p> : null}
              {row.withdrawnReason ? (
                <p className="text-label text-ink-secondary">{row.withdrawnReason}</p>
              ) : null}
            </div>
            {mayChange && !row.withdrawnReason ? (
              <Button
                variant="ghost"
                size="sm"
                aria-label={`${t('withdraw')}: ${localized(row.title)}`}
                onClick={() => {
                  change.reset();
                  setAsked(({ key }) => ({ open: true, key: key + 1, row }));
                }}
              >
                {t('withdraw')}
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      <AddAchievement
        key={adding.key}
        open={adding.open}
        onOpenChange={(open: boolean) => setAdding((current) => ({ ...current, open }))}
        student={student}
      />
      <ReasonDialog
        key={`withdraw-${asked.key}`}
        open={asked.open}
        onOpenChange={(open: boolean) => {
          if (!open && problem) void refresh();
          setAsked((current) => ({ ...current, open }));
        }}
        title={t('ask_withdraw', { title: asked.row ? localized(asked.row.title) : '' })}
        description={t('body_withdraw')}
        confirmLabel={t('withdraw')}
        tone="danger"
        reason="required"
        loading={change.isPending}
        problem={problem ? problems(problem.code) : null}
        onConfirm={(reason: string) => {
          const { row } = asked;
          if (!row) return;
          change.mutate(
            (id) =>
              studentsService.withdrawAchievement(id, row.id, { version: row.version, reason }),
            {
              onSuccess: () => {
                toast.success(t('done'));
                setAsked((current) => ({ ...current, open: false }));
              },
            },
          );
        }}
      />
    </Card>
  );
}
