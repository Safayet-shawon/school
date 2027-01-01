import * as z from 'zod/mini';
import type {
  Audience,
  CommunicationChannel,
  CommunicationNotice,
  CommunicationNoticeCreation,
  CommunicationTarget,
  LocalizedText,
  RoleId,
} from '@/api/types';
import { day, ids, maybe } from '@/shared/forms/schemas';

export const audiences = [
  'everyone',
  'students',
  'guardians',
  'staff',
] as const satisfies readonly Audience[];
export const channels = ['sms', 'email', 'push'] as const satisfies readonly CommunicationChannel[];
export const mostTitle = 90;
export const mostBody = 4000;

/** The form. `reach` is only a question on the screen: the whole school, or parts of it. */
export interface NoticeValues {
  templateId: string | null;
  audience: Audience;
  reach: 'all' | 'places';
  classIds: string[];
  sectionIds: string[];
  roles: string[];
  channels: string[];
  title: LocalizedText;
  body: LocalizedText;
  publishOn: string;
  important: boolean;
}

const words = (most: number) => {
  const one = z.string().check(z.trim(), z.maxLength(most, 'too_long_notice'));
  // A draft may wait for its second language. Going out without it is refused later on.
  return z
    .object({ en: one, bn: one })
    .check(z.refine((value) => Boolean(value.en || value.bn), 'required'));
};

export const noticeSchema = (today: string) =>
  z
    .object({
      templateId: maybe(),
      audience: z.enum(audiences),
      reach: z.enum(['all', 'places']),
      classIds: ids(),
      sectionIds: ids(),
      roles: ids(),
      channels: ids(),
      title: words(mostTitle),
      body: words(mostBody),
      publishOn: day().check(z.refine((value) => value >= today, 'past')),
      important: z.boolean(),
    })
    .check(
      z.refine(
        (value) => value.reach === 'all' || value.classIds.length + value.sectionIds.length > 0,
        { error: 'nothing_chosen', path: ['sectionIds'] },
      ),
    );

/** Only what fits the choice above it is sent. What was ticked before stays in the form. */
export const targetFrom = (
  values: Pick<
    NoticeValues,
    'audience' | 'reach' | 'classIds' | 'sectionIds' | 'roles' | 'channels'
  >,
): CommunicationTarget => ({
  audience: values.audience,
  classIds: values.reach === 'places' ? values.classIds : [],
  sectionIds: values.reach === 'places' ? values.sectionIds : [],
  roles: values.audience === 'staff' ? (values.roles as RoleId[]) : [],
  channels: channels.filter((channel) => values.channels.includes(channel)),
});

export const contentFrom = (
  values: NoticeValues,
): Omit<CommunicationNoticeCreation, 'submissionKey'> => ({
  ...targetFrom(values),
  title: values.title,
  body: values.body,
  publishOn: values.publishOn,
  important: values.important,
  templateId: values.templateId,
});

export const emptyNotice = (today: string, whole: boolean): NoticeValues => ({
  templateId: null,
  audience: 'guardians',
  reach: whole ? 'all' : 'places',
  classIds: [],
  sectionIds: [],
  roles: [],
  channels: ['push'],
  title: { en: '', bn: '' },
  body: { en: '', bn: '' },
  publishOn: today,
  important: false,
});

export const valuesOf = (notice: CommunicationNotice, today: string): NoticeValues => ({
  templateId: notice.templateId,
  audience: notice.audience,
  reach: notice.classIds.length + notice.sectionIds.length > 0 ? 'places' : 'all',
  classIds: notice.classIds,
  sectionIds: notice.sectionIds,
  roles: notice.roles,
  channels: notice.channels,
  title: notice.title,
  body: notice.body,
  // A day that has passed cannot be kept.
  publishOn: notice.publishOn < today ? today : notice.publishOn,
  important: notice.important,
});
