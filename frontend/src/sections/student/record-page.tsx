'use client';

import { useQuery } from '@tanstack/react-query';
import { ownRecordService } from '@/api/services/students';
import { useQueryKeys } from '@/platform/workspace-context';
import { QueryView } from '@/shared/shell/query-view';
import { OwnRecordSkeleton, OwnRecordView } from '@/shared/student-records/own-record';

/** A student's own record. The API works out whose it is from the account, never from the address. */
export function RecordPage() {
  const keys = useQueryKeys();
  const query = useQuery({
    queryKey: keys.own.student,
    queryFn: ({ signal }) => ownRecordService.student(signal),
  });
  return (
    <QueryView page query={query} loading={<OwnRecordSkeleton />}>
      {(record) => <OwnRecordView record={record} />}
    </QueryView>
  );
}
