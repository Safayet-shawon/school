'use client';

import { useTranslations } from 'next-intl';
import { admissionsService } from '@/api/services/admissions';
import type { Application } from '@/api/types';
import { Card, CardHeader } from '@/design-system/components/card';
import { toast } from '@/design-system/components/toast';
import { env } from '@/config/env';
import { useRecordWords } from '@/shared/student-records/use-record-words';
import { DocumentList } from '../students/document-list';
import { useApplicationChange } from './queries';

/** The papers of one application. Each is looked at by a person before it counts. */
export function ApplicationFiles({ application }: { application: Application }) {
  const t = useTranslations('Admission.application');
  const words = useRecordWords();
  const change = useApplicationChange(application);
  const { files, missingDocuments } = application;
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
      {files ? (
        <DocumentList
          files={files}
          missing={missingDocuments}
          mayCheck={application.allowed.includes('check_documents')}
          error={change.error}
          pending={change.isPending}
          onReset={change.reset}
          onCheck={(file, status, note, done) =>
            change.mutate(
              (id, version) =>
                admissionsService.checkDocument(id, file.id, { version, status, note }),
              {
                onSuccess: () => {
                  toast.success(
                    t(status === 'verified' ? 'done_verified' : 'done_refused', {
                      document: words.document(file.kind),
                    }),
                  );
                  done();
                },
              },
            )
          }
        />
      ) : null}
    </Card>
  );
}
