'use client';

import { ArrowRightLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ComponentMark, MarksRegister } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Button } from '@/design-system/components/button';
import { DataTable, type Column } from '@/design-system/components/data-table';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { ExamBadge } from './badges';

type Entry = MarksRegister['entries'][number];

/** One mark in words: a number, absent, exempt or not entered. Never an empty place. */
export function useMarkText() {
  const t = useTranslations('Examinations.marks.state');
  const format = useFormat();
  return ({ state, marks }: Pick<ComponentMark, 'state' | 'marks'>) =>
    state === 'present' && marks !== null
      ? format.number(marks)
      : t(state === 'present' ? 'not_entered' : state);
}

/** The marks as they count now. A mark that was changed still shows what was handed in. */
export function MarksSheet({
  register,
  propose,
}: {
  register: MarksRegister;
  /** Opens the form for a change of one mark. Left out for people who may not propose one. */
  propose?: (entry: Entry) => void;
}) {
  const t = useTranslations('Examinations.marks');
  const localized = useLocalized();
  const format = useFormat();
  const mark = useMarkText();
  const columns: Column<Entry>[] = [
    {
      key: 'student',
      header: t('student'),
      role: 'lead',
      cell: ({ student }) => (
        <>
          <span className="block font-semibold">
            {format.number(student.roll)}. {localized(student.name)}
          </span>
          <span className="block text-caption text-ink-muted">{student.institutionalId}</span>
        </>
      ),
    },
    ...register.components.map((component): Column<Entry> => ({
      key: component.id,
      header: `${localized(component.name)} (${format.number(component.maxMarks)})`,
      align: 'end',
      cell: (entry) => {
        const now = entry.components.find((item) => item.componentId === component.id)!;
        const then = entry.submitted.find((item) => item.componentId === component.id);
        const changed = then && (then.state !== now.state || then.marks !== now.marks);
        return (
          <span>
            <span className={now.state === 'present' ? 'font-semibold' : 'text-ink-secondary'}>
              {mark(now)}
            </span>
            {changed ? (
              <span className="block text-caption text-ink-muted">
                {t('handedInAs', { mark: mark(then) })}
              </span>
            ) : null}
          </span>
        );
      },
    })),
    {
      key: 'total',
      header: t('total'),
      align: 'end',
      cell: ({ result }) =>
        result.total === null
          ? '—'
          : t('ofTotal', {
              total: format.number(result.total),
              max: format.number(result.maxTotal),
            }),
    },
    {
      key: 'grade',
      header: t('grade'),
      cell: ({ result }) =>
        result.status === 'exempt' ? (
          <Badge>{t('state.exempt')}</Badge>
        ) : result.status === 'incomplete' ? (
          <ExamBadge kind="resultStatus" value="incomplete" />
        ) : (
          <span className="inline-flex items-center gap-2">
            <span className="font-semibold">{result.grade}</span>
            <ExamBadge kind="resultStatus" value={result.status} />
          </span>
        ),
    },
    ...(propose
      ? [
          {
            key: 'change',
            header: t('change'),
            role: 'action' as const,
            align: 'end' as const,
            cell: (entry: Entry) => (
              <Button variant="secondary" size="sm" onClick={() => propose(entry)}>
                <ArrowRightLeft aria-hidden />
                {t('propose')}
                <span className="sr-only">: {localized(entry.student.name)}</span>
              </Button>
            ),
          },
        ]
      : []),
  ];
  return (
    <DataTable
      caption={t('table')}
      columns={columns}
      rows={register.entries}
      getKey={(entry) => entry.student.id}
      long
    />
  );
}
