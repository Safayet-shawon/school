import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '../lib/cn';
import { Button } from './button';

interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  /** Receives the first and last row numbers, for example "1 to 8 of 23". */
  summary: (from: number, to: number, total: number) => string;
  labels: { nav: string; previous: string; next: string };
  className?: string;
}

export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  summary,
  labels,
  className,
}: PaginationProps) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <nav
      aria-label={labels.nav}
      className={cn('flex items-center justify-between gap-4', className)}
    >
      <p aria-live="polite" className="text-label text-ink-secondary tabular-nums">
        {summary(from, to, total)}
      </p>
      <div className="flex gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft aria-hidden />
          {labels.previous}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={page >= pages}
          onClick={() => onPageChange(page + 1)}
        >
          {labels.next}
          <ChevronRight aria-hidden />
        </Button>
      </div>
    </nav>
  );
}
