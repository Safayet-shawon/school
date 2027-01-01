'use client';

import {
  Ban,
  Check,
  CircleAlert,
  CircleCheck,
  CircleHelp,
  ClipboardCheck,
  Flag,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import * as z from 'zod/mini';
import { assetsService as service, type AssetLineQuery } from '@/api/services/assets';
import type {
  AssetFinding,
  AssetResolution,
  AssetVerification,
  AssetVerificationLine,
} from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useCanAnywhere } from '@/platform/workspace-context';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { BackLink, Figure, Figures } from '@/shared/finance/parts';
import { RadioField, TextAreaField } from '@/shared/forms/fields';
import { optionalText, text } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import { PageHeader } from '@/shared/records/page-header';
import { useUrlList } from '@/shared/records/use-url-list';
import { QueryView } from '@/shared/shell/query-view';
import {
  AssetName,
  CheckBadge,
  ListCard,
  LoadingCard,
  Step,
  useAssetPath,
  usePlaceName,
} from './parts';
import { useCheck, useCheckLines } from './queries';
import { useCheckScope } from './verifications-page';
import { lineKeys } from './views';

export function VerificationPage({ verificationId }: { verificationId: string }) {
  const t = useTranslations('Assets.check');
  const path = useAssetPath();
  return (
    <>
      <BackLink href={path('/verifications')}>{t('back')}</BackLink>
      <QueryView query={useCheck(verificationId)} loading={<LoadingCard />} page>
        {(check) => <Detail check={check} />}
      </QueryView>
    </>
  );
}

const findings = {
  found: { tone: 'success', icon: CircleCheck },
  missing: { tone: 'danger', icon: CircleHelp },
  damaged: { tone: 'warning', icon: CircleAlert },
} as const;

const shows = ['waiting', 'found', 'missing', 'damaged', 'unresolved'] as const;

function Detail({ check }: { check: AssetVerification }) {
  const t = useTranslations('Assets.check');
  const format = useFormat();
  const scope = useCheckScope();
  const can = useCanAnywhere();
  const path = useAssetPath();
  const list = useUrlList(lineKeys);
  const lines = useCheckLines(check.id, list.query as AssetLineQuery);
  const verifies = can('assets.verify');
  const running = check.status === 'open';
  const here = path(`/verifications/${check.id}`);
  return (
    <>
      <PageHeader
        title={check.title}
        description={`${check.number} · ${scope(check)}`}
        action={<CheckBadge status={check.status} />}
      />
      <div className="grid gap-6">
        <Figures>
          <Figure label={t('expected')} value={format.number(check.expected)} href={here} />
          {(['waiting', 'found', 'missing', 'damaged'] as const).map((key) => (
            <Figure
              key={key}
              label={t(key)}
              value={format.number(check[key])}
              href={`${here}?show=${key}`}
            />
          ))}
        </Figures>
        {check.status === 'review' ? (
          <p role="status">
            {t('review', { count: check.unresolved })} {t('reviewBody')}
          </p>
        ) : null}
        {check.cancelReason ? <p className="wrap-anywhere">{check.cancelReason}</p> : null}
        {verifies && running ? (
          <div className="grid gap-2 sm:flex sm:flex-wrap">
            {check.waiting === 0 ? (
              <Step
                label={t('finish')}
                about={check.number}
                icon={<Flag aria-hidden />}
                title={`${t('finish')}: ${check.number}`}
                description={t('finishBody')}
                facts={[check.id, check.version, 'finish']}
                send={(_, submissionKey) =>
                  service.finishCheck(check.id, { version: check.version, submissionKey })
                }
                done={t('finished')}
              />
            ) : null}
            <Step
              label={t('cancel')}
              about={check.number}
              icon={<Ban aria-hidden />}
              variant="secondary"
              tone="danger"
              title={`${t('cancel')}: ${check.number}`}
              description={t('cancelBody')}
              reason="required"
              facts={[check.id, check.version, 'cancel']}
              send={(reason, submissionKey) =>
                service.cancelCheck(check.id, { version: check.version, submissionKey, reason })
              }
              done={t('cancelled')}
            />
          </div>
        ) : null}
        <ListCard
          title={t('list')}
          list={list}
          query={lines}
          search={t('search')}
          filters={[
            {
              key: 'show',
              label: t('show'),
              all: t('showAll'),
              options: shows.map((value) => ({ value, label: t(value) })),
            },
          ]}
          empty={{ icon: ClipboardCheck, title: t('listNone'), body: t('startBody') }}
          getKey={(row) => row.asset.id}
          entry={(line) => (
            <Line
              line={line}
              checkId={check.id}
              marks={verifies && running}
              settles={check.status === 'review' && can('assets.manage')}
            />
          )}
        />
      </div>
    </>
  );
}

