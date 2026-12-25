import { cn } from '../lib/cn';

interface AvatarProps {
  name: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const sizes = { sm: 'size-8 text-caption', md: 'size-10 text-label', lg: 'size-12 text-body' };

/**
 * Whole graphemes, so a Bengali letter keeps its vowel sign. Bengali names use
 * one letter: two rarely fit the circle.
 */
export function initials(name: string) {
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  const words = name
    .trim()
    .split(/\s+/)
    .filter((word) => !word.endsWith('.'));
  const bengali = /^\p{Script=Bengali}/u.test(words[0] ?? '');
  const picked = bengali || words.length < 2 ? words.slice(0, 1) : [words[0]!, words.at(-1)!];
  return picked.map((word) => [...segmenter.segment(word)][0]?.segment ?? '').join('');
}

export function Avatar({ name, size = 'md', className }: AvatarProps) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid shrink-0 place-items-center rounded-full bg-sunken font-semibold text-ink-secondary select-none',
        sizes[size],
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
