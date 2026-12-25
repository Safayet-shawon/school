import type { Formats } from 'next-intl';

/** Institutions in scope today are all in Bangladesh. Move to tenant config when that changes. */
export const timeZone = 'Asia/Dhaka';

export const formats = {
  dateTime: {
    fullDate: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
    date: { day: 'numeric', month: 'short', year: 'numeric' },
    dayMonth: { day: 'numeric', month: 'short' },
    weekday: { weekday: 'long', day: 'numeric', month: 'short' },
    time: { hour: 'numeric', minute: '2-digit', hour12: true },
  },
  number: {
    integer: { maximumFractionDigits: 0 },
    percent: { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 },
    signed: { signDisplay: 'exceptZero', maximumFractionDigits: 1 },
  },
} satisfies Formats;

export const regionFor = (locale: string) => (locale === 'bn' ? 'bn-BD' : 'en-GB');

/** Bangla names the part of the day where English writes am or pm. */
export const formatsFor = (locale: string): typeof formats =>
  locale === 'bn'
    ? {
        ...formats,
        dateTime: {
          ...formats.dateTime,
          time: { ...formats.dateTime.time, dayPeriod: 'short' } as typeof formats.dateTime.time,
        },
      }
    : formats;
