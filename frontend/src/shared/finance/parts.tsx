'use client';

import { ArrowLeft, FlaskConical } from 'lucide-react';
import type { QueryKey } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import type { FinanceStudent } from '@/api/types';
import { Button, type ButtonProps } from '@/design-system/components/button';
import { Text } from '@/design-system/components/typography';
import { toast } from '@/design-system/components/toast';
import { cn } from '@/design-system/lib/cn';
import { useLocalized } from '@/i18n/localized';
import { Link } from '@/i18n/navigation';
import { useChange } from '@/shared/academic-planning/queries';
import { useRefusal } from '@/shared/academic-planning/use-refusal';
import { useSubmissionKey } from '@/shared/discipline/queries';
import { ReasonDialog } from '@/shared/records/reason-dialog';

/** Stands on every screen where somebody could think that real money moves. */
export function SimulationNote({ className }: { className?: string }) {
  const t = useTranslations('Finance.simulation');
  return (
    <div
      role="note"
      className={cn(
        'flex items-start gap-3 rounded-control border border-dashed border-warning bg-warning-soft px-4 py-3',
        className,
      )}
    >
      <FlaskConical className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
      <div>
        <p className="font-semibold">{t('title')}</p>
        <p className="text-label text-ink-secondary">{t('body')}</p>
      </div>
    </div>
  );
}

/** Stands wherever books are shown to somebody who may not see what salaries cost. */
export function PayrollNote({ included, className }: { included: boolean; className?: string }) {
  const t = useTranslations('Finance.common');
  if (included) return null;
  return (
    <div role="note" className={cn('rounded-control bg-canvas px-4 py-3 text-label', className)}>
      <p className="font-semibold">{t('withoutPayroll')}</p>
      <p className="text-ink-secondary">{t('withoutPayrollBody')}</p>
    </div>
  );
}

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="mb-3 inline-flex min-h-11 items-center gap-1.5 text-label font-semibold text-primary hover:underline print:hidden"
    >
      <ArrowLeft className="size-4" aria-hidden />
      {children}
    </Link>
  );
}

/** The class and the section, because "B" alone could be any class. */
export function usePlace() {
  const localized = useLocalized();
  return ({ placement }: FinanceStudent) =>
    placement ? `${localized(placement.class.name)}, ${localized(placement.section.name)}` : '';
}

/** Who an account belongs to: the name, the ID and the class, always in this order. */
export function StudentLine({ student, href }: { student: FinanceStudent; href?: string }) {
  const localized = useLocalized();
  const place = usePlace()(student);
  const name = localized(student.name);
  return (
    <>
      {href ? (
        <Link
          href={href}
          className="inline-flex min-h-11 items-center font-semibold hover:text-primary hover:underline md:min-h-0"
        >
          {name}
        </Link>
      ) : (
        <span className="block font-semibold">{name}</span>
      )}
      <span className="block text-label text-ink-secondary">
        {student.institutionalId}
        {place ? ` · ${place}` : ''}
      </span>
    </>
  );
}

/** One sum with its name. With an address it leads to the records it was counted from. */
export function Figure({
  label,
  value,
  hint,
  href,
  tone,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  href?: string;
  tone?: 'danger' | 'success';
}) {
  const inside = (
    <>
      <Text variant="label" tone="secondary" as="span" className="block">
        {label}
      </Text>
      <Text
        variant="title"
        as="span"
        className={cn(
          'block wrap-anywhere tabular-nums',
          tone === 'danger' && 'text-danger',
          tone === 'success' && 'text-success',
        )}
      >
        {value}
      </Text>
      {hint ? <span className="block text-caption text-ink-muted">{hint}</span> : null}
    </>
  );
  const box = 'block rounded-card border border-line bg-surface p-4 shadow-card';
  return href ? (
    <Link href={href} className={cn(box, 'transition-colors hover:border-primary-line')}>
      {inside}
    </Link>
  ) : (
    <div className={box}>{inside}</div>
  );
}

export function Figures({ children }: { children: ReactNode }) {
  return <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{children}</div>;
}

interface MoneyStepProps<T> {
  label: string;
  /** Read out after the label when several of these buttons stand in one list. */
  about?: string;
  icon?: ReactNode;
  title: string;
  description: string;
  reason?: 'required' | 'optional' | 'none';
  tone?: 'primary' | 'danger';
  variant?: ButtonProps['variant'];
  size?: ButtonProps['size'];
  className?: string;
  /** What the request depends on. The same step with the same facts is only counted once. */
  facts: unknown;
  send: (reason: string, submissionKey: string) => Promise<T>;
  record?: QueryKey;
  done: string;
  onDone?: (result: T) => void;
  /** Where the words for a refusal stand, when the step is not about fees. */
  errors?: Parameters<typeof useRefusal>[0];
}

/** One step with money: it says what will happen, asks once more, and reports back. */
export function MoneyStep<T>({
  label,
  about,
  icon,
  title,
  description,
  reason = 'none',
  tone = 'primary',
  variant = 'primary',
  size,
  className,
  facts,
  send,
  record,
  done,
  onDone,
  errors = 'Finance.errors',
}: MoneyStepProps<T>) {
  const refusal = useRefusal(errors);
  const keyFor = useSubmissionKey();
  const [open, setOpen] = useState(false);
  const [round, setRound] = useState(0);
  const change = useChange((text: string) => send(text, keyFor([facts, text])), record);
  return (
    <>
      <Button
        variant={variant}
        size={size}
        className={className}
        onClick={() => {
          change.reset();
          setRound((now) => now + 1);
          setOpen(true);
        }}
      >
        {icon}
        {label}
        {about ? <span className="sr-only">: {about}</span> : null}
      </Button>
      <ReasonDialog
        key={round}
        open={open}
        onOpenChange={setOpen}
        title={title}
        description={description}
        confirmLabel={label}
        tone={tone}
        reason={reason}
        loading={change.isPending}
        problem={change.error ? refusal(change.error) : null}
        onConfirm={(text) =>
          change.mutate(text, {
            onSuccess: (result) => {
              setOpen(false);
              toast.success(done);
              onDone?.(result);
            },
          })
        }
      />
    </>
  );
}
