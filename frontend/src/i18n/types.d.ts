import type planning from '../../messages/academic-planning/en.json';
import type administration from '../../messages/administration/en.json';
import type messages from '../../messages/en.json';
import type records from '../../messages/student-records/en.json';
import type { formats } from './formats';
import type { routing } from './routing';

declare module 'next-intl' {
  interface AppConfig {
    Locale: (typeof routing.locales)[number];
    Messages: typeof messages &
      typeof records & { Admin: typeof administration; Planning: typeof planning };
    Formats: typeof formats;
  }
}
