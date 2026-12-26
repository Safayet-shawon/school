'use client';

import { useMutation } from '@tanstack/react-query';
import { Check, Download, FileUp } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { toProblem } from '@/api/problem';
import { importsService, type ImportSubject } from '@/api/services/administration';
import type { ImportKind, ImportPreview, ImportRequest, ImportRun } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { RadioCards } from '@/design-system/components/choice';
import { FieldError } from '@/design-system/components/field';
import { Alert } from '@/design-system/components/states';
import { cn } from '@/design-system/lib/cn';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useFormat } from '@/i18n/use-format';
import {
  importColumns,
  importExamples,
  importKinds,
  importNeeds,
  studentImportKinds,
} from '@/platform/imports/columns';
import { useCan } from '@/platform/workspace-context';
import { useRefreshAdmin } from '../kit/queries';
import { useErrorText } from '../kit/use-error-text';
import { ColumnMatch } from './column-match';
import {
  download,
  guessMapping,
  missingColumns,
  readImportFile,
  rowsFor,
  type FileProblem,
  type ImportFile,
  type Mapping,
} from './import-file';
import { RowReview } from './row-review';

const ConfirmDialog = whenOpened(() =>
  import('@/design-system/components/overlay').then((module) => module.ConfirmDialog),
);

const steps = ['file', 'map', 'review', 'done'] as const;
type Step = (typeof steps)[number];

interface Review {
  request: ImportRequest;
  preview: ImportPreview;
}

/** From a file to records in four steps. Nothing is saved before the last question. */
export function ImportWizard({ about }: { about: ImportSubject }) {
  const t = useTranslations('Admin.imports');
  const problems = useTranslations('Problems');
  const common = useTranslations('Common');
  const can = useCan();
  const refresh = useRefreshAdmin();
  const kinds = importKinds.filter(
    (kind) =>
      studentImportKinds.includes(kind) === (about === 'students') && importNeeds[kind].every(can),
  );
  const [step, setStep] = useState<Step>('file');
  const [kind, setKind] = useState<ImportKind>(kinds[0] ?? 'classes');
  const [file, setFile] = useState<ImportFile | null>(null);
  const [mapping, setMapping] = useState<Mapping>({});
  const [review, setReview] = useState<Review | null>(null);
  const [asking, setAsking] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const last = useRef(step);

  // The next step replaces this one, so the keyboard and the screen reader go with it.
  useEffect(() => {
    if (last.current !== step) body.current?.focus();
    last.current = step;
  }, [step]);

  const check = useMutation({
    mutationFn: async (): Promise<Review> => {
      const request = { kind, fileName: file!.name, rows: rowsFor(kind, file!, mapping) };
      return { request, preview: await importsService.preview(request) };
    },
    onSuccess: (found) => {
      setReview(found);
      setStep('review');
    },
  });
  const run = useMutation({
    mutationFn: () => importsService.run(review!.request),
    onSuccess: async () => {
      setAsking(false);
      setStep('done');
      await refresh();
    },
    onError: () => setAsking(false),
  });
  const failed = check.error ?? run.error;
  const restart = () => {
    setFile(null);
    setReview(null);
    check.reset();
    run.reset();
    setStep('file');
  };
  const ready = review?.preview.counts.valid ?? 0;

  return (
    <Card aria-label={t(`step_${step}`)}>
      <Steps current={step} />
      <div ref={body} tabIndex={-1} className="grid gap-5 px-4 py-5 outline-none md:px-6">
        {failed ? <Alert live tone="danger" title={problems(toProblem(failed).code)} /> : null}
        {step === 'file' ? (
          <ChooseFile
            kinds={kinds}
            kind={kind}
            onKind={setKind}
            onFile={(found) => {
              setFile(found);
              setMapping(guessMapping(kind, found.headings, (column) => t(`col_${column}`)));
              check.reset();
              setStep('map');
            }}
          />
        ) : null}
        {step === 'map' && file ? (
          <>
            <ColumnMatch kind={kind} file={file} mapping={mapping} onChange={setMapping} />
            <Actions>
              <Button variant="secondary" onClick={restart}>
                {t('back')}
              </Button>
              <Button
                loading={check.isPending}
                disabled={missingColumns(kind, mapping).length > 0}
                onClick={() => check.mutate()}
              >
                {t('check')}
              </Button>
            </Actions>
          </>
        ) : null}
        {step === 'review' && review ? (
          <>
            <p className="text-label text-ink-secondary">{t('oneByOne')}</p>
            <RowReview rows={review.request.rows} preview={review.preview} kind={kind} />
            <Actions>
              <Button variant="secondary" onClick={() => setStep('map')}>
                {t('back')}
              </Button>
              <Button disabled={ready === 0} onClick={() => setAsking(true)}>
                {t('run', { count: ready })}
              </Button>
            </Actions>
            <ConfirmDialog
              open={asking}
              onOpenChange={setAsking}
              title={t('runTitle', { count: ready })}
              description={t('runBody', { count: review.preview.counts.total - ready })}
              confirmLabel={t('confirm')}
              cancelLabel={common('cancel')}
              loading={run.isPending}
              onConfirm={() => run.mutate()}
            />
          </>
        ) : null}
        {step === 'done' && review && run.data ? (
          <Result run={run.data} request={review.request} onAgain={restart} />
        ) : null}
      </div>
    </Card>
  );
}

