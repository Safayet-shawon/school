'use client';

import { regionFor } from './formats';

/**
 * A browser takes long to prepare its rules for a language the first time, on a slow phone more
 * than a tenth of a second. Without this it happens while the page is being made ready for the
 * first tap. Here it happens right after the first paint, when the phone only waits for the
 * scripts to arrive. It changes nothing on the page, and a page works the same without it.
 *
 * It also leaves the nonce of this page where page-nonce.ts and the overlays of Radix look for it.
 */
export function WarmUp({ locale, nonce }: { locale: string; nonce?: string }) {
  const region = JSON.stringify(regionFor(locale));
  const prepare = [
    `Intl.NumberFormat.supportedLocalesOf(${JSON.stringify(locale)})`,
    `new Intl.NumberFormat(${region}).format(1)`,
    `new Intl.PluralRules(${JSON.stringify(locale)}).select(1)`,
  ].join(';');
  return (
    <script
      nonce={nonce}
      // Runs from the HTML of the first page only. For React it is no script to look after.
      type={typeof window === 'undefined' ? 'text/javascript' : 'text/plain'}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{
        __html: `window.__webpack_nonce__=${JSON.stringify(nonce ?? '')};requestAnimationFrame(function(){setTimeout(function(){${prepare}})})`,
      }}
    />
  );
}
