import type { ReactNode } from 'react';
import { Text } from '@/design-system/components/typography';

interface PageHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
}

export function PageHeader({ title, description, action }: PageHeaderProps) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <Text as="h1" variant="title">
          {title}
        </Text>
        {description ? (
          <Text tone="secondary" className="max-w-2xl">
            {description}
          </Text>
        ) : null}
      </div>
      {action ? <div className="flex flex-wrap gap-2 max-sm:w-full">{action}</div> : null}
    </div>
  );
}
