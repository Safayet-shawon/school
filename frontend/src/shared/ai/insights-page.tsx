'use client';

import { ChartNoAxesCombined } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { AiInsight, AiInsights, AiOptions } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Card, CardHeader } from '@/design-system/components/card';
import { Field } from '@/design-system/components/field';
import { Select } from '@/design-system/components/select';
import { SkeletonRows, StateMessage } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { useDates } from '@/shared/forms/use-dates';
import { PageHeader } from '@/shared/records/page-header';
import { QueryView } from '@/shared/shell/query-view';
import { Bars, DemoNotice, Figures, Sources, useFigure } from './parts';
import { lastWeeks, periodError, PeriodFields } from './period';
import { useAiInsights, useAiOptions } from './queries';

const wholeClass = '*';

/** What the records of a class say, by rules anybody can read. Nobody is named or ranked here. */
export function InsightsPage() {
  const t = useTranslations('Ai.insights');
  const common = useTranslations('Common');
  const options = useAiOptions();
  return (
    <>
      <PageHeader title={t('title')} description={t('about')} />
      <DemoNotice rules />
      <QueryView query={options} loading={<SkeletonRows rows={5} label={common('loading')} />}>
        {(data) =>
          data.insights.length > 0 ? (
            <Insights options={data} />
          ) : (
            <StateMessage
              icon={ChartNoAxesCombined}
              title={t('noClass')}
              description={t('noClassBody')}
            />
          )
        }
      </QueryView>
    </>
  );
}

function Insights({ options }: { options: AiOptions }) {
  const t = useTranslations('Ai.insights');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const { insights: classes, today } = options;
  /** A teacher of one subject sees that subject. Only whoever follows the class sees all of it. */
  const firstSubject = (place: (typeof classes)[number]) =>
    place.whole ? wholeClass : (place.subjects[0]?.id ?? wholeClass);
  const [choice, setChoice] = useState(() => ({
    sectionId: classes[0]!.section.id,
    subjectId: firstSubject(classes[0]!),
    period: lastWeeks(today),
  }));
  const place = classes.find(({ section }) => section.id === choice.sectionId) ?? classes[0]!;
  const error = periodError(choice.period, today);
  const query = useAiInsights(
    error
      ? null
      : {
          sectionId: place.section.id,
          ...choice.period,
          ...(choice.subjectId === wholeClass ? {} : { subjectId: choice.subjectId }),
        },
  );
  return (
    <>
      <Card className="mb-4 grid gap-4 p-4 sm:grid-cols-2 md:p-6 xl:grid-cols-4">
        <Field label={t('section')}>
          <Select
            options={classes.map(({ section }) => ({
              value: section.id,
              label: localized(section.name),
            }))}
            value={place.section.id}
            onValueChange={(sectionId) =>
              setChoice((now) => ({
                ...now,
                sectionId,
                subjectId: firstSubject(classes.find(({ section }) => section.id === sectionId)!),
              }))
            }
          />
        </Field>
        <Field label={t('subject')}>
          <Select
            options={[
              ...(place.whole ? [{ value: wholeClass, label: t('wholeClass') }] : []),
              ...place.subjects.map(({ id, name }) => ({ value: id, label: localized(name) })),
            ]}
            value={choice.subjectId}
            onValueChange={(subjectId) => setChoice((now) => ({ ...now, subjectId }))}
          />
        </Field>
        <PeriodFields
          value={choice.period}
          today={today}
          error={error}
          onChange={(period) => setChoice((now) => ({ ...now, period }))}
        />
      </Card>
      {error ? null : (
        <QueryView query={query} loading={<SkeletonRows rows={5} label={common('loading')} />}>
          {(data) => <Found data={data} />}
        </QueryView>
      )}
    </>
  );
}

const tones = { attention: 'warning', steady: 'neutral', positive: 'success' } as const;

