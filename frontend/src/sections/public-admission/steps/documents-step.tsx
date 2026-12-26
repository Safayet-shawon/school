'use client';

import { useTranslations } from 'next-intl';
import { useFormContext } from 'react-hook-form';
import type { PublicAdmission } from '@/api/types';
import { Card } from '@/design-system/components/card';
import { DemoFilesNotice, DocumentPicker } from '@/shared/student-records/document-picker';
import { useRecordWords } from '@/shared/student-records/use-record-words';
import type { ApplyValues } from '../form-rules';

export function DocumentsStep({ admission }: { admission: PublicAdmission }) {
  const t = useTranslations('Apply');
  const words = useRecordWords();
  const { watch, setValue, clearErrors, formState } = useFormContext<ApplyValues>();
  const chosen = watch('documents');
  const errors = formState.errors.documents as Record<string, { message?: string }> | undefined;
  if (admission.documents.length === 0) {
    return <Card className="px-4 py-5 text-lead md:px-6">{t('noDocuments')}</Card>;
  }
  return (
    <>
      <DemoFilesNotice />
      <Card className="divide-y divide-line px-4 py-1 md:px-6">
        {admission.documents.map(({ kind, required }) => (
          <DocumentPicker
            key={kind}
            name={words.document(kind)}
            required={required}
            file={chosen[kind]}
            error={errors?.[kind]?.message}
            onChange={(file) => {
              setValue('documents', { ...chosen, [kind]: file }, { shouldDirty: true });
              if (file) clearErrors(`documents.${kind}`);
            }}
          />
        ))}
      </Card>
    </>
  );
}
