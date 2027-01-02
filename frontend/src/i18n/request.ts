import { hasLocale } from 'next-intl';
import { getRequestConfig } from 'next-intl/server';
import { getInstitution } from '@/platform/tenancy/server';
import { formats } from './formats';
import { routing } from './routing';

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  const [
    { default: base },
    { default: Admin },
    { default: records },
    { default: Planning },
    { default: Teaching },
    { default: Discipline },
    { default: Examinations },
    { default: Finance },
    { default: Inventory },
    { default: Portal },
    { default: Hr },
    { default: Assets },
    { default: Ai },
    { default: Leadership },
    { default: Platform },
    { timeZone },
  ] = await Promise.all([
    import(`../../messages/${locale}.json`),
    import(`../../messages/administration/${locale}.json`),
    import(`../../messages/student-records/${locale}.json`),
    import(`../../messages/academic-planning/${locale}.json`),
    import(`../../messages/teaching/${locale}.json`),
    import(`../../messages/discipline/${locale}.json`),
    import(`../../messages/examinations/${locale}.json`),
    import(`../../messages/finance/${locale}.json`),
    import(`../../messages/inventory/${locale}.json`),
    import(`../../messages/portal/${locale}.json`),
    import(`../../messages/hr/${locale}.json`),
    import(`../../messages/assets/${locale}.json`),
    import(`../../messages/ai/${locale}.json`),
    import(`../../messages/leadership/${locale}.json`),
    import(`../../messages/platform/${locale}.json`),
    getInstitution(),
  ]);
  const messages = {
    ...base,
    Admin,
    Planning,
    Teaching,
    Discipline,
    Examinations,
    Finance,
    Inventory,
    Portal,
    Hr,
    Assets,
    Ai,
    Leadership,
    Platform,
    ...records,
  };
  return { locale, messages, formats, timeZone };
});
