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

/** Checks to run before an institution's colours are accepted. */
export function themeIssues(theme: Institution['theme']): string[] {
  const issues: string[] = [];
  if (contrastRatio(theme.primary, '#FFFFFF') < 4.5) issues.push('primary');
  if (contrastRatio(theme.signature, '#FFFFFF') < 7) issues.push('signature');
  return issues;
}
