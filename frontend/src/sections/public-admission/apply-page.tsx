'use client';

import { CalendarX2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { useHydrated } from '@/design-system/lib/use-hydrated';
import { Link } from '@/i18n/navigation';
import { QueryView } from '@/shared/shell/query-view';
import { useStateText } from './admission-page';
import { ApplyForm } from './apply-form';
import { draftedCycle, forgetDraftOutside } from './draft';
import { useAdmissions } from './queries';

export function ApplyPage({ institutionId }: { institutionId: string }) {
  const t = useTranslations('Apply');
  const common = useTranslations('Common');
  const locale = useLocale();
  const params = useSearchParams();
  const hydrated = useHydrated();
  const stateText = useStateText();
  const query = useAdmissions(institutionId);
  useEffect(() => forgetDraftOutside, []);
  const loading = (
    <Card>
      <SkeletonRows rows={4} label={common('loading')} />
    </Card>
  );
  return (
    <QueryView query={query} loading={loading}>
      {(admissions) => {
        // A change of language drops the rest of the address, but the draft still knows.
        const asked = params.get('for') ?? (hydrated ? draftedCycle() : undefined);
        const open = admissions.filter((item) => item.state === 'open');
        const admission =
          admissions.find((item) => item.id === asked) ??
          (open.length === 1 ? open[0] : admissions[0]);
        if (admission?.state === 'open') {
          return <ApplyForm key={`${admission.id} ${locale}`} admission={admission} />;
        }
        return (
          <Card>
            <StateMessage
              icon={CalendarX2}
              title={t(admission ? `state_${admission.state}` : 'noneTitle')}
              description={admission ? stateText(admission) : t('noneBody')}
              action={
                <Button asChild variant="secondary" size="lg">
                  <Link href="/admission">{t('home')}</Link>
                </Button>
              }
            />
          </Card>
        );
      }}
    </QueryView>
  );
}
