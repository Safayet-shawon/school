'use client';

import { EllipsisVertical, History, PencilLine } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toProblem } from '@/api/problem';
import type { AdmissionCycle, CycleStatus } from '@/api/types';
import { Button, IconButton } from '@/design-system/components/button';
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from '@/design-system/components/menu';
import { toast } from '@/design-system/components/toast';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useCan } from '@/platform/workspace-context';
import { useErrorText } from '../kit/use-error-text';
import { useCycleStatus } from './queries';

const ReasonDialog = whenOpened(() =>
  import('../kit/reason-dialog').then((module) => module.ReasonDialog),
);

/** What may happen next. The first one is the usual step and gets the button. */
const steps: Record<CycleStatus, readonly CycleStatus[]> = {
  draft: ['published'],
  published: ['paused', 'closed'],
  paused: ['published', 'closed'],
  closed: ['published'],
};

const stepName = (from: CycleStatus, to: CycleStatus) =>
  to === 'published' ? (from === 'draft' ? 'published' : 'resumed') : (to as 'paused' | 'closed');

export function CycleActions({ cycle, editing }: { cycle: AdmissionCycle; editing?: boolean }) {
  const t = useTranslations('Admission.settings');
  const words = useTranslations('Admin.common');
  const states = useTranslations('Admin.status');
  const problems = useTranslations('Problems');
  const errors = useErrorText();
  const can = useCan();
  const name = useLocalized()(cycle.name);
  const status = useCycleStatus();
  const [asked, setAsked] = useState({ open: false, key: 0, to: 'published' as CycleStatus });
  const [problem, setProblem] = useState<string | null>(null);
  const [first, ...others] = steps[cycle.status];
  const step = stepName(cycle.status, asked.to);
  const ask = (to: CycleStatus) => {
    setProblem(null);
    setAsked(({ key }) => ({ open: true, key: key + 1, to }));
  };

  return (
    <div className="flex items-center justify-end gap-1.5 max-md:justify-between">
      <Button
        variant={cycle.status === 'draft' ? 'primary' : 'secondary'}
        size="sm"
        aria-label={`${t(`to_${stepName(cycle.status, first!)}`)}: ${name}`}
        onClick={() => ask(first!)}
        className="max-md:flex-1"
      >
        {t(`to_${stepName(cycle.status, first!)}`)}
      </Button>
      <Menu>
        <MenuTrigger asChild>
          <IconButton label={words('moreFor', { name })}>
            <EllipsisVertical aria-hidden />
          </IconButton>
        </MenuTrigger>
        <MenuContent align="end">
          {editing ? null : (
            <MenuItem asChild>
              <Link href={`/admin/admission/settings/${cycle.id}`}>
                <PencilLine className="size-4.5 shrink-0 text-ink-muted" aria-hidden />
                {words('edit')}
              </Link>
            </MenuItem>
          )}
          {others.map((to) => (
            <MenuItem key={to} onSelect={() => ask(to)}>
              {t(`to_${stepName(cycle.status, to)}`)}
            </MenuItem>
          ))}
          {can('audit.view') ? (
            <>
              {editing && others.length === 0 ? null : <MenuSeparator />}
              <MenuItem asChild>
                <Link href={`/admin/activity?record=${encodeURIComponent(cycle.id)}`}>
                  <History className="size-4.5 shrink-0 text-ink-muted" aria-hidden />
                  {words('history')}
                </Link>
              </MenuItem>
            </>
          ) : null}
        </MenuContent>
      </Menu>
      <ReasonDialog
        key={asked.key}
        open={asked.open}
        onOpenChange={(open: boolean) => setAsked((current) => ({ ...current, open }))}
        title={t(`ask_${step}`, { name })}
        description={t(`body_${step}`)}
        confirmLabel={t(`to_${step}`)}
        reason={step === 'published' ? 'none' : 'required'}
        loading={status.isPending}
        problem={problem}
        onConfirm={(reason: string) =>
          status.mutate(
            {
              id: cycle.id,
              status: asked.to,
              version: cycle.version,
              ...(reason ? { reason } : {}),
            },
            {
              onSuccess: () => {
                toast.success(t('changed', { name, status: states(asked.to) }));
                setAsked((current) => ({ ...current, open: false }));
              },
              onError: (error) => {
                const found = toProblem(error);
                setProblem(errors(Object.values(found.fields)[0]) ?? problems(found.code));
              },
            },
          )
        }
      />
    </div>
  );
}
