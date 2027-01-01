'use client';

import { HeartHandshake } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { AiOptions, AiSupport } from '@/api/types';
import { Card } from '@/design-system/components/card';
import { Field } from '@/design-system/components/field';
import { Select } from '@/design-system/components/select';
import { Alert, SkeletonRows, StateMessage } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { DemoNotice, Sources } from './parts';
import { lastWeeks, periodError, PeriodFields } from './period';
import { useAiOptions, useAiSupport } from './queries';

/** Ideas for how to help, each with the records behind it. This page changes nothing at all. */
export function SupportPage() {
  const t = useTranslations('Ai.support');
  const common = useTranslations('Common');
  const options = useAiOptions();
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      <DemoNotice rules />
      <QueryView query={options} loading={<SkeletonRows rows={5} label={common('loading')} />}>
        {(data) =>
          data.support.length > 0 ? (
            <Support options={data} />
          ) : (
            <StateMessage
              icon={HeartHandshake}
              title={t('noClass')}
              description={t('noClassBody')}
            />
          )
        }
      </QueryView>
    </>
  );
}

function Support({ options }: { options: AiOptions }) {
  const t = useTranslations('Ai.support');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const { support: classes, today } = options;
  const [sectionId, setSectionId] = useState(classes[0]!.id);
  const [period, setPeriod] = useState(() => lastWeeks(today));
  const error = periodError(period, today);
  const query = useAiSupport(error ? null : { sectionId, ...period });
  return (
    <>
      <Alert tone="info" title={t('decide')} className="mb-4">
        {t('decideBody')}
      </Alert>
      <Card className="mb-4 grid gap-4 p-4 sm:grid-cols-3 md:p-6">
        <Field label={t('section')}>
          <Select
            options={classes.map(({ id, name }) => ({ value: id, label: localized(name) }))}
            value={sectionId}
            onValueChange={setSectionId}
          />
        </Field>
        <PeriodFields value={period} today={today} error={error} onChange={setPeriod} />
      </Card>
      {error ? null : (
        <QueryView query={query} loading={<SkeletonRows rows={5} label={common('loading')} />}>
          {(data) => <Students data={data} />}
        </QueryView>
      )}
    </>
  );
}

function Students({ data }: { data: AiSupport }) {
  const t = useTranslations('Ai.support');
  const localized = useLocalized();
  const format = useFormat();
  if (data.students.length === 0) {
    return (
      <Card>
        <StateMessage icon={HeartHandshake} title={t('none')} description={t('noneBody')} />
      </Card>
    );
  }
  return (
    <ul className="grid gap-4">
      {data.students.map(({ student, suggestions }) => (
        <li key={student.id}>
          <Card>
            <h2 className="border-b border-line px-4 py-3 font-semibold md:px-6">
              {localized(student.name)}{' '}
              <span className="font-normal text-ink-secondary">
                {t('roll', { roll: format.number(student.roll) })}
              </span>
            </h2>
            <ul className="divide-y divide-line">
              {suggestions.map((row) => (
                <li
                  key={row.rule}
                  className="grid gap-3 px-4 py-4 md:px-6 lg:grid-cols-[minmax(0,1fr)_16rem] lg:gap-8"
                >
                  <div>
                    <h3 className="font-semibold">{localized(row.title)}</h3>
                    <p className="max-w-[70ch]">{localized(row.suggestion)}</p>
                    <p className="mt-1 text-label text-ink-secondary">{localized(row.evidence)}</p>
                  </div>
                  <Sources sources={row.sources} />
                </li>
              ))}
            </ul>
          </Card>
        </li>
      ))}
    </ul>
  );
}