function Found({ data }: { data: AiInsights }) {
  const t = useTranslations('Ai.insights');
  const held = data.trend.filter(({ percent }) => percent !== null);
  if (data.insights.length === 0 && held.length === 0 && data.subjects.length === 0) {
    return (
      <Card>
        <StateMessage icon={ChartNoAxesCombined} title={t('none')} description={t('noneBody')} />
      </Card>
    );
  }
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_24rem] xl:items-start">
      <ul className="grid min-w-0 gap-4">
        {data.insights.map((insight) => (
          <li key={insight.id}>
            <InsightCard insight={insight} />
          </li>
        ))}
        {data.insights.length === 0 ? (
          <li>
            <Card className="p-5 text-ink-secondary">{t('nothingFound')}</Card>
          </li>
        ) : null}
      </ul>
      <div className="grid min-w-0 gap-4">
        {held.length > 0 ? (
          <Card>
            <CardHeader title={t('trend')} description={t('trendBody')} />
            <Trend days={data.trend} />
          </Card>
        ) : null}
        {data.subjects.length > 0 ? (
          <Card>
            <CardHeader title={t('subjects')} description={t('subjectsBody')} />
            <div className="px-4 pb-5 md:px-6">
              <Bars
                label={t('subjects')}
                unit="percent"
                rows={data.subjects.map(({ subject, percent }) => ({
                  label: subject.name,
                  value: percent,
                }))}
              />
            </div>
          </Card>
        ) : null}
      </div>
    </div>
  );
}

function InsightCard({ insight }: { insight: AiInsight }) {
  const t = useTranslations('Ai.insights');
  const localized = useLocalized();
  const dates = useDates();
  return (
    <Card className="grid gap-4 p-4 md:p-6">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h2 className="text-heading font-semibold">{localized(insight.title)}</h2>
          <Badge tone={tones[insight.tone]}>{t(`tone.${insight.tone}`)}</Badge>
        </div>
        <p className="text-label text-ink-secondary">{dates.range(insight.from, insight.to)}</p>
      </div>
      <p className="max-w-[70ch]">{localized(insight.explanation)}</p>
      <Figures figures={insight.figures} />
      <div className="grid gap-2 border-t border-line pt-3">
        <Sources sources={insight.sources} />
        <p className="text-label text-ink-secondary">
          <span className="font-semibold">{t('rule')}</span> {t(`rules.${insight.rule}`)}
        </p>
      </div>
    </Card>
  );
}

/** One bar for each school day. The same numbers stand in the table below for everybody. */
function Trend({ days }: { days: AiInsights['trend'] }) {
  const t = useTranslations('Ai.insights');
  const dates = useDates();
  const words = useFigure();
  const held = days.filter((day): day is { date: string; percent: number } => day.percent !== null);
  return (
    <div className="px-4 pb-5 md:px-6">
      <div aria-hidden className="flex h-28 items-end gap-px border-b border-line">
        {held.map(({ date, percent }) => (
          <span
            key={date}
            className="rounded-t-sm min-w-0 flex-1 bg-primary"
            style={{ height: `${Math.max(1, percent)}%` }}
          />
        ))}
      </div>
      <p aria-hidden className="mt-1 flex justify-between text-label text-ink-secondary">
        <span>{dates.date(held[0]!.date)}</span>
        <span>{dates.date(held.at(-1)!.date)}</span>
      </p>
      <details className="mt-2">
        <summary className="cursor-pointer py-2 text-label font-semibold text-primary">
          {t('asTable')}
        </summary>
        <div className="max-h-72 overflow-y-auto">
          <table className="w-full text-label">
            <caption className="sr-only">{t('trend')}</caption>
            <thead>
              <tr className="text-left">
                <th scope="col" className="py-1 font-semibold">
                  {t('day')}
                </th>
                <th scope="col" className="py-1 text-right font-semibold">
                  {t('present')}
                </th>
              </tr>
            </thead>
            <tbody>
              {held.map(({ date, percent }) => (
                <tr key={date} className="border-t border-line">
                  <td className="py-1">{dates.date(date)}</td>
                  <td className="py-1 text-right tabular-nums">
                    {words({ value: percent, unit: 'percent' })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
