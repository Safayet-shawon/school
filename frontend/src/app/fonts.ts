import { Manrope, Noto_Sans_Bengali } from 'next/font/google';

export const latin = Manrope({ subsets: ['latin'], variable: '--font-latin', display: 'swap' });

/** Not preloaded: English pages should not pay for it. The browser fetches it when Bengali appears. */
export const bengali = Noto_Sans_Bengali({
  subsets: ['bengali'],
  variable: '--font-bengali',
  display: 'swap',
  preload: false,
});
