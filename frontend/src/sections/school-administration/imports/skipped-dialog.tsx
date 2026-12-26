'use client';

import { useTranslations } from 'next-intl';
import type { ImportRun } from '@/api/types';
import { Dialog } from '@/design-system/components/overlay';
import { useFormat } from '@/i18n/use-format';
import type { ImportColumn } from '@/platform/imports/columns';
import { useErrorText } from '../kit/use-error-text';

export function SkippedDialog({
  run,
  ...dialog
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  run: ImportRun;
}) {
  const t = useTranslations('Admin.imports');
  const common = useTranslations('Common');
  const format = useFormat();
  const words = useErrorText();
  return (
    <Dialog
      {...dialog}
      title={t('showSkipped', { file: run.fileName })}
      closeLabel={common('close')}
    >
      <ul className="divide-y divide-line">
        {run.skipped.map((row) => (
          <li key={row.line} className="py-2.5">
            <span className="font-semibold">
              {t('lineNumber', { line: format.number(row.line) })}
            </span>
            <ul className="text-label text-ink-secondary">
              {row.problems.map(({ column, code }) => (
                <li key={column}>
                  {t.has(`col_${column as ImportColumn}`)
                    ? t(`col_${column as ImportColumn}`)
                    : column}
                  : {words(code)}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
