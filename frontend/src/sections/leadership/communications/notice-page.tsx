'use client';

import { PencilLine } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { communicationsService as service } from '@/api/services/communications';
import type { CommunicationNotice, CommunicationStepInput } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Alert } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { BackLink, MoneyStep } from '@/shared/finance/parts';
import { useDates } from '@/shared/forms/use-dates';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { LoadingCard, Timeline } from '../parts';
import { NoticePreview, Reach, StageBadge, useAddressee, useHubPath } from './parts';
import { useNotice, useNoticeKey } from './queries';

/** One notice: what people will read, whom it reaches, and the next step. */
export function NoticePage({ noticeId, today }: { noticeId: string; today: string }) {
  const t = useTranslations('Leadership.hub');
  const path = useHubPath();
  return (
    <>
      <BackLink href={path()}>{t('title')}</BackLink>
      <QueryView query={useNotice(noticeId)} loading={<LoadingCard />} page>
        {(notice) => <Notice notice={notice} today={today} />}
      </QueryView>
    </>
  );
}

function Notice({ notice, today }: { notice: CommunicationNotice; today: string }) {
  const t = useTranslations('Leadership');
  const localized = useLocalized();
  const dates = useDates();
  const addressee = useAddressee();
  const { may, stage } = notice;
  const twoLanguages = (['title', 'body'] as const).every(
    (field) => notice[field].en.trim() && notice[field].bn.trim(),
  );
  const own = localized(notice.title).trim();
  return (
    <>
      <PageHeader
        title={own || t('hub.untitled')}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StageBadge stage={stage} />
            {t('hub.byOn', {
              name: localized(notice.author),
              date: dates.date(notice.publishOn),
            })}
          </span>
        }
      />
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="grid grid-cols-1 gap-6">
          <Steps notice={notice} today={today} />
          {stage === 'draft' && !twoLanguages ? (
            <Alert tone="warning" title={t('notice.oneLanguage')}>
              {t('notice.oneLanguageBody')}
            </Alert>
          ) : null}
          <Card>
            <CardHeader title={t('notice.reads')} />
            <div className="px-4 pb-5 md:px-6">
              <NoticePreview {...notice} />
            </div>
          </Card>
        </div>
        <div className="grid grid-cols-1 gap-6">
          <Card>
            <CardHeader title={t('notice.who')} description={addressee(notice)} />
            <div className="px-4 pb-5 md:px-6">
              <Reach reach={notice.reach} />
            </div>
          </Card>
          <Messages notice={notice} />
          <Card>
            <CardHeader title={t('notice.history')} />
            <div className="px-4 pb-5 md:px-6">
              {notice.history.length === 0 ? (
                <p className="text-label text-ink-secondary">{t('notice.noHistory')}</p>
              ) : (
                <Timeline
                  label={t('notice.history')}
                  steps={notice.history.map((item) => ({
                    ...item,
                    what: t(`actions.${item.step}`),
                  }))}
                />
              )}
            </div>
          </Card>
        </div>
      </div>
      {may.edit || may.submit || may.decide || may.publish || may.archive ? null : (
        <p className="mt-6 text-label text-ink-secondary">{t(`notice.rest_${stage}`)}</p>
      )}
    </>
  );
}

function Messages({ notice }: { notice: CommunicationNotice }) {
  const t = useTranslations('Leadership');
  const format = useFormat();
  const path = useHubPath();
  const { deliveries } = notice;
  const some = Object.values(deliveries).some((count) => count > 0);
  return (
    <Card>
      <CardHeader title={t('notice.messages')} description={t('hub.simulated')} />
      <div className="px-4 pb-5 md:px-6">
        {some ? (
          <>
            <ul className="grid gap-1 text-label">
              {(['delivered', 'failed', 'off', 'stopped'] as const)
                .filter((key) => deliveries[key] > 0)
                .map((key) => (
                  <li key={key}>
                    {t(`deliveries.status_${key}`)}:{' '}
                    <span className="font-semibold">{format.number(deliveries[key])}</span>
                  </li>
                ))}
            </ul>
            <Link
              href={path(`/history?source=notice&sourceId=${notice.id}`)}
              className="mt-1 inline-flex min-h-11 items-center text-label font-semibold text-primary hover:underline"
            >
              {t('notice.allMessages')}
            </Link>
          </>
        ) : (
          <p className="text-label text-ink-secondary">{t('notice.noMessages')}</p>
        )}
      </div>
    </Card>
  );
}

type Step = CommunicationStepInput['step'];

function Steps({ notice, today }: { notice: CommunicationNotice; today: string }) {
  const t = useTranslations('Leadership.steps');
  const record = useNoticeKey(notice.id);
  const path = useHubPath();
  const { may, version } = notice;
  const later = notice.publishOn > today;
  const step = (
    name: Step,
    label: string,
    more: Partial<Pick<Parameters<typeof MoneyStep>[0], 'variant' | 'tone' | 'reason'>> = {},
  ) => (
    <MoneyStep
      key={name}
      label={label}
      title={t(`${name}Title`)}
      description={t(
        name === 'publish' || name === 'approve'
          ? later
            ? `${name}LaterBody`
            : `${name}Body`
          : `${name}Body`,
        { count: notice.reach.people },
      )}
      facts={[notice.id, version, name]}
      send={(note, submissionKey) =>
        service.step(notice.id, { version, submissionKey, step: name, note })
      }
      record={record}
      done={t(`${name}Done`)}
      errors="Leadership.errors"
      {...more}
    />
  );
  if (!Object.values(may).some(Boolean)) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {may.publish ? step('publish', t(later ? 'schedule' : 'publish')) : null}
      {may.decide
        ? step('approve', t(later ? 'approveLater' : 'approve'), { reason: 'optional' })
        : null}
      {may.decide
        ? step('return', t('return'), { variant: 'secondary', reason: 'required' })
        : null}
      {may.submit ? step('submit', t('submit'), may.publish ? { variant: 'secondary' } : {}) : null}
      {may.edit ? (
        <Button asChild variant="secondary">
          <Link href={path(`/${notice.id}/edit`)}>
            <PencilLine aria-hidden />
            {t('edit')}
          </Link>
        </Button>
      ) : null}
      {may.archive
        ? step('archive', t('archive'), { variant: 'ghost', tone: 'danger', reason: 'optional' })
        : null}
    </div>
  );
}
