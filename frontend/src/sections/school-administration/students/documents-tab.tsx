'use client';

import { FileText, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { studentsService } from '@/api/services/students';
import type { DocumentRecord, StudentProfile } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { StateMessage } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { whenOpened } from '@/design-system/lib/when-opened';
import { env } from '@/config/env';
import { useRecordWords } from '@/shared/student-records/use-record-words';
import { DocumentList } from './document-list';
import { useStudentChange } from './queries';

const AddDocument = whenOpened(() => import('./add-document').then((module) => module.AddDocument));

export function DocumentsTab({
  student,
  files,
}: {
  student: StudentProfile;
  files: readonly DocumentRecord[];
}) {
  const t = useTranslations('Students.documents');
  const profile = useTranslations('Students.profile');
  const checks = useTranslations('Admission.application');
  const words = useRecordWords();
  const change = useStudentChange(student);
  const [adding, setAdding] = useState({ open: false, key: 0 });
  return (
    <Card className="max-w-4xl">
      <CardHeader
        title={profile('documents')}
        description={env.apiMode === 'mock' ? checks('documentsDemo') : t('body')}
        action={
          student.allowed.includes('add_document') ? (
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
      {files.length + student.missingDocuments.length === 0 ? (
        <StateMessage icon={FileText} title={t('none')} />
      ) : null}
      <DocumentList
        files={files}
        missing={student.missingDocuments}
        mayCheck={student.allowed.includes('check_document')}
        error={change.error}
        pending={change.isPending}
        onReset={change.reset}
        onCheck={(file, status, note, done) =>
          change.mutate(
            (id, version) => studentsService.checkDocument(id, file.id, { version, status, note }),
            {
              onSuccess: () => {
                toast.success(
                  checks(status === 'verified' ? 'done_verified' : 'done_refused', {
                    document: words.document(file.kind),
                  }),
                );
                done();
              },
            },
          )
        }
      />
      <AddDocument
        key={adding.key}
        open={adding.open}
        onOpenChange={(open: boolean) => setAdding((current) => ({ ...current, open }))}
        student={student}
      />
    </Card>
  );
}
