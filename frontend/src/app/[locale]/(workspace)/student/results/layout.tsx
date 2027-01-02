import type { ReactNode } from 'react';
import { requireModule } from '@/platform/session/server';

export default async function ModuleLayout({ children }: { children: ReactNode }) {
  await requireModule('examinations');
  return children;
}
