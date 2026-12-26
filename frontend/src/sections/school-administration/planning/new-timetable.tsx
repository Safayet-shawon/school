'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useFormContext } from 'react-hook-form';
import * as z from 'zod/mini';
import { timetablesService } from '@/api/services/planning';
import type { AcademicReference, PeriodTemplate, ReferenceItem } from '@/api/types';
import { Alert } from '@/design-system/components/states';
import { useLocalized } from '@/i18n/localized';
import { Link, useRouter } from '@/i18n/navigation';
import { useFormat } from '@/i18n/use-format';
import { scopesOf } from '@/platform/access/permissions';
import { reachesSection } from '@/platform/access/scopes';
import { useQueryKeys, useWorkspace } from '@/platform/workspace-context';
import { useChange, usePeriodTemplates, useTimetables } from '@/shared/academic-planning/queries';
import { SelectField } from '@/shared/forms/fields';
import { choice, maybe } from '@/shared/forms/schemas';
import { FormDrawer } from '@/shared/records/form-drawer';
import { isOpenYear } from '@/shared/records/reference';

const schema = z.object({ sectionId: choice(), templateId: choice(), copyFromId: maybe() });
type Values = z.infer<typeof schema>;

const fits = (template: PeriodTemplate, section: ReferenceItem | undefined) =>
  section !== undefined &&
  template.status === 'active' &&
  template.yearId === section.yearId &&
  template.shiftId === section.shiftId &&
  (template.campusId === null || template.campusId === section.campusId);

interface NewTimetableProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reference: AcademicReference;
  /** The section somebody came for. */
  sectionId?: string;
}

/** Starts a draft: empty, or as a copy of what the section has already. */
export function NewTimetable({ open, onOpenChange, reference, sectionId = '' }: NewTimetableProps) {
  const t = useTranslations('Planning.timetables');
  const router = useRouter();
  const client = useQueryClient();
  const keys = useQueryKeys();
  const templates = usePeriodTemplates();
  const create = useChange(timetablesService.create);
  if (!templates.data) return null;
  const section = reference.sections.find((item) => item.id === sectionId);
  return (
    <FormDrawer<Values>
      open={open}
      onOpenChange={onOpenChange}
      title={t('new')}
      description={t('newBody')}
      submitLabel={t('start')}
      schema={schema}
      values={{
        sectionId: section?.id ?? '',
        templateId: templates.data.find((item) => fits(item, section))?.id ?? '',
        copyFromId: null,
      }}
      onSubmit={async (values) => {
        const next = await create.mutateAsync(values);
        client.setQueryData(keys.admin.planning.timetable(next.id), next);
        router.push(`/admin/timetables/${next.id}`);
      }}
    >
      <Fields reference={reference} templates={templates.data} />
    </FormDrawer>
  );
}

function Fields({
  reference,
  templates,
}: {
  reference: AcademicReference;
  templates: readonly PeriodTemplate[];
}) {
  const t = useTranslations('Planning.timetables');
  const words = useTranslations('Admin.status');
  const localized = useLocalized();
  const format = useFormat();
  const { session } = useWorkspace();
  const { watch, setValue } = useFormContext<Values>();
  const sectionId = watch('sectionId');
  const years = new Set(reference.years.filter(isOpenYear).map((year) => year.id));
  const scopes = scopesOf(session, 'timetables.manage');
  const sections = reference.sections.filter((item) => {
    const { id, classId, shiftId, campusId, yearId } = item;
    if (item.status !== 'active' || !yearId || !years.has(yearId)) return false;
    const facts = { id, yearId, classId: classId!, shiftId: shiftId!, campusId: campusId! };
    return scopes.some((scope) => reachesSection(scope, facts));
  });
  const section = sections.find((item) => item.id === sectionId);
  const offered = templates.filter((item) => fits(item, section));
  const versions = useTimetables({ page: 1, pageSize: 20, sectionId: sectionId || 'none' });
  const earlier = sectionId ? (versions.data?.items ?? []) : [];
  const several = new Set(sections.map((item) => item.yearId)).size > 1;
  const year = (id?: string) => reference.years.find((item) => item.id === id);
  return (
    <>
      <SelectField
        name="sectionId"
        label={t('section')}
        required
        options={sections.map((item) => ({
          value: item.id,
          label: localized(item.name),
          detail: several && item.yearId ? localized(year(item.yearId)!.name) : undefined,
        }))}
        onChoose={(value) => {
          const next = sections.find((item) => item.id === value);
          setValue('templateId', templates.find((item) => fits(item, next))?.id ?? '');
          setValue('copyFromId', null);
        }}
      />
      {section && offered.length === 0 ? (
        <Alert tone="warning" title={t('noTemplate')}>
          <Link href="/admin/periods" className="font-semibold text-primary hover:underline">
            {t('toPeriods')}
          </Link>
        </Alert>
      ) : (
        <SelectField
          name="templateId"
          label={t('template')}
          hint={t('templateHint')}
          required
          disabled={!section}
          options={offered.map((item) => ({ value: item.id, label: localized(item.name) }))}
        />
      )}
      {earlier.length > 0 ? (
        <SelectField
          name="copyFromId"
          label={t('copy')}
          hint={t('copyHint')}
          noneLabel={t('empty')}
          options={earlier.map((item) => ({
            value: item.id,
            label: t('version', { number: format.number(item.revision) }),
            detail: words(item.state),
          }))}
        />
      ) : null}
    </>
  );
}
