'use client';

import { FileText } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toProblem } from '@/api/problem';
import { admissionsService } from '@/api/services/admissions';
import type { Application, DocumentRecord } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { toast } from '@/design-system/components/toast';
import { whenOpened } from '@/design-system/lib/when-opened';
import { env } from '@/config/env';
import { useRecordWords } from '@/shared/student-records/use-record-words';
import { ProblemAlert } from '../kit/form-drawer';
import { useRefreshAdmin } from '../kit/queries';
import { DocumentRow } from '../students/document-row';
import { useApplicationChange } from './queries';

const ReasonDialog = whenOpened(() =>
  import('../kit/reason-dialog').then((module) => module.ReasonDialog),
);

/** The papers of one application. Each is looked at by a person before it counts. */
export function ApplicationFiles({ application }: { application: Application }) {
  const t = useTranslations('Admission.application');
  const words = useRecordWords();
  const change = useApplicationChange(application);
  const refresh = useRefreshAdmin();
  const [asked, setAsked] = useState<{ open: boolean; key: number; file: DocumentRecord | null }>({
    open: false,
    key: 0,
    file: null,
  });
  const { files, missingDocuments } = application;
  const mayCheck = application.allowed.includes('check_documents');
  const check = (file: DocumentRecord, status: 'verified' | 'rejected', note: string) =>
    change.mutate(
      (id, version) => admissionsService.checkDocument(id, file.id, { version, status, note }),
      {
        onSuccess: () => {
          toast.success(
            t(status === 'verified' ? 'done_verified' : 'done_refused', {
              document: words.document(file.kind),
            }),
          );
          setAsked((current) => ({ ...current, open: false }));
        },
      },
    );
  const failed = change.error ? toProblem(change.error) : null;

  return (
    <Card>
      <CardHeader
        title={t('documents')}
        description={
          !files
            ? t('documentsHidden')
            : files.length === 0
              ? t('documentsNone')
              : env.apiMode === 'mock'
                ? t('documentsDemo')
                : undefined
        }
      />
      {failed && !asked.open ? (
        <div className="px-4 pb-3 md:px-6">
          <ProblemAlert
            problem={failed}
            onReload={() => {
              change.reset();
              void refresh();
            }}
          />
        </div>
      ) : null}
      {files && files.length + missingDocuments.length > 0 ? (
        <ul className="divide-y divide-line px-4 pb-2 md:px-6">
          {files.map((file) => (
            <DocumentRow key={file.id} file={file}>
              {mayCheck ? (
                <>
                  {file.status === 'verified' ? null : (
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={change.isPending && change.variables !== undefined && !asked.open}
                      aria-label={`${t('check')}: ${words.document(file.kind)}`}
                      onClick={() => check(file, 'verified', '')}
                    >
                      {t('check')}
                    </Button>
                  )}
                  {file.status === 'rejected' ? null : (
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`${t('refuse')}: ${words.document(file.kind)}`}
                      onClick={() => {
                        change.reset();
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
          {missingDocuments
            .filter((kind) => !files.some((file) => file.kind === kind))
            .map((kind) => (
              <li key={kind} className="flex items-center gap-3 py-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-control border border-dashed border-line-strong text-ink-muted">
                  <FileText className="size-5" aria-hidden />
                </span>
                <span className="flex-1 font-semibold">{words.document(kind)}</span>
                <Badge tone="warning">{t('missing')}</Badge>
              </li>
            ))}
        </ul>
      ) : null}
      <RefuseDialog
        asked={asked}
        onOpenChange={(open) => setAsked((current) => ({ ...current, open }))}
        loading={change.isPending}
        problem={failed ? failed.code : null}
        onConfirm={(note) => asked.file && check(asked.file, 'rejected', note)}
      />
    </Card>
  );
}

function RefuseDialog({
  asked,
  onOpenChange,
  loading,
  problem,
  onConfirm,
}: {
  asked: { open: boolean; key: number; file: DocumentRecord | null };
  onOpenChange: (open: boolean) => void;
  loading: boolean;
  problem: ReturnType<typeof toProblem>['code'] | null;
  onConfirm: (note: string) => void;
}) {
  const t = useTranslations('Admission.application');
  const problems = useTranslations('Problems');
  const words = useRecordWords();
  const document = asked.file ? words.document(asked.file.kind) : '';
  return (
    <ReasonDialog
      key={asked.key}
      open={asked.open}
      onOpenChange={onOpenChange}
      title={t('ask_refuse', { document })}
      description={t('askBody_refuse')}
      confirmLabel={t('refuse')}
      tone="danger"
      reason="required"
      loading={loading}
      problem={problem ? problems(problem) : null}
      onConfirm={onConfirm}
    />
  );
}
