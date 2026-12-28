'use client';

import { ArrowLeft, Download, Globe, Printer, Search } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useDeferredValue, useState } from 'react';
import { examinationService } from '@/api/services/examinations';
import type { ExamResults, StudentResult } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card, CardHeader } from '@/design-system/components/card';
import { Disclosure } from '@/design-system/components/collapsible';
import { DataTable, type Column } from '@/design-system/components/data-table';
import { SearchInput } from '@/design-system/components/input';
import { Drawer } from '@/design-system/components/overlay';
import { Select } from '@/design-system/components/select';
import { Alert, SkeletonRows, StateMessage } from '@/design-system/components/states';
import { toast } from '@/design-system/components/toast';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { Facts } from '@/shared/forms/facts';
import { csvOf, saveTextFile } from '@/shared/records/csv';
import { PageHeader } from '@/shared/records/page-header';
import { useMoment } from '@/shared/records/use-moment';
import { QueryView } from '@/shared/shell/query-view';
import { ExamBadge, SampleRules } from './badges';
import { MarkChangeForm } from './mark-change-form';
import { useResults } from './queries';
import type { ExamBase } from './query';
import { Explanation, SubjectLines, useResultNumber } from './result-parts';
import { StepButton } from './step-button';
import { useResultView } from './use-result-view';

const everything = '*';

/** The results of one examination: what is still missing, the figures, and every student. */
export function ResultsPage({ examId, base }: { examId: string; base: ExamBase }) {
  const t = useTranslations('Examinations.results');
  const common = useTranslations('Common');
  const view = useResultView();
  const query = useResults(examId, view.query);
  return (
    <>
      <Link
        href={`${base}/results`}
        className="mb-3 inline-flex min-h-11 items-center gap-1.5 text-label font-semibold text-primary hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t('back')}
      </Link>
      <QueryView
        page
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={8} label={common('loading')} />
          </Card>
        }
      >
        {(results) => (
          <div aria-busy={query.isPlaceholderData} className="aria-busy:opacity-60">
            <Results results={results} base={base} view={view} />
          </div>
        )}
      </QueryView>
    </>
  );
}

