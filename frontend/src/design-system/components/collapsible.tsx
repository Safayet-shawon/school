'use client';

import { ChevronDown } from 'lucide-react';
import { Collapsible as Primitive } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn';

interface DisclosureProps {
  title: ReactNode;
  children: ReactNode;
  defaultOpen?: boolean;
  className?: string;
  triggerClassName?: string;
}

export function Disclosure({
  title,
  children,
  defaultOpen,
  className,
  triggerClassName,
}: DisclosureProps) {
  return (
    <Primitive.Root defaultOpen={defaultOpen} className={className}>
      <Primitive.Trigger
        className={cn(
          'group flex min-h-11 w-full items-center justify-between gap-3 rounded-control text-left font-semibold',
          triggerClassName,
        )}
      >
        {title}
        <ChevronDown
          className="size-4.5 shrink-0 text-ink-muted transition-transform duration-(--dur-base) group-data-[state=open]:rotate-180"
          aria-hidden
        />
      </Primitive.Trigger>
      <Primitive.Content className="overflow-hidden data-[state=closed]:animate-collapse data-[state=open]:animate-expand">
        {children}
      </Primitive.Content>
    </Primitive.Root>
  );
}
