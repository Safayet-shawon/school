'use client';

import { useTranslations } from 'next-intl';
import { useDeferredValue } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import type { NamedRef, PublicAdmission } from '@/api/types';
import { Badge } from '@/design-system/components/badge';
import { Alert } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { RadioField } from '@/shared/forms/fields';
import { seatTones } from '../admission-page';
import { optionsFor, settle, type ApplyValues, type Choice } from '../form-rules';

/** Class first, then only the groups, shifts and campuses that class really has. */
export function ChoiceStep({ admission }: { admission: PublicAdmission }) {
  const t = useTranslations('Apply');
  const records = useTranslations('Records');
  const localized = useLocalized();
  const { control, getFieldState, getValues, setValue, clearErrors } =
    useFormContext<ApplyValues>();
  // Watched here and not on the form, so an answer draws this step again and not the whole page.
  // The form holds an answer at once and its card is marked first. The questions that follow
  // from it are drawn right after, because on a slow phone they would hold back the mark.
  const choice = useDeferredValue(useWatch({ control, name: 'choice' }));
  const offer = admission.offers.find((item) => item.class.id === choice.classId);
  const choices = offer?.choices ?? [];
  const options = optionsFor(choices, choice);
  const found = choices.find(
    (item) =>
      (item.group?.id ?? null) === choice.groupId &&
      item.shift.id === choice.shiftId &&
      item.campus.id === choice.campusId,
  );

  const answer = (change: Partial<Choice>) => {
    // From the form, which may be one answer ahead of what is drawn.
    const next = { ...getValues('choice'), ...change };
    const own = admission.offers.find((item) => item.class.id === next.classId);
    setValue('choice', settle(own?.choices ?? [], next), { shouldDirty: true });
    if (getFieldState('choice').error) clearErrors('choice');
  };
  const cards = (items: readonly NamedRef[]) =>
    items.map(({ id, name }) => ({ value: id, label: localized(name) }));

  const more = [
    { key: 'groupId', label: records('group'), items: options.groups, open: true },
    {
      key: 'shiftId',
      label: records('shift'),
      items: options.shifts,
      open: options.groups.length === 0 || choice.groupId !== null,
    },
    {
      key: 'campusId',
      label: records('campus'),
      items: options.campuses,
      open: choice.shiftId !== '',
    },
  ] as const;

  return (
    <>
      <RadioField
        name="choice.classId"
        label={records('class')}
        required
        columns="grid-cols-2 sm:grid-cols-3"
        options={cards(admission.offers.map((item) => item.class))}
        onChoose={(classId) => answer({ classId })}
      />
      {more.map(({ key, label, items, open }) => {
        if (!offer || !open || items.length === 0) return null;
        if (items.length === 1) {
          return (
            <dl key={key}>
              <dt className="text-label font-semibold">{label}</dt>
              <dd className="mt-0.5">
                {localized(items[0]!.name)}
                <span className="ml-2 text-label text-ink-muted">{t('onlyChoice')}</span>
              </dd>
            </dl>
          );
        }
        return (
          <RadioField
            key={key}
            name={`choice.${key}`}
            label={label}
            required
            columns="sm:grid-cols-3"
            options={cards(items)}
            onChoose={(value) => answer({ [key]: value })}
          />
        );
      })}
      {found ? (
        <div role="status" className="border-t border-line pt-4">
          {found.seats === 'full' ? (
            <Alert tone="warning" title={t('seats_full')}>
              {t('fullBody')}
            </Alert>
          ) : (
            <Badge tone={seatTones[found.seats]}>{t(`seats_${found.seats}`)}</Badge>
          )}
        </div>
      ) : null}
    </>
  );
}
