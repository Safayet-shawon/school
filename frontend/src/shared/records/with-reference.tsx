'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import type { AcademicReference } from '@/api/types';
import { Card } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { QueryView } from '@/shared/shell/query-view';
import { useLookup, useReferenceQuery, type Lookup } from './reference';

/** Waits for the names and choices the records of a page point to. */
export function WithReference({
  children,
}: {
  children: (reference: AcademicReference, lookup: Lookup) => ReactNode;
}) {
  const common = useTranslations('Common');
  const query = useReferenceQuery();
  return (
    <QueryView
      query={query}
      loading={
        <Card>
          <SkeletonRows rows={6} label={common('loading')} />
        </Card>
      }
    >
      {(reference) => <Ready reference={reference}>{children}</Ready>}
    </QueryView>
  );
}

function Ready({
  reference,
  children,
}: {
  reference: AcademicReference;
  children: (reference: AcademicReference, lookup: Lookup) => ReactNode;
}) {
  return children(reference, useLookup(reference));
}
