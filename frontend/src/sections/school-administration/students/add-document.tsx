'use client';

import { useTranslations } from 'next-intl';
import { useFormContext, useWatch } from 'react-hook-form';
import * as z from 'zod/mini';
import { studentsService } from '@/api/services/students';
import type { DocumentKind, StudentProfile } from '@/api/types';
import { toast } from '@/design-system/components/toast';
import { uploadOf } from '@/shared/student-records/document-file';
import { DemoFilesNotice, DocumentPicker } from '@/shared/student-records/document-picker';
import { useRecordWords } from '@/shared/student-records/use-record-words';
import { SelectField } from '../kit/fields';
import { FormDrawer } from '../kit/form-drawer';
import { useStudentChange } from './queries';

const kinds: readonly DocumentKind[] = [
  'birth_registration',
  'student_photo',
  'previous_result',
  'guardian_identity',
  'address_proof',
  'other',
];

interface Values {
  kind: DocumentKind;
  document: File | undefined;
}

/** Brought to the office later on. It has to be checked like any other paper. */
export function AddDocument({
  student,
  ...drawer
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  student: StudentProfile;
}) {
  const t = useTranslations('Students.documents');
  const words = useRecordWords();
  const change = useStudentChange(student);
  return (
    <FormDrawer<Values>
      {...drawer}
      title={t('addTitle')}
      schema={z.object({
        kind: z.enum(kinds, { error: 'required' }),
        document: z.instanceof(File, { error: 'document_missing' }),
      })}
      values={{ kind: student.missingDocuments[0] ?? 'birth_registration', document: undefined }}
      onSubmit={async ({ kind, document }) => {
        await change.mutateAsync((id, version) =>
          studentsService.addDocument(id, { ...uploadOf(kind, document!), version }),
        );
        toast.success(t('added'));
      }}
    >
      <DemoFilesNotice />
      <SelectField
        name="kind"
        label={t('kind')}
        required
        options={kinds.map((value) => ({ value, label: words.document(value) }))}
      />
      <ChosenFile />
    </FormDrawer>
  );
}

function ChosenFile() {
  const words = useRecordWords();
  const { control, setValue, formState } = useFormContext<Values>();
  const [kind, file] = useWatch({ control, name: ['kind', 'document'] });
  return (
    <div className="rounded-control border border-line px-4">
      <DocumentPicker
        name={words.document(kind)}
        file={file}
        error={formState.errors.document?.message}
        onChange={(chosen) =>
          setValue('document', chosen, { shouldDirty: true, shouldValidate: formState.isSubmitted })
        }
      />
    </div>
  );
}