const Actions = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-wrap justify-end gap-2 max-sm:grid max-sm:grid-cols-2">{children}</div>
);

function Steps({ current }: { current: Step }) {
  const t = useTranslations('Admin.imports');
  const format = useFormat();
  const at = steps.indexOf(current);
  return (
    <ol
      aria-label={t('steps')}
      className="grid grid-cols-4 gap-2 border-b border-line px-4 py-4 md:px-6"
    >
      {steps.map((step, index) => (
        <li
          key={step}
          aria-current={index === at ? 'step' : undefined}
          className={cn(
            'flex items-center gap-2.5 text-label max-sm:flex-col max-sm:gap-1 max-sm:text-center max-sm:text-caption',
            index === at ? 'font-semibold' : 'text-ink-muted',
          )}
        >
          <span
            className={cn(
              'grid size-7 shrink-0 place-items-center rounded-full border border-line-strong font-semibold',
              index < at && 'border-primary bg-primary-soft text-primary',
              index === at && 'border-primary bg-primary text-white',
            )}
          >
            {index < at ? <Check className="size-4" aria-hidden /> : format.number(index + 1)}
          </span>
          {t(`step_${step}`)}
        </li>
      ))}
    </ol>
  );
}

function ChooseFile({
  kinds,
  kind,
  onKind,
  onFile,
}: {
  kinds: readonly ImportKind[];
  kind: ImportKind;
  onKind: (kind: ImportKind) => void;
  onFile: (file: ImportFile) => void;
}) {
  const t = useTranslations('Admin.imports');
  const words = useErrorText();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<FileProblem | null>(null);
  return (
    <>
      <fieldset>
        <legend className="mb-2 text-lead font-semibold">{t('what')}</legend>
        <RadioCards
          aria-label={t('what')}
          value={kind}
          onValueChange={(value) => onKind(value as ImportKind)}
          className="sm:grid-cols-2 xl:grid-cols-3"
          options={kinds.map((value) => ({
            value,
            label: t(`kind_${value}`),
            hint: t(`about_${value}`),
          }))}
        />
      </fieldset>
      <div className="grid items-start gap-5 border-t border-line pt-5 md:grid-cols-2">
        <div className="grid justify-items-start gap-2">
          <p className="text-label text-ink-secondary">{t('templateHint')}</p>
          <Button
            variant="secondary"
            onClick={() =>
              download(`${kind}-template.csv`, [importColumns[kind], importExamples[kind]])
            }
          >
            <Download aria-hidden />
            {t('template')}
          </Button>
        </div>
        <div className="grid justify-items-start gap-2">
          <p id={`${id}-hint`} className="text-label text-ink-secondary">
            {t('fileHint')}
          </p>
          <input
            ref={input}
            type="file"
            accept=".csv,text/csv"
            aria-label={t('file')}
            tabIndex={-1}
            className="sr-only"
            onChange={async (event) => {
              const chosen = event.target.files?.[0];
              // The same file can then be chosen again after it was corrected.
              event.target.value = '';
              if (!chosen) return;
              const found = await readImportFile(chosen);
              if (typeof found === 'string') setProblem(found);
              else onFile(found);
            }}
          />
          <Button aria-describedby={`${id}-hint`} onClick={() => input.current?.click()}>
            <FileUp aria-hidden />
            {t('chooseFile')}
          </Button>
          <FieldError message={words(problem ?? undefined)} />
        </div>
      </div>
    </>
  );
}

function Result({
  run,
  request,
  onAgain,
}: {
  run: ImportRun;
  request: ImportRequest;
  onAgain: () => void;
}) {
  const t = useTranslations('Admin.imports');
  const columns = importColumns[request.kind];
  const skipped = new Set(run.skipped.map((row) => row.line));
  return (
    <>
      <Alert
        live
        tone={run.added > 0 ? 'success' : 'warning'}
        title={t('done', { count: run.added })}
      >
        {t('doneBody', { count: run.skipped.length })}
      </Alert>
      <Actions>
        {run.skipped.length > 0 ? (
          <Button
            variant="secondary"
            onClick={() =>
              download(`${request.kind}-to-fix.csv`, [
                columns,
                ...request.rows
                  .filter((row) => skipped.has(row.line))
                  .map((row) => columns.map((column) => row.values[column] ?? '')),
              ])
            }
          >
            <Download aria-hidden />
            {t('downloadSkipped')}
          </Button>
        ) : null}
        <Button onClick={onAgain}>{t('another')}</Button>
      </Actions>
    </>
  );
}
