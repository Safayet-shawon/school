import { getMessages } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { MoreMessages } from '@/i18n/more-messages';

/** The same pages serve the campus office, the administration and the heads of the school. */
const workspaces = ['campus', 'admin', 'leadership'];

export default async function AssetsLayout({
  children,
  params,
}: LayoutProps<'/[locale]/[workspace]/assets'>) {
  if (!workspaces.includes((await params).workspace)) notFound();
  const { Planning, Admin, Finance, Assets } = await getMessages();
  const { routines, schedule } = Planning;
  const { common, status, errors } = Admin;
  return (
    <MoreMessages
      messages={{
        Planning: { routines, schedule },
        Admin: { common, status, errors },
        Finance: { common: Finance.common },
        Assets,
      }}
    >
      {children}
    </MoreMessages>
  );
}