function Line({
  line,
  checkId,
  marks,
  settles,
}: {
  line: AssetVerificationLine;
  checkId: string;
  marks: boolean;
  settles: boolean;
}) {
  const t = useTranslations('Assets.check');
  const localized = useLocalized();
  const placeName = usePlaceName();
  const refusal = useRefusal('Assets.errors');
  const keyFor = useSubmissionKey();
  const [open, setOpen] = useState<'mark' | 'settle' | null>(null);
  const { asset, finding, resolution } = line;
  const unresolved = finding !== null && finding !== 'found' && resolution === null;
  // Most assets are where they should be, so that answer takes one touch and no form.
  const found = useChange(() => {
    const body = {
      version: line.version,
      assetId: asset.id,
      finding: 'found' as const,
      note: '',
    };
    return service.mark(checkId, { ...body, submissionKey: keyFor(body) });
  });
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0 flex-1 basis-64">
        <AssetName asset={asset} />
        <p className="text-label text-ink-secondary">
          {t('shouldBe', { place: placeName(line.expectedPlace) })}
          {line.expectedCustodian
            ? ` · ${t('with', { name: localized(line.expectedCustodian) })}`
            : ''}
        </p>
        {line.note ? <p className="text-label wrap-anywhere">{line.note}</p> : null}
        {resolution ? (
          <p className="text-label wrap-anywhere">
            {t(`resolutions.${resolution}`)}
            {line.resolutionNote ? ` · ${line.resolutionNote}` : ''}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {finding ? <Badge {...findings[finding]}>{t(finding)}</Badge> : null}
        {marks && finding === null ? (
          <Button
            loading={found.isPending}
            onClick={() =>
              found.mutate(undefined, {
                onSuccess: () => toast.success(t('marked', { tag: asset.tag })),
                onError: (error) => toast.error(refusal(error) ?? ''),
              })
            }
          >
            <Check aria-hidden />
            {t('markFound')}
            <span className="sr-only">: {asset.tag}</span>
          </Button>
        ) : null}
        {marks ? (
          <Button variant="secondary" onClick={() => setOpen('mark')}>
            {t(finding ? 'change' : 'markOther')}
            <span className="sr-only">: {asset.tag}</span>
          </Button>
        ) : null}
        {settles && unresolved ? (
          <Button onClick={() => setOpen('settle')}>
            {t('settle')}
            <span className="sr-only">: {asset.tag}</span>
          </Button>
        ) : null}
      </div>
      {open === 'mark' ? (
        <MarkForm line={line} checkId={checkId} onClose={() => setOpen(null)} />
      ) : null}
      {open === 'settle' ? (
        <SettleForm line={line} checkId={checkId} onClose={() => setOpen(null)} />
      ) : null}
    </div>
  );
}

interface LineFormProps {
  line: AssetVerificationLine;
  checkId: string;
  onClose: () => void;
}
interface MarkValues {
  finding: AssetFinding;
  note: string;
}

function MarkForm({ line, checkId, onClose }: LineFormProps) {
  const t = useTranslations('Assets');
  const keyFor = useSubmissionKey();
  const options = ['found', 'missing', 'damaged'] as const;
  const save = useChange((values: MarkValues) => {
    const body = { ...values, version: line.version, assetId: line.asset.id };
    return service.mark(checkId, { ...body, submissionKey: keyFor(body) });
  });
  return (
    <FormDrawer<MarkValues>
      open
      onOpenChange={onClose}
      title={t('check.markTitle', { tag: line.asset.tag })}
      schema={z.object({ finding: z.enum(options), note: optionalText(500) }).check(
        z.refine((value) => value.finding !== 'damaged' || value.note.trim() !== '', {
          error: 'required',
          path: ['note'],
        }),
      )}
      values={{ finding: line.finding ?? 'missing', note: line.note }}
      onSubmit={async (values) => {
        await save.mutateAsync(values);
        toast.success(t('check.marked', { tag: line.asset.tag }));
      }}
    >
      <RadioField
        name="finding"
        label={t('check.finding')}
        required
        options={options.map((value) => ({ value, label: t(`check.${value}`) }))}
      />
      <TextAreaField name="note" label={t('common.note')} hint={t('check.noteHint')} most={500} />
    </FormDrawer>
  );
}

interface SettleValues {
  resolution: AssetResolution;
  note: string;
}

function SettleForm({ line, checkId, onClose }: LineFormProps) {
  const t = useTranslations('Assets');
  const keyFor = useSubmissionKey();
  const options: readonly AssetResolution[] =
    line.finding === 'missing' ? ['located', 'confirm_missing'] : ['confirm_damaged', 'no_damage'];
  const save = useChange((values: SettleValues) => {
    const body = { ...values, version: line.version, assetId: line.asset.id };
    return service.settle(checkId, { ...body, submissionKey: keyFor(body) });
  });
  return (
    <FormDrawer<SettleValues>
      open
      onOpenChange={onClose}
      title={t('check.settleTitle', { tag: line.asset.tag })}
      submitLabel={t('check.settle')}
      schema={z.object({
        resolution: z.enum(['confirm_missing', 'located', 'confirm_damaged', 'no_damage']),
        note: text(500),
      })}
      values={{ resolution: options[0]!, note: '' }}
      onSubmit={async (values) => {
        await save.mutateAsync(values);
        toast.success(t('check.settled', { tag: line.asset.tag }));
      }}
    >
      <RadioField
        name="resolution"
        label={t('check.resolution')}
        required
        options={options.map((value) => ({
          value,
          label: t(`check.resolutions.${value}`),
          hint: t(`check.resolutionHints.${value}`),
        }))}
      />
      <TextAreaField name="note" label={t('common.note')} required most={500} />
    </FormDrawer>
  );
}
