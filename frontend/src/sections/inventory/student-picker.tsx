'use client';

import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { StoreStudent } from '@/api/types';
import { IconButton } from '@/design-system/components/button';
import { Field } from '@/design-system/components/field';
import { Input } from '@/design-system/components/input';
import { useLocalized } from '@/i18n/localized';
import { useSettled } from '@/shared/records/use-settled';
import { useStoreStudents } from './queries';

/** A student of the school, found by name or ID, or anybody else with or without a name. */
export function StudentPicker({
  student,
  onStudent,
  customer,
  onCustomer,
}: {
  student: StoreStudent | null;
  onStudent: (student: StoreStudent | null) => void;
  customer: string;
  onCustomer: (name: string) => void;
}) {
  const t = useTranslations('Inventory.sell');
  const localized = useLocalized();
  const [typed, setTyped] = useState('');
  const q = useSettled(typed.trim());
  const query = useStoreStudents(q);
  const found = q.length >= 2 ? (query.data?.items ?? []) : [];
  if (student) {
    return (
      <div className="flex items-start justify-between gap-2 rounded-control bg-primary-soft p-3">
        <div>
          <p className="text-label text-ink-secondary">{t('forStudent')}</p>
          <p className="font-semibold">{localized(student.name)}</p>
          <p className="text-label text-ink-secondary">
            {student.institutionalId}
            {student.section ? ` · ${localized(student.section)}` : ''}
          </p>
        </div>
        <IconButton label={t('noStudent')} onClick={() => onStudent(null)}>
          <X aria-hidden />
        </IconButton>
      </div>
    );
  }
  const choose = (row: StoreStudent) => {
    onStudent(row);
    setTyped('');
  };
  return (
    <div className="grid gap-3">
      <div>
        <Field label={t('student')} hint={t('studentHint')}>
          <Input
            value={typed}
            autoComplete="off"
            onChange={(event) => setTyped(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return;
              event.preventDefault();
              if (found[0] && typed.trim() === q) choose(found[0]);
            }}
          />
        </Field>
        <div role="status" className="text-label text-ink-secondary">
          {q.length >= 2 && query.isSuccess && found.length === 0 ? (
            <p className="pt-2">{t('nobody')}</p>
          ) : null}
        </div>
        {found.length > 0 ? (
          <ul
            aria-label={t('student')}
            className="mt-2 divide-y divide-line rounded-control border border-line"
          >
            {found.map((row) => (
              <li key={row.id}>
                <button
                  type="button"
                  onClick={() => choose(row)}
                  className="min-h-12 w-full px-3 py-2 text-left transition-colors hover:bg-primary-soft"
                >
                  <span className="block font-semibold">{localized(row.name)}</span>
                  <span className="block text-caption text-ink-secondary">
                    {row.institutionalId}
                    {row.section ? ` · ${localized(row.section)}` : ''}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <Field label={t('customer')} hint={t('customerHint')}>
        <Input
          value={customer}
          maxLength={120}
          onChange={(event) => onCustomer(event.target.value)}
        />
      </Field>
    </div>
  );
}
