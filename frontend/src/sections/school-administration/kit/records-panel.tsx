'use client';

import {
  Archive,
  CalendarRange,
  ClipboardList,
  ArchiveRestore,
  EllipsisVertical,
  History,
  FileSearch,
  PencilLine,
  Plus,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type ComponentType, type ReactNode } from 'react';
import { toProblem } from '@/api/problem';
import type { RecordKey, RecordQuery, RecordRow } from '@/api/services/records';
import type { Permission } from '@/api/types';
import { Button, IconButton } from '@/design-system/components/button';
import { DataTable, type Column } from '@/design-system/components/data-table';
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from '@/design-system/components/menu';
import { toast } from '@/design-system/components/toast';
import { Link } from '@/i18n/navigation';
import { useCan, useCanAnywhere } from '@/platform/workspace-context';
import { firstRecords } from './first-view';
import { RecordDialog } from './lazy-dialogs';
import { ListPanel, useList } from './list-panel';
import type { FilterValues, ListFilterDefinition } from './list-tools';
import { useRecords, useRecordStatus } from './queries';
import { StatusBadge, type AnyStatus } from './status-badge';

export interface RecordFormProps<K extends RecordKey> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  record: RecordRow<K> | null;
  /** The filters of the list behind the form, so a new record starts in the same place. */
  filters: FilterValues;
}

/** Sections and subject plans can be managed by someone who was given one part of the school. */
const inParts: readonly RecordKey[] = ['sections', 'mappings'];

/** The published lessons and the syllabus of a record, for whoever may see them. */
const places: Partial<Record<RecordKey, { routine?: string; syllabus?: string }>> = {
  campuses: { routine: 'campusId' },
  shifts: { routine: 'shiftId' },
  classes: { routine: 'classId', syllabus: 'classId' },
  sections: { routine: 'sectionId' },
  rooms: { routine: 'roomId' },
  subjects: { syllabus: 'subjectId' },
};

export function useMayManage(resource: RecordKey) {
  const everywhere = useCan();
  const anywhere = useCanAnywhere();
  const permission: Permission =
    resource === 'events'
      ? 'calendar.manage'
      : resource === 'campuses'
        ? 'settings.manage'
        : 'academics.manage';
  return (inParts.includes(resource) ? anywhere : everywhere)(permission);
}

/** Opens a form for a new or an existing record. Every opening starts from a clean form. */
export function useRecordForm<K extends RecordKey>() {
  const [state, setState] = useState<{ open: boolean; key: number; record: RecordRow<K> | null }>({
    open: false,
    key: 0,
    record: null,
  });
  return {
    show: (record: RecordRow<K> | null) =>
      setState(({ key }) => ({ open: true, key: key + 1, record })),
    props: {
      open: state.open,
      record: state.record,
      onOpenChange: (open: boolean) => setState((current) => ({ ...current, open })),
    },
    key: state.key,
  };
}

interface RecordsPanelProps<K extends RecordKey> {
  resource: K;
  title: string;
  /** Shown above the list when several lists share a page. */
  heading?: ReactNode;
  icon: LucideIcon;
  addLabel: string;
  empty: string;
  emptyBody?: string;
  searchLabel?: string;
  columns: readonly Column<RecordRow<K>>[];
  nameOf: (row: RecordRow<K>) => string;
  filters?: readonly ListFilterDefinition[];
  /** Chosen when the page opens. The person can change these. */
  initial?: FilterValues;
  /** Always applied and never shown. */
  fixed?: RecordQuery;
  /** False when the chosen filters leave nowhere to add to, such as a finished year. */
  mayAdd?: (filters: FilterValues) => boolean;
  /** Calendar dates have states of their own. Everything else is active or archived. */
  statuses?: { initial: string | undefined; all: string; options: readonly AnyStatus[] };
  /** Further items for the menu of a row. */
  extraActions?: (row: RecordRow<K>) => ReactNode;
  Form: ComponentType<RecordFormProps<K>>;
}

/** One list of the school's records: find, add, change, archive, and see what depends on what. */
export function RecordsPanel<K extends RecordKey>({
  resource,
  title,
  heading,
  icon,
  addLabel,
  empty,
  emptyBody,
  searchLabel,
  columns,
  nameOf,
  filters = [],
  initial = {},
  fixed = {},
  mayAdd = () => true,
  statuses,
  extraActions,
  Form,
}: RecordsPanelProps<K>) {
  const t = useTranslations('Admin');
  const mayManage = useMayManage(resource);
  const start: FilterValues = { status: statuses ? statuses.initial : 'active', ...initial };
  const list = useList(start);
  const { values } = list;
  const query = useRecords(resource, firstRecords({ ...fixed, ...list.query }));
  const form = useRecordForm<K>();

  const add =
    mayManage && mayAdd(values) ? (
      <Button onClick={() => form.show(null)} className="max-sm:w-full sm:ml-auto">
        <Plus aria-hidden />
        {addLabel}
      </Button>
    ) : null;

  const withStatus: Column<RecordRow<K>>[] = [
    ...columns,
    ...(values.status === 'active'
      ? []
      : [
          {
            key: 'status',
            header: t('common.status'),
            cell: (row: RecordRow<K>) => <StatusBadge status={row.status as AnyStatus} />,
          },
        ]),
    {
      key: 'actions',
      header: t('common.actions'),
      role: 'action',
      align: 'end',
      cell: (row) => (
        <RecordActions
          resource={resource}
          row={row}
          name={nameOf(row)}
          mayManage={mayManage}
          details={columns.map((column) => [column.header, column.cell(row)] as const)}
          onEdit={() => form.show(row)}
          extra={extraActions?.(row)}
        />
      ),
    },
  ];

  return (
    <ListPanel
      title={title}
      heading={heading}
      icon={icon}
      empty={empty}
      emptyBody={emptyBody}
      searchLabel={searchLabel}
      list={list}
      query={query}
      action={add}
      filters={[
        ...filters,
        {
          key: 'status',
          label: t('common.status'),
          all: statuses?.all ?? t('common.allStatuses'),
          options: (statuses?.options ?? (['active', 'archived'] as const)).map((value) => ({
            value,
            label: t(`status.${value}`),
          })),
        },
      ]}
      after={<Form key={form.key} {...form.props} filters={{ ...stringsOf(fixed), ...values }} />}
    >
      {(rows) => (
        <DataTable caption={title} columns={withStatus} rows={rows} getKey={(row) => row.id} />
      )}
    </ListPanel>
  );
}

