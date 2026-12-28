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
    ...records,
  };
  return { locale, messages, formats, timeZone };
});
