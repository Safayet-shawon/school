import type { CSSProperties } from 'react';
import type { Institution } from '@/api/types';

/** The only bridge between an institution's record and the design tokens. */
export function themeStyle(theme: Institution['theme']): CSSProperties {
  return {
    '--brand-primary': theme.primary,
    '--brand-signature': theme.signature,
    '--brand-secondary': theme.secondary,
    '--brand-sun': theme.sun,
  } as CSSProperties;
}

function luminance(hex: string) {
  const channel = (start: number) => {
    const value = parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

export function contrastRatio(a: string, b: string) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/** Mixes a colour into white, as the soft backgrounds in tokens.css do. */
function tint(hex: string, share: number) {
  const channel = (start: number) =>
    Math.round(parseInt(hex.slice(start, start + 2), 16) * share + 255 * (1 - share))
      .toString(16)
      .padStart(2, '0');
  return `#${channel(1)}${channel(3)}${channel(5)}`;
}

/** Checks to run before an institution's colours are accepted. Names each colour that fails. */
export function themeIssues(theme: Institution['theme']): (keyof Institution['theme'])[] {
  const issues: (keyof Institution['theme'])[] = [];
  // Selected items show this colour as text on a soft tint of itself, the hardest case to read.
  if (contrastRatio(theme.primary, tint(theme.primary, 0.12)) < 4.5) issues.push('primary');
  if (contrastRatio(theme.signature, '#FFFFFF') < 7) issues.push('signature');
  if (contrastRatio(theme.secondary, '#FFFFFF') < 3) issues.push('secondary');
  return issues;
}
