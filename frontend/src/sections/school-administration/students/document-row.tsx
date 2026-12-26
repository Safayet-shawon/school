'use client';

import { FileImage, FileText } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import type { DocumentRecord } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useRecordWords } from '@/shared/student-records/use-record-words';

const tones = { submitted: 'warning', verified: 'success', rejected: 'danger' } as const;

/** One paper: what it is, whether someone has checked it, and who. */
export function DocumentRow({ file, children }: { file: DocumentRecord; children?: ReactNode }) {
  const records = useTranslations('Records');
  const words = useRecordWords();
  const localized = useLocalized();
  const format = useFormat();
  const day = (value: string) => format.dateTime(new Date(value), 'date');
  const Icon = file.contentType === 'application/pdf' ? FileText : FileImage;
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-control bg-primary-soft text-primary">
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1 basis-44">
        <p className="flex flex-wrap items-center gap-2 font-semibold">
          {words.document(file.kind)}
          <Badge tone={tones[file.status]}>{records(`file_${file.status}`)}</Badge>
        </p>
        <p className="text-label text-ink-muted">
          {words.file(file.contentType, file.size)}, {day(file.receivedAt)}
        </p>
        {file.note ? <p className="text-label">{file.note}</p> : null}
        {file.checkedBy && file.checkedAt ? (
          <p className="text-label text-ink-muted">
            {localized(file.checkedBy)}, {day(file.checkedAt)}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-1.5 empty:hidden max-sm:w-full max-sm:*:flex-1">
        {children}
      </div>
    </li>
  );
}
