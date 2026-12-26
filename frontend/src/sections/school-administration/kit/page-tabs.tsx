'use client';

import { useSearchParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/design-system/components/tabs';

interface PageTabsProps {
  label: string;
  tabs: readonly { value: string; label: string; content: ReactNode }[];
}

/** Lists that belong to one page. The address keeps the open one, so it can be linked to. */
export function PageTabs({ label, tabs }: PageTabsProps) {
  const asked = useSearchParams().get('tab');
  const [value, setValue] = useState(
    tabs.some((tab) => tab.value === asked) ? asked! : tabs[0]!.value,
  );
  return (
    <Tabs
      value={value}
      onValueChange={(next) => {
        setValue(next);
        const address = new URL(window.location.href);
        address.searchParams.set('tab', next);
        window.history.replaceState(window.history.state, '', address);
      }}
    >
      <TabsList aria-label={label} className="mb-4">
        {tabs.map((tab) => (
          <TabsTrigger key={tab.value} value={tab.value}>
            {tab.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {tabs.map((tab) => (
        <TabsContent key={tab.value} value={tab.value}>
          {tab.content}
        </TabsContent>
      ))}
    </Tabs>
  );
}
