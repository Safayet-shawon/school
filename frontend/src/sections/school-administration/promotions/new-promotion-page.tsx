'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft, UsersRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { toProblem } from '@/api/problem';
import { promotionsService } from '@/api/services/students';
import type { AcademicReference, PromotionCandidate } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Checkbox } from '@/design-system/components/choice';
import { Field } from '@/design-system/components/field';
import { Select, type SelectOption } from '@/design-system/components/select';
import { Alert, SkeletonRows, StateMessage } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { Link, useRouter } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useQueryKeys } from '@/platform/workspace-context';
import { QueryView } from '@/shared/shell/query-view';
import { usePlaceText } from '@/shared/student-records/use-place-text';
import { ProblemAlert } from '../kit/form-drawer';
import { PageHeader } from '../kit/page-header';
import { isOpenYear, useRefreshAdmin } from '../kit/queries';
import { WithReference } from '../kit/with-reference';

/** Chooses the students of one section. The draft that follows is where decisions are made. */
export function NewPromotionPage() {
  const t = useTranslations('Students.promotion');
  return (
    <>
      <Link
        href="/admin/promotions"
        className="mb-3 inline-flex min-h-11 items-center gap-1.5 text-label font-semibold text-primary hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t('all')}
      </Link>
      <PageHeader title={t('newTitle')} description={t('newBody')} />
      <WithReference>{(reference) => <Choices reference={reference} />}</WithReference>
    </>
  );
}

const later = (reference: AcademicReference, fromId: string) => {
  const from = reference.years.find((year) => year.id === fromId);
  return reference.years
    .filter((year) => isOpenYear(year) && (year.startsOn ?? '') > (from?.startsOn ?? ''))
    .sort((a, b) => (a.startsOn ?? '').localeCompare(b.startsOn ?? ''));
};

function Choices({ reference }: { reference: AcademicReference }) {
  const t = useTranslations('Students.promotion');
  const records = useTranslations('Records');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const [fromYearId, setFromYear] = useState(reference.activeYearId ?? '');
  const [toYear, setToYear] = useState<string>();
  const [classId, setClass] = useState('');
  const [sectionId, setSection] = useState('');
  const targets = later(reference, fromYearId);
  const toYearId = targets.some((year) => year.id === toYear) ? toYear! : (targets[0]?.id ?? '');
  const named = (items: AcademicReference['years']): SelectOption[] =>
    items.map((item) => ({ value: item.id, label: localized(item.name) }));
  const sections = reference.sections.filter(
    (item) => item.yearId === fromYearId && item.classId === classId,
  );
  return (
    <div className="grid gap-4">
      <Card>
        <div className="grid gap-4 px-4 py-5 sm:grid-cols-2 md:px-6 xl:grid-cols-4">
          <Field label={t('fromYear')} required>
            <Select
              value={fromYearId}
              onValueChange={(value) => {
                setFromYear(value);
                setSection('');
              }}
              options={named(reference.years)}
            />
          </Field>
          <Field label={t('toYear')} required>
            <Select
              value={toYearId}
              onValueChange={setToYear}
              options={named(targets)}
              disabled={targets.length === 0}
            />
          </Field>
          <Field label={records('class')} required>
            <Select
              value={classId}
              onValueChange={(value) => {
                setClass(value);
                setSection('');
              }}
              placeholder={common('choose')}
              options={named(reference.classes)}
            />
          </Field>
          <Field label={records('section')} required>
            <Select
              value={sectionId}
              onValueChange={setSection}
              placeholder={common('choose')}
              options={named(sections)}
              disabled={sections.length === 0}
            />
          </Field>
        </div>
        {targets.length === 0 ? (
          <div className="px-4 pb-5 md:px-6">
            <Alert tone="warning" title={t('noLaterYear')} />
          </div>
        ) : null}
      </Card>
      {sectionId && toYearId ? (
        <Candidates
          key={`${sectionId}-${toYearId}`}
          sectionId={sectionId}
          fromYearId={fromYearId}
          toYearId={toYearId}
        />
      ) : null}
    </div>
  );
}

