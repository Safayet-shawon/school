import { Manrope, Noto_Sans_Bengali } from 'next/font/google';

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
