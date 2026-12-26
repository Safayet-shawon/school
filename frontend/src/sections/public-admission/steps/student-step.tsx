'use client';

import { useTranslations } from 'next-intl';
import type { PublicAdmission } from '@/api/types';
import { Alert } from '@/design-system/components/states';
import { env } from '@/config/env';
import { StudentFields } from '@/shared/student-records/student-fields';
import { ruleFor } from '../form-rules';

/** Only what the school asks for appears here. */
export function StudentStep({ admission }: { admission: PublicAdmission }) {
  const t = useTranslations('Apply');
  const records = useTranslations('Records');
  return (
    <>
      {env.apiMode === 'mock' ? (
        <Alert tone="warning" title={records('demoTitle')}>
          {t('demoForm')}
        </Alert>
      ) : null}
      <StudentFields
        prefix="student."
        rule={(field) => ruleFor(admission, field)}
        nameHint={t('nameHint')}
        ownFirst
      />
    </>
  );
}