interface Asked {
  sectionId: string;
  fromYearId: string;
  toYearId: string;
}

function Candidates(asked: Asked) {
  const t = useTranslations('Students.promotion');
  const common = useTranslations('Common');
  const keys = useQueryKeys();
  const { sectionId, toYearId } = asked;
  const query = useQuery({
    queryKey: keys.admin.candidates(sectionId, toYearId),
    queryFn: ({ signal }) => promotionsService.candidates({ sectionId, toYearId }, signal),
  });
  return (
    <Card>
      <CardHeader title={t('chooseStudents')} description={t('chooseStudentsBody')} />
      <QueryView query={query} loading={<SkeletonRows rows={6} label={common('loading')} />}>
        {(candidates) =>
          candidates.length === 0 ? (
            <StateMessage icon={UsersRound} title={t('noCandidates')} />
          ) : (
            <Chooser candidates={candidates} {...asked} />
          )
        }
      </QueryView>
    </Card>
  );
}

function Chooser({
  candidates,
  fromYearId,
  toYearId,
}: Asked & { candidates: readonly PromotionCandidate[] }) {
  const t = useTranslations('Students.promotion');
  const router = useRouter();
  const refresh = useRefreshAdmin();
  const localized = useLocalized();
  const format = useFormat();
  const place = usePlaceText();
  const id = useId();
  const free = candidates.filter((item) => !item.enrolledAlready);
  const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
  const chosen = free.filter((item) => !left.has(item.studentId));
  const make = useMutation({
    mutationFn: () =>
      promotionsService.create({
        fromYearId,
        toYearId,
        lines: chosen.map((item) => item.suggested),
      }),
    onSuccess: async (draft) => {
      toast.success(t('made'));
      router.push(`/admin/promotions/${draft.id}`);
      await refresh();
    },
  });
  const toggle = (studentId: string, take: boolean) =>
    setLeft((current) => {
      const next = new Set(current);
      if (take) next.delete(studentId);
      else next.add(studentId);
      return next;
    });
  return (
    <div className="border-t border-line">
      {make.error ? (
        <div className="px-4 pt-4 md:px-6">
          <ProblemAlert problem={toProblem(make.error)} onReload={() => void refresh()} />
        </div>
      ) : null}
      <div className="border-b border-line px-4 py-1 md:px-6">
        <Checkbox
          label={<span className="font-semibold">{t('selectAll')}</span>}
          disabled={free.length === 0}
          checked={
            chosen.length > 0 && chosen.length === free.length
              ? true
              : chosen.length > 0
                ? 'indeterminate'
                : false
          }
          onCheckedChange={(checked) =>
            setLeft(new Set(checked === true ? [] : free.map((item) => item.studentId)))
          }
        />
      </div>
      <ul className="grid gap-x-6 px-4 py-2 sm:grid-cols-2 md:px-6 xl:grid-cols-3">
        {candidates.map((item) => (
          <li key={item.studentId}>
            <Checkbox
              id={`${id}-${item.studentId}`}
              disabled={item.enrolledAlready}
              checked={!item.enrolledAlready && !left.has(item.studentId)}
              onCheckedChange={(checked) => toggle(item.studentId, checked === true)}
              label={localized(item.name)}
              hint={
                item.enrolledAlready
                  ? t('already')
                  : [
                      item.institutionalId,
                      t('rollNow', { roll: format.number(item.roll) }),
                      place.class(item.from),
                    ].join(', ')
              }
            />
          </li>
        ))}
      </ul>
      <div className="flex justify-end border-t border-line px-4 py-4 max-sm:grid max-sm:justify-stretch md:px-6">
        <Button
          loading={make.isPending}
          disabled={chosen.length === 0}
          onClick={() => make.mutate()}
        >
          {t('prepare', { count: chosen.length })}
        </Button>
      </div>
    </div>
  );
}
