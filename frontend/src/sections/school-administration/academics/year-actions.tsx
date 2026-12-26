'use client';

import { EllipsisVertical, FileSearch, History, PencilLine, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { AcademicYear, YearStatus } from '@/api/types';
import { Button, IconButton } from '@/design-system/components/button';
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from '@/design-system/components/menu';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useCan } from '@/platform/workspace-context';
import { RecordDialog } from '../kit/lazy-dialogs';

const YearStatusDialog = whenOpened(() =>
  import('./year-status-dialog').then((module) => module.YearStatusDialog),
);

/** What may happen next to a year. The first step is the usual one and gets the button. */
const steps: Record<YearStatus, readonly YearStatus[]> = {
  draft: ['upcoming', 'active', 'archived'],
  upcoming: ['active', 'draft', 'archived'],
  active: ['completed'],
  completed: ['archived', 'active'],
  archived: ['completed'],
};

export const stepName = (from: YearStatus, to: YearStatus) =>
  from === 'completed' && to === 'active' ? 'reopen' : from === 'archived' ? 'restore' : to;

export function YearActions({ year, onEdit }: { year: AcademicYear; onEdit: () => void }) {
  const t = useTranslations('Admin');
  const localized = useLocalized();
  const can = useCan();
  const mayManage = can('academics.manage');
  const name = localized(year.name);
  const [next, setNext] = useState<{ open: boolean; to: YearStatus }>({
    open: false,
    to: 'active',
  });
  const [record, setRecord] = useState<{ open: boolean; mode: 'uses' | 'remove' }>({
    open: false,
    mode: 'uses',
  });
  const [first, ...others] = steps[year.status];

  return (
    <div className="flex flex-wrap justify-end gap-1.5">
      {mayManage ? (
        <Button
          variant={year.status === 'completed' ? 'secondary' : 'primary'}
          size="sm"
          onClick={() => setNext({ open: true, to: first! })}
        >
          {t(`years.to_${stepName(year.status, first!)}`)}
        </Button>
      ) : null}
      {mayManage && !year.locked ? (
        <Button
          variant="secondary"
          size="sm"
          onClick={onEdit}
          aria-label={t('common.editNamed', { name })}
        >
          <PencilLine aria-hidden />
          {t('common.edit')}
        </Button>
      ) : null}
      <Menu>
        <MenuTrigger asChild>
          <IconButton label={t('common.moreFor', { name })}>
            <EllipsisVertical aria-hidden />
          </IconButton>
        </MenuTrigger>
        <MenuContent align="end">
          {mayManage
            ? others.map((to) => (
                <MenuItem key={to} onSelect={() => setNext({ open: true, to })}>
                  {t(`years.to_${stepName(year.status, to)}`)}
                </MenuItem>
              ))
            : null}
          {mayManage && others.length > 0 ? <MenuSeparator /> : null}
          <MenuItem icon={FileSearch} onSelect={() => setRecord({ open: true, mode: 'uses' })}>
            {t('common.uses')}
          </MenuItem>
          {can('audit.view') ? (
            <MenuItem asChild>
              <Link href={`/admin/activity?record=${encodeURIComponent(year.id)}`}>
                <History className="size-4.5 shrink-0 text-ink-muted" aria-hidden />
                {t('common.history')}
              </Link>
            </MenuItem>
          ) : null}
          {mayManage && year.status === 'draft' ? (
            <MenuItem
              icon={Trash2}
              tone="danger"
              onSelect={() => setRecord({ open: true, mode: 'remove' })}
            >
              {t('common.remove')}
            </MenuItem>
          ) : null}
        </MenuContent>
      </Menu>
      <YearStatusDialog
        key={next.to}
        open={next.open}
        onOpenChange={(open) => setNext((current) => ({ ...current, open }))}
        year={year}
        to={next.to}
      />
      <RecordDialog
        open={record.open}
        onOpenChange={(open) => setRecord((current) => ({ ...current, open }))}
        mode={record.mode}
        resource="years"
        target={{ id: year.id, name, version: year.version, dependents: year.dependents }}
      />
    </div>
  );
}
