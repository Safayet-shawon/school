import 'server-only';
import { Prefetched } from '@/api/prefetched';
import { canEverywhere } from '@/platform/access/permissions';
import { requireSession } from '@/platform/session/server';
import { NoticesCard } from '@/shared/notices/notices-card';
import { noticesRead } from '@/shared/notices/reads';
import { StartPage } from '@/shared/shell/start-page';

/** The pages that are open to this person, next to the notices of the school. */
export async function CampusStart() {
  const session = await requireSession();
  if (!canEverywhere(session, 'notices.view')) return <StartPage />;
  return (
    <div className="grid gap-6">
      <StartPage />
      <Prefetched reads={[noticesRead(session)]}>
        <NoticesCard />
      </Prefetched>
    </div>
  );
}
