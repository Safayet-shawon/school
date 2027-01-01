'use client';

import { useTranslations } from 'next-intl';
import { useFormContext, useWatch } from 'react-hook-form';
import type { CommunicationOptions } from '@/api/types';
import { Checkbox } from '@/design-system/components/choice';
import { FieldError } from '@/design-system/components/field';
import { useLocalized } from '@/i18n/localized';
import { useErrorText } from '@/shared/forms/use-error-text';
import type { NoticeValues } from './schema';

/**
 * Whole classes or single sections. A class that is chosen as a whole takes its sections along, so
 * they are not asked for a second time.
 */
export function PlacesField({ classes }: { classes: CommunicationOptions['classes'] }) {
  const t = useTranslations('Leadership.editor');
  const localized = useLocalized();
  const words = useErrorText('Leadership.errors');
  const { setValue, control, formState } = useFormContext<NoticeValues>();
  const classIds = useWatch({ control, name: 'classIds' });
  const sectionIds = useWatch({ control, name: 'sectionIds' });
  const set = (name: 'classIds' | 'sectionIds', value: string[]) =>
    setValue(name, value, { shouldDirty: true, shouldValidate: formState.isSubmitted });
  const change = (list: string[], id: string, on: boolean) =>
    on ? [...list, id] : list.filter((value) => value !== id);
  const problem = formState.errors.sectionIds?.message ?? formState.errors.classIds?.message;
  return (
    <fieldset>
      <legend className="text-label font-semibold">{t('places')}</legend>
      <p className="text-caption text-ink-muted">{t('placesHint')}</p>
      <div className="mt-2 max-h-96 divide-y divide-line overflow-y-auto rounded-control border border-line px-3">
        {classes.map((row) => {
          const all = classIds.includes(row.id);
          const name = localized(row.name);
          return (
            <div key={row.id} role="group" aria-label={name} className="py-1">
              {row.whole ? (
                <Checkbox
                  label={t('wholeClass', { name })}
                  checked={all}
                  onCheckedChange={(checked) => {
                    set('classIds', change(classIds, row.id, checked === true));
                    const own = new Set(row.sections.map(({ id }) => id));
                    set(
                      'sectionIds',
                      sectionIds.filter((id) => !own.has(id)),
                    );
                  }}
                />
              ) : (
                <p className="pt-2 font-medium">{name}</p>
              )}
              {all ? null : (
                <div className="grid gap-x-4 pl-8 sm:grid-cols-2">
                  {row.sections.map((section) => (
                    <Checkbox
                      key={section.id}
                      label={localized(section.name)}
                      checked={sectionIds.includes(section.id)}
                      onCheckedChange={(checked) =>
                        set('sectionIds', change(sectionIds, section.id, checked === true))
                      }
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 empty:hidden">
        <FieldError message={words(problem)} />
      </div>
    </fieldset>
  );
}
