'use client';

import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import { toProblem } from '@/api/problem';
import { resourceOf, type RecordKey } from '@/api/services/records';
import type { Dependency } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { ConfirmDialog, Dialog } from '@/design-system/components/overlay';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { QueryView } from '@/shared/shell/query-view';
import { useDependencies, useRecordStatus, useRemoveRecord } from './queries';

export interface RecordTarget {
  id: string;
  name: string;
  version: number;
  dependents: number;
}

interface RecordDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  resource: RecordKey;
  target: RecordTarget;
  mode: 'uses' | 'archive' | 'remove';
  /** Everything the list knows about the record, shown when someone asks for its details. */
  details?: readonly (readonly [string, ReactNode])[];
}

/**
 * Archiving, deleting and "where is this used" are one question: what depends on
 * this record? The answer is shown before anything can be confirmed.
 */
export function RecordDialog({
  open,
  onOpenChange,
  resource,
  target,
  mode,
  details,
}: RecordDialogProps) {
  const t = useTranslations('Admin.common');
  const common = useTranslations('Common');
  const problems = useTranslations('Problems');
  const status = useRecordStatus(resource);
  const removal = useRemoveRecord(resource);
  const uses = useDependencies(resourceOf[resource], target.id, open && target.dependents > 0);
  const [error, setError] = useState<unknown>(null);
  const { name } = target;

  const blocked =
    mode === 'uses' ||
    (mode === 'remove' && target.dependents > 0) ||
    (mode === 'archive' && uses.data?.some((item) => item.active));

  if (blocked) {
    return (
      <Dialog
        open={open}
        onOpenChange={onOpenChange}
        title={mode === 'uses' ? name : t('inUseTitle', { name })}
        description={
          mode === 'uses' ? undefined : t(mode === 'archive' ? 'inUseArchive' : 'inUseRemove')
        }
        closeLabel={common('close')}
        footer={
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {common('close')}
          </Button>
        }
      >
        {mode === 'uses' && details ? (
          <dl className="mb-6 divide-y divide-line">
            {details.map(([label, value]) => (
              <div key={label} className="grid grid-cols-[9rem_1fr] gap-4 py-2">
                <dt className="text-label text-ink-muted">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {mode === 'uses' ? <h3 className="mb-2 text-lead font-semibold">{t('uses')}</h3> : null}
        {target.dependents === 0 ? (
          <p className="text-ink-secondary">{t('usesNone')}</p>
        ) : (
          <QueryView query={uses} loading={<SkeletonRows rows={3} label={common('loading')} />}>
            {(items) => <UsesList items={items} />}
          </QueryView>
        )}
      </Dialog>
    );
  }

  const confirm = async () => {
    setError(null);
    try {
      if (mode === 'remove') {
        await removal.mutateAsync(target.id);
        toast.success(t('removed', { name }));
      } else {
        const saved = await status.mutateAsync({
          id: target.id,
          status: 'archived',
          version: target.version,
        });
        toast.success(t('archived', { name }), {
          action: {
            label: t('undo'),
            onClick: () =>
              status.mutate(
                {
                  id: target.id,
                  status: resource === 'events' ? 'scheduled' : 'active',
                  version: saved.version,
                },
                { onSuccess: () => toast.success(t('restored', { name })) },
              ),
          },
        });
      }
      onOpenChange(false);
    } catch (cause) {
      setError(cause);
    }
  };

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t(mode === 'remove' ? 'removeNamed' : 'archiveNamed', { name })}
      description={t(mode === 'remove' ? 'removeBody' : 'archiveBody')}
      confirmLabel={t(mode === 'remove' ? 'remove' : 'archive')}
      cancelLabel={common('cancel')}
      tone={mode === 'remove' ? 'danger' : 'primary'}
      loading={status.isPending || removal.isPending || uses.isLoading}
      onConfirm={confirm}
    >
      {error ? <Alert live tone="danger" title={problems(toProblem(error).code)} /> : null}
    </ConfirmDialog>
  );
}

const shown = 8;

/** Groups what uses a record by kind, active ones first. */
function UsesList({ items }: { items: readonly Dependency[] }) {
  const t = useTranslations('Admin');
  const format = useFormat();
  const localized = useLocalized();
  const kinds = [...new Set(items.map((item) => item.resource))];
  return (
    <ul className="grid gap-4">
      {kinds.map((kind) => {
        const own = items
          .filter((item) => item.resource === kind)
          .sort((a, b) => Number(b.active) - Number(a.active));
        return (
          <li key={kind}>
            <h3 className="flex items-baseline gap-2 text-label font-semibold">
              {t(`resources.${kind}`)}
              <span className="font-normal text-ink-muted">{format.number(own.length)}</span>
            </h3>
            <ul className="mt-1 divide-y divide-line rounded-control border border-line">
              {own.slice(0, shown).map((item) => (
                <li key={item.id} className="flex justify-between gap-4 px-3.5 py-2">
                  <span>{localized(item.name)}</span>
                  {item.active ? null : (
                    <span className="shrink-0 text-label text-ink-muted">
                      {t('common.usesInactive')}
                    </span>
                  )}
                </li>
              ))}
              {own.length > shown ? (
                <li className="px-3.5 py-2 text-label text-ink-muted">
                  +{format.number(own.length - shown)}
                </li>
              ) : null}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}
