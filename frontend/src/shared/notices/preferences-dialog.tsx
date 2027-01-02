'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { communicationsService as service } from '@/api/services/communications';
import { toProblem } from '@/api/problem';
import type { CommunicationPreferences } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Switch } from '@/design-system/components/choice';
import { Dialog } from '@/design-system/components/overlay';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useQueryKeys } from '@/platform/workspace-context';
import { QueryView } from '../shell/query-view';

const channels = ['push', 'sms', 'email'] as const;

/** How somebody wants to hear about notices. The notices themselves can always be read here. */
export function PreferencesDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('Notices');
  const common = useTranslations('Common');
  const keys = useQueryKeys();
  const query = useQuery({
    queryKey: keys.notices.preferences,
    queryFn: ({ signal }) => service.preferences(signal),
    enabled: open,
  });
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('preferences')}
      description={t('preferencesBody')}
      closeLabel={common('close')}
    >
      <QueryView query={query} loading={<SkeletonRows rows={3} label={common('loading')} />}>
        {(data) => <Choices key={data.version} saved={data} onDone={() => onOpenChange(false)} />}
      </QueryView>
    </Dialog>
  );
}

function Choices({ saved, onDone }: { saved: CommunicationPreferences; onDone: () => void }) {
  const t = useTranslations('Notices');
  const problems = useTranslations('Problems');
  const client = useQueryClient();
  const keys = useQueryKeys();
  const [choice, setChoice] = useState(saved);
  const save = useMutation({
    mutationFn: service.savePreferences,
    onSuccess: (result) => {
      client.setQueryData(keys.notices.preferences, result);
      toast.success(t('preferencesSaved'));
      onDone();
    },
  });
  return (
    <div className="grid gap-2">
      {save.error ? (
        <Alert live tone="danger" title={problems(toProblem(save.error).code)} />
      ) : null}
      {channels.map((channel) => (
        <Switch
          key={channel}
          label={t(`channel_${channel}`)}
          checked={choice[channel]}
          onCheckedChange={(on) => setChoice({ ...choice, [channel]: on })}
        />
      ))}
      <p className="text-caption text-ink-muted">{t('preferencesHint')}</p>
      <Button className="mt-2" loading={save.isPending} onClick={() => save.mutate(choice)}>
        {t('savePreferences')}
      </Button>
    </div>
  );
}
