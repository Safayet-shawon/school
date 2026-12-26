import type { LocalizedText, Session } from '@/api/types';
import { createDataset } from '../data/seed';
import { accountsIn, inactiveIn, sessionFor } from '../data/sessions';
import { demoDate } from './school';

export { demoPassword, demoRecoveryCode } from './credentials';

/** The accounts of one school as the demo starts, Zerosoft26 staff last. */
export const accountsAt = (slug: string, today = demoDate): Session[] =>
  accountsIn(createDataset(slug), today);

export const suspendedAt = (slug: string): Session[] => inactiveIn(createDataset(slug), demoDate);

/** Who a user ID is at one school as the demo starts. */
export const sessionAt = (slug: string, userId: string | undefined, today = demoDate) =>
  sessionFor(createDataset, slug, userId, today);

/** The code printed on a card, or a Zerosoft26 staff number. */
export const signInIdOf = (session: Session) =>
  session.membership?.institutionalId ?? session.platform?.staffId ?? '';

export const titleOf = (session: Session): LocalizedText =>
  session.membership?.title ?? session.platform?.title ?? session.user.name;
