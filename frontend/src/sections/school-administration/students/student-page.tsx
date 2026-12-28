'use client';

import {
  ArrowLeft,
  DoorOpen,
  EllipsisVertical,
  Flag,
  GraduationCap,
  PencilLine,
  Printer,
  Undo2,
  UserRound,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { StudentProfile, StudentStatus } from '@/api/types';
import { Avatar } from '@/design-system/components/avatar';
import { Button, IconButton } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from '@/design-system/components/menu';
import { SkeletonRows } from '@/design-system/components/states';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useCanAnywhere } from '@/platform/workspace-context';
import { StudentDisciplineSummary } from '@/shared/discipline/student-summary';
import { QueryView } from '@/shared/shell/query-view';
import { PageTabs } from '../kit/page-tabs';
import { StatusBadge } from '../kit/status-badge';
import { AchievementsTab } from './achievements-tab';
import { DocumentsTab } from './documents-tab';
import { EnrollmentTab } from './enrollment-tab';
import { GuardiansTab } from './guardians-tab';
import { HistoryTab } from './history-tab';
import { OverviewTab, PersonalTab } from './overview-tab';
import { useStudent } from './queries';
import { usePlaceText } from '@/shared/student-records/use-place-text';

const CorrectStudent = whenOpened(() =>
  import('./student-forms').then((module) => module.CorrectStudent),
);
const StatusDialog = whenOpened(() =>
  import('./status-dialog').then((module) => module.StatusDialog),
);

export function StudentPage({ studentId }: { studentId: string }) {
  const t = useTranslations('Students');
  const common = useTranslations('Common');
  const query = useStudent(studentId);
  return (
    <>
      <Link
        href="/admin/students"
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
        {(student) => <Profile student={student} />}
      </QueryView>
    </>
  );
}

function Profile({ student }: { student: StudentProfile }) {
  const t = useTranslations('Students.profile');
  const seesCases = useCanAnywhere()('discipline.view');
  return (
    <>
      <Header student={student} />
      <PageTabs
        label={t('tabs')}
        tabs={[
          { value: 'overview', label: t('overview'), content: <OverviewTab student={student} /> },
          { value: 'personal', label: t('personal'), content: <PersonalTab student={student} /> },
          // What someone may not see is left out, instead of a tab that only refuses.
          ...(student.guardians
            ? [
                {
                  value: 'guardians',
                  label: t('guardians'),
                  content: <GuardiansTab student={student} guardians={student.guardians} />,
                },
              ]
            : []),
          {
            value: 'enrollment',
            label: t('enrollment'),
            content: <EnrollmentTab student={student} />,
          },
          ...(student.documents
            ? [
                {
                  value: 'documents',
                  label: t('documents'),
                  content: <DocumentsTab student={student} files={student.documents} />,
                },
              ]
            : []),
          {
            value: 'achievements',
            label: t('achievements'),
            content: <AchievementsTab student={student} />,
          },
          ...(seesCases
            ? [
                {
                  value: 'discipline',
                  label: t('discipline'),
                  content: <StudentDisciplineSummary studentId={student.id} />,
                },
              ]
            : []),
          { value: 'history', label: t('history'), content: <HistoryTab studentId={student.id} /> },
        ]}
      />
    </>
  );
}

/** The steps a status may take next, and what each is called in a school. */
const moves: Record<StudentStatus, readonly (readonly [StudentStatus, MoveWord])[]> = {
  active: [
    ['completed', 'toCompleted'],
    ['inactive', 'toInactive'],
  ],
  inactive: [['active', 'backToActive']],
  completed: [
    ['alumni', 'toAlumni'],
    ['active', 'backToActive'],
  ],
  alumni: [['completed', 'backToCompleted']],
};
type MoveWord = 'toCompleted' | 'toInactive' | 'toAlumni' | 'backToActive' | 'backToCompleted';
const moveIcons = {
  toCompleted: Flag,
  toInactive: DoorOpen,
  toAlumni: GraduationCap,
  backToActive: Undo2,
  backToCompleted: Undo2,
} as const;

function Header({ student }: { student: StudentProfile }) {
  const t = useTranslations('Students.profile');
  const words = useTranslations('Admin.common');
  const localized = useLocalized();
  const place = usePlaceText();
  const [form, setForm] = useState({ open: false, key: 0 });
  const [step, setStep] = useState<{ open: boolean; key: number; to: StudentStatus }>({
    open: false,
    key: 0,
    to: 'active',
  });
  const name = localized(student.name);
  const may = (action: StudentProfile['allowed'][number]) => student.allowed.includes(action);
  return (
    <header className="mb-5 flex flex-wrap items-center gap-4">
      <Avatar name={name} size="lg" />
      <div className="min-w-0 flex-1 basis-60">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="text-title font-semibold">{name}</h1>
          <StatusBadge status={student.status} />
        </div>
        <p className="text-ink-secondary">
          {[
            student.institutionalId,
            student.enrollment ? place.class(student.enrollment.placement) : t('notEnrolled'),
          ].join(', ')}
        </p>
      </div>
      <div className="flex items-center gap-1.5">
        {may('correct') ? (
          <Button
            variant="secondary"
            onClick={() => setForm(({ key }) => ({ open: true, key: key + 1 }))}
          >
            <PencilLine aria-hidden />
            {t('correct')}
          </Button>
        ) : null}
        {student.enrollment || student.memberId || may('change_status') ? (
          <Menu>
            <MenuTrigger asChild>
              <IconButton label={words('moreFor', { name })}>
                <EllipsisVertical aria-hidden />
              </IconButton>
            </MenuTrigger>
            <MenuContent align="end">
              {student.enrollment ? (
                <MenuItem asChild>
                  <Link href={`/admin/students/${student.id}/registration`}>
                    <Printer className="size-4.5 shrink-0 text-ink-muted" aria-hidden />
                    {t('registration')}
                  </Link>
                </MenuItem>
              ) : null}
              {student.memberId ? (
                <MenuItem asChild>
                  <Link href={`/admin/people/${student.memberId}`}>
                    <UserRound className="size-4.5 shrink-0 text-ink-muted" aria-hidden />
                    {t('account')}
                  </Link>
                </MenuItem>
              ) : null}
              {may('change_status') ? (
                <>
                  {student.enrollment || student.memberId ? <MenuSeparator /> : null}
                  {moves[student.status].map(([to, word]) => (
                    <MenuItem
                      key={to}
                      icon={moveIcons[word]}
                      tone={to === 'inactive' ? 'danger' : undefined}
                      onSelect={() => setStep(({ key }) => ({ open: true, key: key + 1, to }))}
                    >
                      {t(word)}
                    </MenuItem>
                  ))}
                </>
              ) : null}
            </MenuContent>
          </Menu>
        ) : null}
      </div>
      <CorrectStudent
        key={form.key}
        open={form.open}
        onOpenChange={(open: boolean) => setForm((current) => ({ ...current, open }))}
        student={student}
      />
      <StatusDialog
        key={`status-${step.key}`}
        open={step.open}
        onOpenChange={(open: boolean) => setStep((current) => ({ ...current, open }))}
        student={student}
        to={step.to}
      />
    </header>
  );
}
