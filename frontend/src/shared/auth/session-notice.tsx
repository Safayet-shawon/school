import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Text } from '@/design-system/components/typography';

interface SessionNoticeProps {
  icon: LucideIcon;
  title: string;
  body: string;
  children: ReactNode;
}

export function SessionNotice({ icon: Icon, title, body, children }: SessionNoticeProps) {
  return (
    <div className="animate-page-in">
      <Icon className="mb-4 size-10 text-ink-secondary" strokeWidth={1.75} aria-hidden />
      <Text as="h1" variant="title">
        {title}
      </Text>
      <Text tone="secondary" className="mt-1">
        {body}
      </Text>
      <div className="mt-6 grid gap-2">{children}</div>
    </div>
  );
}
