'use client';

import { FlaskConical } from 'lucide-react';
import { useTranslations } from 'next-intl';
import dynamic from 'next/dynamic';
import { useState } from 'react';
import { Button } from '@/design-system/components/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/design-system/components/menu';
import { Skeleton } from '@/design-system/components/states';

/** The fictional accounts and the form controls load only when someone opens the panel. */
const DemoControls = dynamic(
  () => import('./demo-controls').then((module) => module.DemoControls),
  { loading: () => <Skeleton className="h-60" /> },
);

/** Review aid. It is compiled out unless NEXT_PUBLIC_DEMO_TOOLS is "true". */
export function DemoPanel() {
  const t = useTranslations('Demo');
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="secondary"
          aria-label={t('panelTitle')}
          className="border-dashed border-line-strong px-3"
        >
          <FlaskConical aria-hidden />
          <span className="hidden sm:inline">{t('label')}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label={t('panelTitle')}
        className="gap-4 overflow-y-auto p-5"
      >
        <div>
          <p className="font-semibold">{t('panelTitle')}</p>
          <p className="text-caption text-ink-secondary">{t('panelBody')}</p>
        </div>
        <DemoControls />
      </PopoverContent>
    </Popover>
  );
}
