import { useTranslations } from 'next-intl';
import { Skeleton } from '@/design-system/components/states';
import { Text } from '@/design-system/components/typography';

/** Shown for the moment the server spends reading records. It needs no script. */
export function DashboardSkeleton() {
  const t = useTranslations();
  return (
    <div role="status" aria-label={t('Common.loading')} className="grid gap-4 md:gap-5">
      <div>
        <Text as="h1" variant="title">
          {t('Dashboard.title')}
        </Text>
        <Skeleton className="my-1 h-4 w-52" />
      </div>
      <div className="overflow-hidden rounded-panel border border-line bg-surface">
        <div className="meridian-field h-32 [--sun-x:50%] [--sun-y:100%] md:h-52" />
        <div className="grid gap-4 p-4 md:grid-cols-3 md:p-6">
          {[0, 1, 2].map((index) => (
            <Skeleton key={index} className="h-12 md:h-20" />
          ))}
        </div>
      </div>
      <Skeleton className="h-48 rounded-card xl:h-32" />
      <Skeleton className="h-96 rounded-card" />
    </div>
  );
}