function Results({
  results,
  base,
  view,
}: {
  results: ExamResults;
  base: ExamBase;
  view: ReturnType<typeof useResultView>;
}) {
  const t = useTranslations('Examinations.results');
  const localized = useLocalized();
  const format = useFormat();
  const moment = useMoment();
  const number = useResultNumber();
  const { exam, figures, may, version } = results;
  const newest = results.versions[0];
  const shown = results.versions.find((item) => item.version === version);
  return (
    <>
      <PageHeader
        title={localized(exam.name)}
        description={
          shown
            ? t('publishedLine', {
                number: format.number(shown.version),
                at: moment(shown.publishedAt),
                by: localized(shown.by),
              })
            : t('provisionalLine')
        }
        action={
          <>
            {results.students.length > 0 ? (
              <Button asChild variant="secondary">
                <Link
                  href={`${base}/results/${exam.id}/print${view.address ? `?${view.address}` : ''}`}
                >
                  <Printer aria-hidden />
                  {t('print')}
                </Link>
              </Button>
            ) : null}
            {may.export ? <Export results={results} sectionId={view.query.sectionId} /> : null}
          </>
        }
      />
      <div className="mb-4 grid gap-3 empty:hidden">
        <SampleRules policy={results.policy} />
        {version !== null && newest && version < newest.version ? (
          <Alert tone="warning" title={t('olderTitle')}>
            {t('olderBody', { number: format.number(newest.version) })}
          </Alert>
        ) : null}
        {version === null ? (
          <Alert tone="info" title={t('provisionalTitle')}>
            {t('provisionalBody')}
          </Alert>
        ) : null}
      </div>
      {version === null ? <Readiness results={results} /> : null}
      <Card className="mb-4">
        <div className="flex flex-wrap items-center gap-2.5 border-b border-line px-4 py-3.5 md:px-6">
          <Select
            aria-label={t('section')}
            value={view.query.sectionId ?? everything}
            onValueChange={(value) => view.setSection(value === everything ? undefined : value)}
            options={[
              { value: everything, label: t('allSections') },
              ...results.sections.map(({ section }) => ({
                value: section.id,
                label: localized(section.name),
              })),
            ]}
            className="sm:w-auto sm:min-w-52"
          />
          {results.versions.length > 0 ? (
            <Select
              aria-label={t('version')}
              value={String(version ?? newest!.version)}
              onValueChange={view.setVersion}
              options={results.versions.map((item) => ({
                value: String(item.version),
                label: t('versionNumber', { number: format.number(item.version) }),
              }))}
              className="sm:w-auto sm:min-w-40"
            />
          ) : null}
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 px-4 py-5 sm:grid-cols-3 md:px-6 lg:grid-cols-6">
          {(
            [
              ['students', format.number(figures.students)],
              ['complete', format.number(figures.complete)],
              ['passed', format.number(figures.passed)],
              ['failed', format.number(figures.failed)],
              ['incomplete', format.number(figures.incomplete)],
              ['averageGpa', number(figures.averageGpa, 2)],
            ] as const
          ).map(([key, value]) => (
            <div key={key}>
              <dt className="text-label text-ink-secondary">{t(key)}</dt>
              <dd className="text-title font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <Students results={results} />
      <div className="mt-4 grid items-start gap-4 xl:grid-cols-2">
        <Sections results={results} />
        <Subjects results={results} />
      </div>
      {results.versions.length > 0 ? <Versions results={results} /> : null}
    </>
  );
}

/** The last look before publishing: what stops it, what only deserves attention, and the step. */
function Readiness({ results }: { results: ExamResults }) {
  const t = useTranslations('Examinations.results');
  const localized = useLocalized();
  const format = useFormat();
  const { exam, blocks, may, ready, figures } = results;
  const stops = blocks.filter((block) => block.severity === 'blocking');
  const notes = blocks.filter((block) => block.severity === 'warning');
  return (
    <Card className="mb-4">
      <CardHeader
        title={t(ready ? 'readyTitle' : 'notReadyTitle')}
        description={t(ready ? 'readyBody' : 'notReadyBody')}
        action={
          may.publish ? (
            <StepButton
              label={t('publish')}
              icon={Globe}
              title={t('publishTitle', { exam: localized(exam.name) })}
              description={t('publishBody', {
                students: format.number(figures.students),
                incomplete: format.number(figures.incomplete),
              })}
              reason="optional"
              facts={['publish', exam.id, exam.version]}
              done={t('published')}
              send={(note, submissionKey) =>
                examinationService.publishResults(exam.id, {
                  version: exam.version,
                  submissionKey,
                  note,
                })
              }
            />
          ) : null
        }
      />
      {blocks.length > 0 ? (
        <ul className="grid gap-2 px-4 pb-5 md:px-6">
          {[...stops, ...notes].map((block) => (
            <li key={block.code} className="flex items-baseline gap-2">
              <span
                aria-hidden
                className={
                  block.severity === 'blocking'
                    ? 'size-2 shrink-0 rounded-full bg-danger'
                    : 'size-2 shrink-0 rounded-full bg-warning'
                }
              />
              <span>
                <span className="font-semibold">
                  {t(block.severity === 'blocking' ? 'mustFix' : 'mayStay')}:
                </span>{' '}
                {t(`block.${block.code}`, { count: block.count })}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {ready && !may.publish ? (
        <p className="px-4 pb-5 text-label text-ink-secondary md:px-6">{t('somebodyElse')}</p>
      ) : null}
    </Card>
  );
}

function Students({ results }: { results: ExamResults }) {
  const t = useTranslations('Examinations.results');
  const localized = useLocalized();
  const format = useFormat();
  const number = useResultNumber();
  const [search, setSearch] = useState('');
  const [all, setAll] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const typed = useDeferredValue(search.trim().toLowerCase());
  const found = results.students.filter(
    ({ student }) =>
      !typed ||
      [student.name.en, student.name.bn, student.institutionalId, String(student.roll)].some(
        (text) => text.toLowerCase().includes(typed),
      ),
  );
  const rows = all || typed ? found : found.slice(0, 20);
  const columns: Column<StudentResult>[] = [
    {
      key: 'student',
      header: t('student'),
      role: 'lead',
      cell: ({ student, section }) => (
        <>
          <span className="block font-semibold">{localized(student.name)}</span>
          <span className="block text-label text-ink-secondary">
            {localized(section.name)} · {t('roll', { roll: format.number(student.roll) })}
          </span>
        </>
      ),
    },
    {
      key: 'total',
      header: t('total'),
      align: 'end',
      cell: (row) =>
        row.total === null
          ? t('noValue')
          : `${format.number(row.total)} / ${format.number(row.maxTotal)}`,
    },
    {
      key: 'gpa',
      header: t('gpa'),
      align: 'end',
      cell: (row) => number(row.gpa, results.policy.rules.gpaDecimals),
    },
    { key: 'grade', header: t('grade'), cell: (row) => row.grade ?? t('noValue') },
    {
      key: 'status',
      header: t('status'),
      cell: (row) => <ExamBadge kind="resultStatus" value={row.status} />,
    },
    {
      key: 'open',
      header: t('action'),
      role: 'action',
      align: 'end',
      cell: (row) => (
        <Button
          variant="secondary"
          size="sm"
          className="max-md:w-full"
          onClick={() => setOpenId(row.student.id)}
        >
          {t('details')}
          <span className="sr-only">: {localized(row.student.name)}</span>
        </Button>
      ),
    },
  ];
  const chosen = results.students.find(({ student }) => student.id === openId);
  return (
    <Card>
      <CardHeader
        title={t('studentResults')}
        action={
          <SearchInput
            value={search}
            onValueChange={setSearch}
            label={t('searchStudents')}
            placeholder={t('searchStudents')}
            clearLabel={t('clearSearch')}
            className="w-full sm:w-64"
          />
        }
      />
      {rows.length === 0 ? (
        <StateMessage icon={Search} title={t('noStudents')} />
      ) : (
        <DataTable
          caption={t('studentResults')}
          columns={columns}
          rows={rows}
          getKey={(row) => row.student.id}
          long
        />
      )}
      {rows.length < found.length ? (
        <div className="border-t border-line px-4 py-3 text-center">
          <Button variant="ghost" onClick={() => setAll(true)}>
            {t('showAll', { count: found.length })}
          </Button>
        </div>
      ) : null}
      {chosen ? (
        <StudentDrawer results={results} result={chosen} onClose={() => setOpenId(null)} />
      ) : null}
    </Card>
  );
}

function StudentDrawer({
  results,
  result,
  onClose,
}: {
  results: ExamResults;
  result: StudentResult;
  onClose: () => void;
}) {
  const t = useTranslations('Examinations.results');
  const common = useTranslations('Common');
  const localized = useLocalized();
  const format = useFormat();
  const number = useResultNumber();
  const [subjectId, setSubjectId] = useState<string | null>(null);
  const { policy, exam, version } = results;
  const newest = version !== null && version === results.versions[0]?.version;
  const subject = result.subjects.find((row) => row.examSubjectId === subjectId);
  const ask = useChange((body: Parameters<typeof examinationService.requestCorrection>[1]) =>
    examinationService.requestCorrection(exam.id, body),
  );
  if (subject) {
    return (
      <MarkChangeForm
        open
        onOpenChange={(open) => (open ? undefined : setSubjectId(null))}
        title={`${t('askCorrection')}: ${localized(subject.subject.name)}`}
        description={t('askCorrectionBody', { name: localized(result.student.name) })}
        components={subject.components.map((part) => ({
          id: part.componentId,
          name: part.name,
          maxMarks: part.maxMarks,
        }))}
        marks={subject.components}
        allowExempt={policy.rules.allowExempt}
        send={(change) =>
          ask
            .mutateAsync({
              ...change,
              resultVersion: version!,
              studentId: result.student.id,
              examSubjectId: subject.examSubjectId,
            })
            .then(() => toast.success(t('correctionAsked')))
        }
      />
    );
  }
  return (
    <Drawer
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      size="wide"
      title={localized(result.student.name)}
      description={`${localized(result.section.name)} · ${t('roll', {
        roll: format.number(result.student.roll),
      })} · ${result.student.institutionalId}`}
      closeLabel={common('close')}
    >
      <div className="grid gap-5 px-5 pb-8 sm:px-6">
        <Facts
          items={[
            [t('status'), <ExamBadge key="status" kind="resultStatus" value={result.status} />],
            [t('gpa'), number(result.gpa, policy.rules.gpaDecimals)],
            [t('grade'), result.grade ?? t('noValue')],
            [
              t('total'),
              result.total === null
                ? t('noValue')
                : `${format.number(result.total)} / ${format.number(result.maxTotal)}`,
            ],
          ]}
        />
        <SubjectLines subjects={result.subjects} />
        <Disclosure title={t('howCalculated')} defaultOpen>
          <Explanation result={result} policy={policy} />
        </Disclosure>
        {results.may.correct && newest ? (
          <section>
            <h3 className="font-semibold">{t('askCorrection')}</h3>
            <p className="mb-2 text-label text-ink-secondary">{t('askWhich')}</p>
            <div className="flex flex-wrap gap-2">
              {result.subjects.map((row) => (
                <Button
                  key={row.examSubjectId}
                  variant="secondary"
                  size="sm"
                  onClick={() => setSubjectId(row.examSubjectId)}
                >
                  {localized(row.subject.name)}
                </Button>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </Drawer>
  );
}

function Sections({ results }: { results: ExamResults }) {
  const t = useTranslations('Examinations.results');
  const localized = useLocalized();
  const format = useFormat();
  const number = useResultNumber();
  return (
    <Card>
      <CardHeader title={t('bySection')} />
      <DataTable
        caption={t('bySection')}
        rows={results.sections}
        getKey={({ section }) => section.id}
        columns={[
          {
            key: 'section',
            header: t('section'),
            role: 'lead',
            cell: (row) => <span className="font-semibold">{localized(row.section.name)}</span>,
          },
          {
            key: 'students',
            header: t('students'),
            align: 'end',
            cell: (row) => format.number(row.figures.students),
          },
          {
            key: 'passed',
            header: t('passed'),
            align: 'end',
            cell: (row) => format.number(row.figures.passed),
          },
          {
            key: 'failed',
            header: t('failed'),
            align: 'end',
            cell: (row) => format.number(row.figures.failed),
          },
          {
            key: 'gpa',
            header: t('averageGpa'),
            align: 'end',
            cell: (row) => number(row.figures.averageGpa, 2),
          },
        ]}
      />
    </Card>
  );
}

function Subjects({ results }: { results: ExamResults }) {
  const t = useTranslations('Examinations.results');
  const localized = useLocalized();
  const format = useFormat();
  return (
    <Card>
      <CardHeader title={t('bySubject')} description={t('bySubjectBody')} />
      <ul className="divide-y divide-line">
        {results.subjects.map((row) => {
          const rated = row.passed + row.failed;
          return (
            <li key={`${row.class.id}-${row.subject.id}`} className="px-4 py-3 md:px-6">
              <p className="flex flex-wrap justify-between gap-x-4">
                <span className="font-semibold">
                  {localized(row.subject.name)}{' '}
                  <span className="font-normal text-ink-secondary">
                    {localized(row.class.name)}
                  </span>
                </span>
                <span className="tabular-nums">
                  {t('passedOf', {
                    passed: format.number(row.passed),
                    all: format.number(rated),
                  })}
                </span>
              </p>
              <span
                aria-hidden
                className="mt-1.5 block h-2 overflow-hidden rounded-full bg-sunken print:hidden"
              >
                <span
                  className="block h-full rounded-full bg-primary"
                  style={{ width: `${rated === 0 ? 0 : (row.passed / rated) * 100}%` }}
                />
              </span>
              <p className="mt-1 text-label text-ink-secondary">
                {row.averagePercent === null
                  ? t('noFigures')
                  : t('spread', {
                      average: format.number(row.averagePercent, { maximumFractionDigits: 1 }),
                      highest: format.number(row.highest ?? 0),
                      lowest: format.number(row.lowest ?? 0),
                    })}
                {row.incomplete > 0 ? ` ${t('stillIncomplete', { count: row.incomplete })}` : ''}
              </p>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** Every version stays as it was published. A correction adds one and changes none. */
function Versions({ results }: { results: ExamResults }) {
  const t = useTranslations('Examinations.results');
  const localized = useLocalized();
  const format = useFormat();
  const moment = useMoment();
  return (
    <Card className="mt-4">
      <CardHeader title={t('versions')} description={t('versionsBody')} />
      <ol className="divide-y divide-line px-4 pb-3 md:px-6">
        {results.versions.map((item) => (
          <li key={item.version} className="py-3">
            <p className="font-semibold">
              {t('versionNumber', { number: format.number(item.version) })}
              {item.correctionId ? ` · ${t('byCorrection')}` : ''}
            </p>
            <p className="text-label text-ink-secondary">
              {localized(item.by)}, {moment(item.publishedAt)}
            </p>
            {item.reason ? <p className="text-label">{item.reason}</p> : null}
          </li>
        ))}
      </ol>
    </Card>
  );
}

function Export({ results, sectionId }: { results: ExamResults; sectionId: string | undefined }) {
  const t = useTranslations('Examinations.results');
  const refusal = useRefusal('Examinations.errors');
  const save = useChange(() =>
    examinationService.exportResults(results.exam.id, {
      version: results.version,
      sectionId: sectionId ?? null,
    }),
  );
  return (
    <Button
      variant="secondary"
      loading={save.isPending}
      onClick={() =>
        save.mutate(undefined, {
          onSuccess: ({ name, headers, rows }) => {
            saveTextFile(name, csvOf([headers, ...rows]));
            toast.success(t('exported'));
          },
          onError: (error) => toast.error(refusal(error) ?? ''),
        })
      }
    >
      <Download aria-hidden />
      {t('export')}
    </Button>
  );
}
