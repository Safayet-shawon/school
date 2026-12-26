'use client';

import { NextIntlClientProvider, useLocale, useMessages, type Messages } from 'next-intl';
import { useMemo, type ReactNode } from 'react';

/** Adds the words of one area, so pages elsewhere do not have to download them. */
export function MoreMessages({
  messages,
  children,
}: {
  messages: Partial<Messages>;
  children: ReactNode;
}) {
  const base = useMessages();
  const locale = useLocale();
  const all = useMemo(() => ({ ...base, ...messages }), [base, messages]);
  return (
    <NextIntlClientProvider locale={locale} messages={all}>
      {children}
    </NextIntlClientProvider>
  );
}
