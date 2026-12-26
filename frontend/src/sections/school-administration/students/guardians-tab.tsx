'use client';

import { Plus, UsersRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { GuardianLink, StudentProfile } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { StateMessage } from '@/design-system/components/states';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useLocalized } from '@/i18n/localized';
import { useDigits, useFormat } from '@/i18n/use-format';
import { useRecordWords } from '@/shared/student-records/use-record-words';
import { StatusBadge } from '../kit/status-badge';
import { useGuardianSteps } from './use-guardian-steps';

const AddGuardian = whenOpened(() =>
  import('./guardian-forms').then((module) => module.AddGuardian),
);

const inForce = ({ status }: GuardianLink) => status === 'pending' || status === 'verified';

export function GuardiansTab({
  student,
  guardians,
}: {
  student: StudentProfile;
  guardians: readonly GuardianLink[];
}) {
  const t = useTranslations('Students.guardians');
  const [adding, setAdding] = useState({ open: false, key: 0 });
  const current = guardians.filter(inForce);
  const past = guardians.filter((link) => !inForce(link));
  const steps = useGuardianSteps();
  const mayDecide = student.allowed.includes('verify_guardian');
  return (
    <div className="grid max-w-4xl gap-4">
      <Card>
        <CardHeader
          title={t('current')}
          description={t('description')}
          action={
            student.allowed.includes('link_guardian') ? (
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
        {current.length === 0 ? (
          <StateMessage icon={UsersRound} title={t('empty')} />
        ) : (
          <ul className="divide-y divide-line px-4 pb-3 md:px-6">
            {current.map((link) => (
              <LinkRow key={link.id} link={link}>
                {mayDecide ? steps.buttons(link) : null}
              </LinkRow>
            ))}
          </ul>
        )}
      </Card>
      {past.length > 0 ? (
        <Card>
          <CardHeader title={t('past')} />
          <ul className="divide-y divide-line px-4 pb-3 md:px-6">
            {past.map((link) => (
              <LinkRow key={link.id} link={link} />
            ))}
          </ul>
        </Card>
      ) : null}
      {steps.element}
      <AddGuardian
        key={`add-${adding.key}`}
        open={adding.open}
        onOpenChange={(open: boolean) => setAdding((state) => ({ ...state, open }))}
        studentId={student.id}
      />
    </div>
  );
}

/** One link with everything that was decided about it, by whom and on what ground. */
function LinkRow({ link, children }: { link: GuardianLink; children?: React.ReactNode }) {
  const t = useTranslations('Students.guardians');
  const records = useTranslations('Records');
  const states = useTranslations('Admin.status');
  const words = useRecordWords();
  const localized = useLocalized();
  const format = useFormat();
  const digits = useDigits();
  const day = (value: string) => format.dateTime(new Date(value), 'date');
  const facts = [
    link.institutionalId && t('accountId', { id: link.institutionalId }),
    link.method && t(`method_${link.method}`),
    link.decidedBy &&
      link.decidedAt &&
      t('decidedOn', {
        status: states(link.status === 'rejected' ? 'rejected' : 'verified'),
        date: day(link.decidedAt),
        name: localized(link.decidedBy),
      }),
    link.note,
    link.endedBy &&
      link.endedAt &&
      t('endedOn', { date: day(link.endedAt), name: localized(link.endedBy) }),
    link.basis && t(`basis_${link.basis}`),
    link.endReason,
  ].filter(Boolean);
  return (
    <li className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 py-3.5">
      <div className="min-w-0 flex-1 basis-60">
        <p className="flex flex-wrap items-center gap-2 font-semibold">
          {localized(link.name)}
          <StatusBadge status={link.status} />
          {link.primary ? <Badge tone="info">{records('firstContact')}</Badge> : null}
        </p>
        <p className="text-ink-secondary">
          {[words.relationship(link.relationship), digits(link.phone), link.email]
            .filter(Boolean)
            .join(', ')}
        </p>
        <ul className="mt-1 text-label text-ink-muted empty:hidden">
          {facts.map((fact, index) => (
            <li key={index}>{fact}</li>
          ))}
        </ul>
      </div>
      <div className="flex flex-wrap gap-2 empty:hidden max-sm:w-full max-sm:*:flex-1">
        {children}
      </div>
    </li>
  );
}
