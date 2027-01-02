import type platform from '../../messages/platform/en.json';
import type planning from '../../messages/academic-planning/en.json';
import type administration from '../../messages/administration/en.json';
import type assets from '../../messages/assets/en.json';
import type ai from '../../messages/ai/en.json';
import type discipline from '../../messages/discipline/en.json';
import type examinations from '../../messages/examinations/en.json';
import type finance from '../../messages/finance/en.json';
import type hr from '../../messages/hr/en.json';
import type inventory from '../../messages/inventory/en.json';
import type leadership from '../../messages/leadership/en.json';
import type messages from '../../messages/en.json';
import type portal from '../../messages/portal/en.json';
import type records from '../../messages/student-records/en.json';
import type teaching from '../../messages/teaching/en.json';
import type { formats } from './formats';
import type { routing } from './routing';

declare module 'next-intl' {
  interface AppConfig {
    Locale: (typeof routing.locales)[number];
    Messages: typeof messages &
      typeof records & {
        Admin: typeof administration;
        Planning: typeof planning;
        Teaching: typeof teaching;
        Discipline: typeof discipline;
        Examinations: typeof examinations;
        Finance: typeof finance;
        Inventory: typeof inventory;
        Portal: typeof portal;
        Hr: typeof hr;
        Assets: typeof assets;
        Ai: typeof ai;
        Leadership: typeof leadership;
        Platform: typeof platform;
      };
    Formats: typeof formats;
  }
}
