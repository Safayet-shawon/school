'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { ownRecordService } from '@/api/services/students';
import { Link } from '@/i18n/navigation';
import { useQueryKeys } from '@/platform/workspace-context';
import { QueryView } from '@/shared/shell/query-view';
import { OwnRecordSkeleton, OwnRecordView } from '@/shared/student-records/own-record';

/** One linked child. Without a verified link the API answers as if the student did not exist. */
export function ChildPage({ studentId }: { studentId: string }) {
  const t = useTranslations('Own');
  const keys = useQueryKeys();
  const query = useQuery({
    queryKey: keys.own.child(studentId),
    queryFn: ({ signal }) => ownRecordService.child(studentId, signal),
  });
  return (
    <>
      <Link
        href="/guardian/children"
        className="mb-3 inline-flex min-h-11 items-center gap-1.5 text-label font-semibold text-primary hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t('allChildren')}
      </Link>
      <QueryView page query={query} loading={<OwnRecordSkeleton />}>
        {(record) => <OwnRecordView record={record} />}
      </QueryView>
    </>
  );
}
