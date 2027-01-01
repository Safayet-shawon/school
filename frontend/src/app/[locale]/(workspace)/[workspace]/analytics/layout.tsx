import { LeadershipWords } from '@/sections/leadership/words';

export default async function AnalyticsLayout({
  children,
  params,
}: LayoutProps<'/[locale]/[workspace]/analytics'>) {
  return <LeadershipWords workspace={(await params).workspace}>{children}</LeadershipWords>;
}
