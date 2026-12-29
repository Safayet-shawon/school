import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Prefetched } from '@/api/prefetched';
import { requireSession } from '@/platform/session/server';
import { inventoryReads } from '@/sections/inventory/reads';
import { EditRequisitionPage } from '@/sections/inventory/requisition-form';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Shell'))('nav_requisitions') };
}

export default async function EditRequisitionRoute({
  params,
}: {
  params: Promise<{ requisitionId: string }>;
}) {
  const { requisitionId } = await params;
  const reads = inventoryReads(await requireSession('procurement.request'));
  return (
    <Prefetched reads={[reads.requisition(requisitionId)]}>
      <EditRequisitionPage requisitionId={requisitionId} />
    </Prefetched>
  );
}
