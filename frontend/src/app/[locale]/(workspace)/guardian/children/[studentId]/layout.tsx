import type { ReactNode } from 'react';
import { ChildFrame } from '@/sections/guardian/child-frame';

export default async function ChildLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ studentId: string }>;
}) {
  const { studentId } = await params;
  return <ChildFrame studentId={studentId}>{children}</ChildFrame>;
}
