import { LeadershipWords } from '@/sections/leadership/words';

export default async function ApprovalCentreLayout({
  children,
  params,
}: LayoutProps<'/[locale]/[workspace]/approval-centre'>) {
  return <LeadershipWords workspace={(await params).workspace}>{children}</LeadershipWords>;
}
