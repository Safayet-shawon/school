'use client';

import { Award } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { Enrollment, OwnRecord } from '@/api/types';
import { Avatar } from '@/design-system/components/avatar';
import { Badge } from '@/design-system/components/badge';
import { Card, CardHeader } from '@/design-system/components/card';
import { Alert, SkeletonRows } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { Facts } from '../forms/facts';
import { useDates } from '../forms/use-dates';
import { usePlaceText } from './use-place-text';
import { useRecordWords } from './use-record-words';

export function OwnRecordSkeleton() {
  const common = useTranslations('Common');
  return (
    <Card>
      <SkeletonRows rows={6} label={common('loading')} />
    </Card>
  );
}

const isOpen = ({ status }: Enrollment) => status === 'active' || status === 'upcoming';

/** A record as the student or a linked guardian reads it. Nothing here can be changed. */
export function OwnRecordView({ record }: { record: OwnRecord }) {
  const t = useTranslations('Own');
  const records = useTranslations('Records');
  const words = useRecordWords();
  const localized = useLocalized();
  const dates = useDates();
  const open = record.enrollments.filter(isOpen).toReversed();
  const earlier = record.enrollments.filter((row) => !isOpen(row));
  const name = localized(record.name);
  return (
    <>
      <header className="mb-5 flex flex-wrap items-center gap-4">
        <Avatar name={name} size="lg" />
        <div className="min-w-0 flex-1">
          <h1 className="text-title font-semibold">{name}</h1>
          <p className="text-ink-secondary">
            {records('studentId')}: {record.institutionalId}
          </p>
          <p className="text-label text-ink-muted">
            {records('dateOfBirth')}: {dates.date(record.dateOfBirth)}
          </p>
          {record.relationship ? (
            <p className="text-label text-ink-muted">
              {t('yourRelationship', { relationship: words.relationship(record.relationship) })}
            </p>
          ) : null}
        </div>
        {record.status === 'active' ? null : <Badge>{t(`left_${record.status}`)}</Badge>}
      </header>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="grid gap-4">
          {open.map((row) => (
            <Current key={row.id} enrollment={row} />
          ))}
          {open.length === 0 ? (
            <Card>
              <CardHeader title={t('now')} description={t('none')} />
            </Card>
          ) : null}
          {earlier.length > 0 ? <Earlier rows={earlier} /> : null}
        </div>
        <div className="grid gap-4">
          <Achievements rows={record.achievements} />
          {record.relationship ? null : <Guardians rows={record.guardians} />}
          <Alert tone="info" title={t('wrong')}>
            {t('wrongBody')}
          </Alert>
        </div>
      </div>
    </>
  );
}

function Current({ enrollment }: { enrollment: Enrollment }) {
  const t = useTranslations('Own');
  const records = useTranslations('Records');
  const localized = useLocalized();
  const format = useFormat();
  const place = usePlaceText();
  const { placement, roll, status } = enrollment;
  return (
    <Card>
      <CardHeader title={t(status === 'upcoming' ? 'next' : 'now')} />
      <div className="px-4 pb-4 md:px-6">
        <Facts
          items={[
            [records('year'), localized(placement.year.name)],
            [records('class'), place.class(placement)],
            [records('shift'), place.where(placement)],
            [records('roll'), format.number(roll)],
          ]}
        />
      </div>
    </Card>
  );
}

function Earlier({ rows }: { rows: readonly Enrollment[] }) {
  const t = useTranslations('Own');
  const records = useTranslations('Records');
  const localized = useLocalized();
  const format = useFormat();
  const place = usePlaceText();
  return (
    <Card>
      <CardHeader title={t('earlier')} />
      <ul className="divide-y divide-line px-4 pb-3 md:px-6">
        {rows.map((row) => (
          <li key={row.id} className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-2.5">
            <div>
              <p className="font-semibold">{localized(row.placement.year.name)}</p>
              <p className="text-label text-ink-secondary">
                {place.class(row.placement)},{' '}
                {records('rollNamed', { roll: format.number(row.roll) })}
              </p>
            </div>
            <span className="text-label text-ink-muted">{t(`status_${row.status}`)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Achievements({ rows }: { rows: OwnRecord['achievements'] }) {
  const t = useTranslations('Own');
  const localized = useLocalized();
  const dates = useDates();
  return (
    <Card>
      <CardHeader
        title={t('achievements')}
        description={rows.length === 0 ? t('noAchievements') : undefined}
      />
      {rows.length > 0 ? (
        <ul className="grid gap-3 px-4 pb-5 md:px-6">
          {rows.map((row) => (
            <li key={row.id} className="flex items-start gap-3">
              <Award className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
              <div>
                <p className="font-semibold">{localized(row.title)}</p>
                <p className="text-label text-ink-muted">{dates.date(row.awardedOn)}</p>
                {row.note ? <p className="text-label">{row.note}</p> : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  );
}

function Guardians({ rows }: { rows: OwnRecord['guardians'] }) {
  const t = useTranslations('Own');
  const records = useTranslations('Records');
  const words = useRecordWords();
  const localized = useLocalized();
  return (
    <Card>
      <CardHeader
        title={t('guardians')}
        description={t(rows.length === 0 ? 'noGuardians' : 'guardiansBody')}
      />
      {rows.length > 0 ? (
        <ul className="divide-y divide-line px-4 pb-3 md:px-6">
          {rows.map((row, index) => (
            <li key={index} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div>
                <p className="font-semibold">{localized(row.name)}</p>
                <p className="text-label text-ink-secondary">
                  {words.relationship(row.relationship)}
                </p>
              </div>
              {row.primary ? <Badge tone="info">{records('firstContact')}</Badge> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  );
}
