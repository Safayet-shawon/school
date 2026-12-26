'use client';

import { NextIntlClientProvider, useLocale, useMessages } from 'next-intl';
import { useMemo, type ReactNode } from 'react';
import type administration from '../../../../messages/administration/en.json';

/** Adds the words of the administration screens, so no other page has to download them. */
export function AdminMessages({
  messages,
  children,
}: {
  messages: typeof administration;
  children: ReactNode;
}) {
  const base = useMessages();
  const locale = useLocale();
  const all = useMemo(() => ({ ...base, Admin: messages }), [base, messages]);
  return (
    <NextIntlClientProvider locale={locale} messages={all}>
      {children}
    </NextIntlClientProvider>
  );
}
