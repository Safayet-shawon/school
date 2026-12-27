import { Manrope, Noto_Sans_Bengali } from 'next/font/google';
import localFont from 'next/font/local';

/** The stand-in while it loads is named in base.css, because only English pages need it. */
export const latin = Manrope({
  subsets: ['latin'],
  variable: '--font-latin',
  display: 'swap',
  adjustFontFallback: false,
});

/**
 * Not preloaded: English pages should not pay for it. The browser fetches it when Bengali
 * appears. Until then a Bengali font of the device is named, since a browser that has to
 * search for one itself holds back the first text on a slow phone.
 */
export const bengali = Noto_Sans_Bengali({
  subsets: ['bengali'],
  variable: '--font-bengali',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  fallback: ['Nirmala UI', 'Kohinoor Bangla', 'Bangla Sangam MN'],
});

/**
 * Only the letters of the word "বাংলা" on the language button, semibold, cut from Noto Sans
 * Bengali (SIL Open Font License 1.1). The word is all the Bengali many English pages have,
 * and the whole font for it would hold back their scripts.
 */
export const banglaWord = localFont({
  src: './bangla-word.ttf',
  weight: '600',
  variable: '--font-bangla-word',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
});
