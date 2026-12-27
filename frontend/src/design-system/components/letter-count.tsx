import { cn } from '../lib/cn';

interface LetterCountProps {
  used: number;
  most: number;
  /** "12 of 500 letters" */
  label: string;
  /** Said aloud as soon as there are too many, and only then. */
  warning: string;
}

/** How much of the room is used. Nobody should learn only after saving that a text is too long. */
export function LetterCount({ used, most, label, warning }: LetterCountProps) {
  const over = used > most;
  return (
    <>
      <span
        className={cn(
          'text-caption tabular-nums',
          over ? 'font-semibold text-danger' : 'text-ink-muted',
        )}
      >
        {label}
      </span>
      <span role="status" className="sr-only">
        {over ? warning : ''}
      </span>
    </>
  );
}
