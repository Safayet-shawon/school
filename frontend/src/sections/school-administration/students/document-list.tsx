'use client';

import { FileText } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toProblem } from '@/api/problem';
import type { DocumentKind, DocumentRecord } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useRecordWords } from '@/shared/student-records/use-record-words';
import { ProblemAlert } from '../kit/form-drawer';
import { useRefreshAdmin } from '../kit/queries';
import { DocumentRow } from './document-row';

const ReasonDialog = whenOpened(() =>
  import('../kit/reason-dialog').then((module) => module.ReasonDialog),
);

/**
 * The papers of an application or a student, and whether someone has looked at
 * each. Checking works the same in both places, so people learn it once.
 */
export function DocumentList({
  files,
  missing,
  mayCheck,
  error,
  pending,
  onCheck,
  onReset,
}: {
  files: readonly DocumentRecord[];
  missing: readonly DocumentKind[];
  mayCheck: boolean;
  error: unknown;
  pending: boolean;
  onCheck: (
    file: DocumentRecord,
    status: 'verified' | 'rejected',
    note: string,
    done: () => void,
  ) => void;
  onReset: () => void;
}) {
  const t = useTranslations('Admission.application');
  const problems = useTranslations('Problems');
  const words = useRecordWords();
  const refresh = useRefreshAdmin();
  const [asked, setAsked] = useState<{ open: boolean; key: number; file: DocumentRecord | null }>({
    open: false,
    key: 0,
    file: null,
  });
  const failed = error ? toProblem(error) : null;
  const waiting = missing.filter((kind) => !files.some((file) => file.kind === kind));
  if (files.length + waiting.length === 0) return null;
  return (
    <>
      {failed && !asked.open ? (
        <div className="px-4 pb-3 md:px-6">
          <ProblemAlert
            problem={failed}
            onReload={() => {
              onReset();
              void refresh();
            }}
          />
        </div>
      ) : null}
      <ul className="divide-y divide-line px-4 pb-2 md:px-6">
        {files.map((file) => (
          <DocumentRow key={file.id} file={file}>
            {mayCheck ? (
              <>
                {file.status === 'verified' ? null : (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={pending}
                    aria-label={`${t('check')}: ${words.document(file.kind)}`}
                    onClick={() => onCheck(file, 'verified', '', () => undefined)}
                  >
                    {t('check')}
                  </Button>
                )}
                {file.status === 'rejected' ? null : (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={pending}
                    aria-label={`${t('refuse')}: ${words.document(file.kind)}`}
                    onClick={() => {
                      onReset();
                      setAsked(({ key }) => ({ open: true, key: key + 1, file }));
                    }}
                  >
                    {t('refuse')}
                  </Button>
                )}
              </>
            ) : null}
          </DocumentRow>
        ))}
        {waiting.map((kind) => (
          <li key={kind} className="flex items-center gap-3 py-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-control border border-dashed border-line-strong text-ink-muted">
              <FileText className="size-5" aria-hidden />
            </span>
            <span className="flex-1 font-semibold">{words.document(kind)}</span>
            <Badge tone="warning">{t('missing')}</Badge>
          </li>
        ))}
      </ul>
      <ReasonDialog
        key={asked.key}
        open={asked.open}
        onOpenChange={(open: boolean) => setAsked((current) => ({ ...current, open }))}
        title={t('ask_refuse', { document: asked.file ? words.document(asked.file.kind) : '' })}
        description={t('askBody_refuse')}
        confirmLabel={t('refuse')}
        tone="danger"
        reason="required"
        loading={pending}
        problem={failed ? problems(failed.code) : null}
        onConfirm={(note: string) =>
          asked.file &&
          onCheck(asked.file, 'rejected', note, () =>
            setAsked((current) => ({ ...current, open: false })),
          )
        }
      />
    </>
  );
}
