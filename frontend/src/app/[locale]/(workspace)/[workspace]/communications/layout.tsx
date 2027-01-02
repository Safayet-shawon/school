import { LeadershipWords } from '@/sections/leadership/words';

export default async function CommunicationsLayout({
  children,
  params,
}: LayoutProps<'/[locale]/[workspace]/communications'>) {
  return <LeadershipWords workspace={(await params).workspace}>{children}</LeadershipWords>;
}
