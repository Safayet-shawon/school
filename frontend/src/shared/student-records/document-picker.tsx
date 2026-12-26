'use client';

import { FileText, FlaskConical, Trash2, Upload } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useId, useRef, useState } from 'react';
import { env } from '@/config/env';
import { Badge } from '@/design-system/components/badge';
import { Button, IconButton } from '@/design-system/components/button';
import { FieldError } from '@/design-system/components/field';
import { Alert } from '@/design-system/components/states';
import type { DocumentType } from '@/api/types';
import { useErrorText } from '../forms/use-error-text';
import { acceptedFiles, fileProblem } from './document-file';
import { useRecordWords } from './use-record-words';

// Written out in full, so that a build without demo tools leaves the sample out.
const loadSample =
  process.env.NEXT_PUBLIC_DEMO_TOOLS === 'true' ? () => import('../demo-tools/sample-file') : null;

/** Said wherever a file can be chosen, for as long as no backend can keep it safe. */
export function DemoFilesNotice() {
  const t = useTranslations('Records');
  return env.apiMode === 'mock' ? (
    <Alert tone="warning" title={t('demoTitle')}>
      {t('demoFiles')}
    </Alert>
  ) : null;
}

/** One paper: choose it, see it, change it or take it out again. */
export function DocumentPicker({
  name,
  required,
  file,
  error,
  onChange,
}: {
  name: string;
  /** Left out where every file is welcome and none is needed. */
  required?: boolean;
  file: File | undefined;
  error?: string;
  onChange: (file: File | undefined) => void;
}) {
  const t = useTranslations('Records');
  const words = useRecordWords();
  const errorText = useErrorText();
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const [refused, setRefused] = useState<string | null>(null);

  const take = async (chosen: File) => {
    const problem = await fileProblem(chosen);
    setRefused(problem);
    if (!problem) onChange(chosen);
  };
  const sample = async () => {
    const made = await loadSample?.();
    if (made) await take(await made.sampleFile(name));
  };

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4">
      {file ? (
        <Preview file={file} label={t('preview', { name })} />
      ) : (
        <span className="grid size-14 shrink-0 place-items-center rounded-control bg-sunken text-ink-secondary">
          <FileText className="size-6" aria-hidden />
        </span>
      )}
      <div className="min-w-0 flex-1 basis-44">
        <p id={id} className="font-semibold">
          {name}
        </p>
        {file ? (
          <p className="text-label text-ink-secondary">
            {words.file(file.type as DocumentType, file.size)}
          </p>
        ) : required === undefined ? null : (
          <Badge tone={required ? 'warning' : 'neutral'}>
            {t(required ? 'required' : 'ifAny')}
          </Badge>
        )}
        <FieldError id={`${id}-error`} message={errorText(refused ?? error)} />
      </div>
      <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
        <input
          ref={input}
          type="file"
          accept={acceptedFiles}
          aria-label={t('fileFor', { name })}
          tabIndex={-1}
          className="sr-only"
          onChange={(event) => {
            const chosen = event.target.files?.[0];
            // The same file can then be chosen again after a mistake.
            event.target.value = '';
            if (chosen) void take(chosen);
          }}
        />
        {loadSample && !file ? (
          <Button
            variant="ghost"
            aria-describedby={id}
            className="max-sm:flex-1"
            onClick={() => void sample()}
          >
            <FlaskConical aria-hidden />
            {t('sampleFile')}
          </Button>
        ) : null}
        <Button
          variant="secondary"
          aria-describedby={refused || error ? `${id} ${id}-error` : id}
          className="max-sm:flex-1"
          onClick={() => input.current?.click()}
        >
          <Upload aria-hidden />
          {t(file ? 'changeFile' : 'chooseFile')}
        </Button>
        {file ? (
          <IconButton label={t('removeFile', { name })} onClick={() => onChange(undefined)}>
            <Trash2 aria-hidden />
          </IconButton>
        ) : null}
      </div>
    </div>
  );
}

function Preview({ file, label }: { file: File; label: string }) {
  // One address for one file. A new one with every render would cancel its own loading.
  const show = useCallback(
    (image: HTMLImageElement | null) => {
      if (!image) return;
      const url = URL.createObjectURL(file);
      image.src = url;
      return () => URL.revokeObjectURL(url);
    },
    [file],
  );
  if (file.type === 'application/pdf') {
    return (
      <span className="grid size-14 shrink-0 place-items-center rounded-control bg-primary-soft text-primary">
        <FileText className="size-6" aria-hidden />
      </span>
    );
  }
  return (
    // The picture never leaves the page, so there is nothing for an image service to do.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      alt={label}
      ref={show}
      className="size-14 shrink-0 rounded-control border border-line object-cover"
    />
  );
}