const stringsOf = (query: RecordQuery): FilterValues =>
  Object.fromEntries(
    Object.entries(query).map(([key, value]) => [
      key,
      value === undefined ? undefined : String(value),
    ]),
  );

/** Edit is always one press away. Rarer actions wait in a menu. */
export function RecordActions<K extends RecordKey>({
  resource,
  row,
  name,
  mayManage,
  onEdit,
  details,
  extra,
}: {
  resource: K;
  row: RecordRow<K>;
  name: string;
  mayManage: boolean;
  onEdit: () => void;
  details?: readonly (readonly [string, ReactNode])[];
  extra?: ReactNode;
}) {
  const t = useTranslations('Admin.common');
  const problems = useTranslations('Problems');
  const maySeeHistory = useCan()('audit.view');
  const may = useCanAnywhere();
  const { routine, syllabus } = places[resource] ?? {};
  const [dialog, setDialog] = useState<{ open: boolean; mode: 'uses' | 'archive' | 'remove' }>({
    open: false,
    mode: 'uses',
  });
  const status = useRecordStatus(resource);
  const editable = mayManage && !row.locked;
  const archived = row.status === 'archived';
  const show = (mode: typeof dialog.mode) => setDialog({ open: true, mode });

  const restore = () =>
    status.mutate(
      { id: row.id, status: resource === 'events' ? 'scheduled' : 'active', version: row.version },
      {
        onSuccess: () => toast.success(t('restored', { name })),
        onError: (error) => toast.error(problems(toProblem(error).code)),
      },
    );

  return (
    <div className="flex items-center justify-end gap-1.5">
      {row.locked ? <span className="mr-2 text-label text-ink-muted">{t('closed')}</span> : null}
      {editable && !archived ? (
        <Button
          variant="secondary"
          size="sm"
          aria-label={t('editNamed', { name })}
          onClick={onEdit}
          className="max-md:flex-1"
        >
          <PencilLine aria-hidden />
          {t('edit')}
        </Button>
      ) : null}
      {editable && archived ? (
        <Button
          variant="secondary"
          size="sm"
          loading={status.isPending}
          onClick={restore}
          className="max-md:flex-1"
        >
          <ArchiveRestore aria-hidden />
          {t('restore')}
        </Button>
      ) : null}
      <Menu>
        <MenuTrigger asChild>
          <IconButton label={t('moreFor', { name })}>
            <EllipsisVertical aria-hidden />
          </IconButton>
        </MenuTrigger>
        <MenuContent align="end">
          <MenuItem icon={FileSearch} onSelect={() => show('uses')}>
            {t('details')}
          </MenuItem>
          {routine && may('timetables.view') ? (
            <MenuItem asChild>
              <Link href={`/admin/routines?${routine}=${encodeURIComponent(row.id)}`}>
                <CalendarRange className="size-4.5 shrink-0 text-ink-muted" aria-hidden />
                {t('routine')}
              </Link>
            </MenuItem>
          ) : null}
          {syllabus && may('curriculum.view') ? (
            <MenuItem asChild>
              <Link href={`/admin/syllabus?${syllabus}=${encodeURIComponent(row.id)}`}>
                <ClipboardList className="size-4.5 shrink-0 text-ink-muted" aria-hidden />
                {t('syllabus')}
              </Link>
            </MenuItem>
          ) : null}
          {maySeeHistory ? (
            <MenuItem asChild>
              <Link href={`/admin/activity?record=${encodeURIComponent(row.id)}`}>
                <History className="size-4.5 shrink-0 text-ink-muted" aria-hidden />
                {t('history')}
              </Link>
            </MenuItem>
          ) : null}
          {editable ? (
            <>
              <MenuSeparator />
              {extra}
              {archived ? null : (
                <MenuItem icon={Archive} onSelect={() => show('archive')}>
                  {t('archive')}
                </MenuItem>
              )}
              <MenuItem icon={Trash2} tone="danger" onSelect={() => show('remove')}>
                {t('remove')}
              </MenuItem>
            </>
          ) : null}
        </MenuContent>
      </Menu>
      <RecordDialog
        open={dialog.open}
        onOpenChange={(open) => setDialog((current) => ({ ...current, open }))}
        mode={dialog.mode}
        details={details}
        resource={resource}
        target={{ id: row.id, name, version: row.version, dependents: row.dependents }}
      />
    </div>
  );
}

/** The name and code of a record, which head its row on every list. */
export function RecordName({ name, code }: { name: string; code?: string }) {
  return (
    <span className="block">
      <span className="block font-semibold">{name}</span>
      {code ? <span className="block text-label text-ink-muted">{code}</span> : null}
    </span>
  );
}
