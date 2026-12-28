'use client';

import { ArrowLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { PaperPrint } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { Alert } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useWorkspace } from '@/platform/workspace-context';
import { PrintButton } from '@/shared/academic-planning/print-parts';

/**
 * The words of a paper, as they came with one opening. They are held by this page only, never by
 * the shared cache, and are gone when it closes.
 */
export function PaperPrintView({ paper, onClose }: { paper: PaperPrint; onClose: () => void }) {
  const t = useTranslations('Examinations.papers');
  const localized = useLocalized();
  const format = useFormat();
  const { institution } = useWorkspace();
  const answers = paper.sections.some((section) =>
    section.items.some((item) => item.answer !== null),
  );
  return (
    <>
      <div className="mb-4 grid gap-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="ghost" onClick={onClose}>
            <ArrowLeft aria-hidden />
            {t('closePreview')}
          </Button>
          <PrintButton />
        </div>
        <Alert tone="warning" title={t('loggedTitle')}>
          {t('loggedBody')}
        </Alert>
      </div>
      <Card className="mx-auto max-w-3xl p-5 md:p-10 print:max-w-none print:border-0 print:p-0 print:shadow-none">
        <header className="mb-6 border-b-2 border-signature pb-3 text-center">
          <p className="text-heading font-semibold text-signature">{localized(institution.name)}</p>
          <p className="font-semibold">{localized(paper.exam)}</p>
          <h1 className="text-title font-semibold">
            {localized(paper.subject)}, {localized(paper.class)}
          </h1>
          <p className="mt-1 flex justify-between text-label">
            <span>{t('minutes', { count: paper.minutes })}</span>
            <span>{t('fullMarks', { marks: format.number(paper.marks) })}</span>
          </p>
          {answers ? <p className="mt-2 font-semibold text-danger">{t('answerKeyOnly')}</p> : null}
          {paper.status === 'locked' ? null : (
            <p className="mt-2 font-semibold text-danger">{t('notFinal')}</p>
          )}
        </header>
        {paper.instructions ? (
          <p className="mb-5 whitespace-pre-line italic">{paper.instructions}</p>
        ) : null}
        {paper.sections.map((section, index) => (
          <section key={index} className="mb-6">
            <h2 className="mb-1 text-center font-semibold">{section.title}</h2>
            {section.instructions ? (
              <p className="mb-3 text-center text-label italic">{section.instructions}</p>
            ) : null}
            <ol className="grid gap-4">
              {section.items.map((item) => (
                <li key={item.number} className="flex break-inside-avoid gap-3">
                  <span className="w-7 shrink-0 font-semibold tabular-nums">
                    {format.number(item.number)}.
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="whitespace-pre-line">{item.text}</p>
                    {item.options.length > 0 ? (
                      <ol className="mt-1 grid list-[lower-alpha] gap-x-6 pl-5 sm:grid-cols-2">
                        {item.options.map((option, place) => (
                          <li key={place}>{option}</li>
                        ))}
                      </ol>
                    ) : null}
                    {item.answer ? (
                      <p className="mt-1.5 border-l-2 border-primary pl-3 whitespace-pre-line">
                        <span className="font-semibold">{t('answer')}:</span> {item.answer}
                      </p>
                    ) : null}
                    {item.guideline ? (
                      <p className="pl-3 text-label text-ink-secondary">{item.guideline}</p>
                    ) : null}
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {format.number(item.marks)}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        ))}
        <footer className="mt-8 border-t border-line pt-2 text-caption text-ink-muted">
          {t('copy', { copy: paper.copy, revision: format.number(paper.revision) })}
        </footer>
      </Card>
    </>
  );
}
