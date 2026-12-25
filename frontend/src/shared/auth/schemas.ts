import type { useTranslations } from 'next-intl';
import * as z from 'zod/mini';

type Translate = ReturnType<typeof useTranslations<'Auth'>>;

export const loginSchema = (t: Translate) =>
  z.object({
    institutionalId: z.string().check(z.trim(), z.minLength(1, t('idRequired'))),
    password: z.string().check(z.minLength(1, t('passwordRequired'))),
  });

export const recoverySchema = (t: Translate) =>
  z.object({ institutionalId: z.string().check(z.trim(), z.minLength(1, t('idRequired'))) });

export const resetSchema = (t: Translate) =>
  z.object({
    code: z.string().check(z.trim(), z.regex(/^\d{6}$/, t('codeInvalid'))),
    newPassword: z.string().check(z.minLength(8, t('passwordTooShort'))),
  });
