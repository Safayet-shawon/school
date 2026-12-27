'use client';

import { NextIntlClientProvider, useLocale, useMessages, type Messages } from 'next-intl';
import { useMemo, type ReactNode } from 'react';

/** Some of the groups of an area may be enough for a page. */
type Some = { [Area in keyof Messages]?: Partial<Messages[Area]> };

/** Adds the words of one area, so pages elsewhere do not have to download them. */
export function MoreMessages({ messages, children }: { messages: Some; children: ReactNode }) {
  const base = useMessages();
  const locale = useLocale();
  const all = useMemo(() => ({ ...base, ...messages }) as Messages, [base, messages]);
  return (
    <NextIntlClientProvider locale={locale} messages={all}>
      {children}
    </NextIntlClientProvider>
  );
}
