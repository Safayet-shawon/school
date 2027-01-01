'use client';

import { Armchair, Check } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { assetsService as service } from '@/api/services/assets';
import type { OwnAsset } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Card } from '@/design-system/components/card';
import { StateMessage } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { useDates } from '@/shared/forms/use-dates';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { QueryView } from '@/shared/shell/query-view';
import { LoadingCard, Step, usePlaceName } from './parts';
import { useMyAssets } from './queries';

/** What somebody was given to work with. It needs no permission for the register. */
export function MyAssetsPage() {
  const t = useTranslations('Assets.my');
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      <QueryView query={useMyAssets()} loading={<LoadingCard rows={3} />}>
        {({ items }) => (
          <Card>
            {items.length === 0 ? (
              <StateMessage icon={Armchair} title={t('none')} description={t('noneBody')} />
            ) : (
              <ul className="divide-y divide-line">
                {items.map((row) => (
                  <li key={row.id} className="px-4 py-4 md:px-6">
                    <Mine row={row} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </QueryView>
    </>
  );
}

function Mine({ row }: { row: OwnAsset }) {
  const t = useTranslations('Assets');
  const localized = useLocalized();
  const dates = useDates();
  const moment = useMoment();
  const placeName = usePlaceName();
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0 flex-1 basis-64">
        <h2 className="font-semibold">{localized(row.name)}</h2>
        <p className="text-label text-ink-secondary">
          {row.tag} · {localized(row.category.name)} · {t(`condition.${row.condition}`)}
        </p>
        <p className="text-label text-ink-secondary">{placeName(row.place)}</p>
        <p className="mt-1">{t('my.since', { date: dates.date(row.since.slice(0, 10)) })}</p>
        {row.expectedReturnOn ? (
          <p>{t('my.back', { date: dates.date(row.expectedReturnOn) })}</p>
        ) : null}
        {row.purpose ? <p className="wrap-anywhere">{row.purpose}</p> : null}
      </div>
      {row.acknowledgedAt ? (
        <p className="text-label text-ink-secondary">
          {t('my.confirmed', { when: moment(row.acknowledgedAt) })}
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="warning">{t('my.waiting')}</Badge>
          <Step
            label={t('my.confirm')}
            about={row.tag}
            icon={<Check aria-hidden />}
            title={`${t('my.confirm')}: ${localized(row.name)}`}
            description={t('my.confirmBody')}
            facts={[row.id, row.version, 'acknowledge']}
            send={(_, submissionKey) =>
              service.acknowledge(row.id, { version: row.version, submissionKey })
            }
            done={t('my.done')}
          />
        </div>
      )}
    </div>
  );
}
