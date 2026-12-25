import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { env } from '@/config/env';
import { Showcase } from '@/shared/showcase/showcase';

export const metadata: Metadata = { title: 'Component showcase' };

/** Exists only where demo tools are turned on. */
export default function ComponentsPage() {
  if (!env.demoTools) notFound();
  return <Showcase />;
}
