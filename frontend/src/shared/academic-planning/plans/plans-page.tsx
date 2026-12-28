'use client';

import { NotebookPen, NotebookText, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import type { Homework, LessonPlan, PageInfo, PlanningOptions } from '@/api/types';
import { Button } from '@/design-system/components/button';
import { Card } from '@/design-system/components/card';
import { SkeletonRows } from '@/design-system/components/states';
import { Segmented } from '@/design-system/components/tabs';
import { whenOpened } from '@/design-system/lib/when-opened';
import { useLocalized } from '@/i18n/localized';
import { useFormat } from '@/i18n/use-format';
import { useCanAnywhere, useWorkspace } from '@/platform/workspace-context';
import {
  EmptyList,
  ListPagination,
  ListToolbar,
  type FilterValues,
} from '@/shared/records/list-tools';
import { PageHeader } from '@/shared/records/page-header';
import { PageTabs } from '@/shared/records/page-tabs';
import { addDays } from '@/shared/school-time';
import { QueryView } from '@/shared/shell/query-view';
import { followUpStates } from '@/shared/teaching/follow-up-badge';
import { DateSteps } from '../date-steps';
import { datesOf } from '../dates';
import { MonthView, type MonthDay } from '../month-view';
import { useHomework, useLessonPlans, usePlanningCalendar, usePlanningOptions } from '../queries';
import { courseIds, courseKey } from './course-fields';
import { HomeworkItem, LessonPlanItem } from './plan-items';

const LessonPlanForm = whenOpened(() =>
  import('./lesson-plan-form').then((module) => module.LessonPlanForm),
);
const HomeworkForm = whenOpened(() =>
  import('./homework-form').then((module) => module.HomeworkForm),
);

const FollowUpForm = whenOpened(() =>
  import('@/shared/teaching/follow-up-form').then((module) => module.FollowUpForm),
);

type Asked =
  | { what: 'followUp'; homework: Homework }
  | { what: 'plan'; plan: LessonPlan | null; date?: string; course?: string }
  | {
      what: 'homework';
      homework: Homework | null;
      plan?: LessonPlan;
      date?: string;
      course?: string;
    };
type Open = (asked: Asked) => void;

const pageSize = 10;
const statuses = ['draft', 'published', 'archived'] as const;

export function PlansPage() {
  const t = useTranslations('Planning.plans');
  const common = useTranslations('Common');
  const query = usePlanningOptions();
  const manages = useCanAnywhere()('planning.manage');
  const [form, setForm] = useState<{ key: number; open: boolean; asked: Asked }>({
    key: 0,
    open: false,
    asked: { what: 'plan', plan: null },
  });
  const show: Open = (asked) => setForm(({ key }) => ({ key: key + 1, open: true, asked }));
  const { asked } = form;
  const drawer = {
    open: form.open,
    onOpenChange: (open: boolean) => setForm((now) => ({ ...now, open })),
  };
  const dialog = {
    ...drawer,
    start: asked.what === 'followUp' ? {} : { course: asked.course, date: asked.date },
  };
  return (
    <>
      <PageHeader title={t('title')} description={t('description')} />
      <QueryView
        query={query}
        loading={
          <Card>
            <SkeletonRows rows={6} label={common('loading')} />
          </Card>
        }
      >
        {(options) => {
          const mayAdd = manages && options.courses.length > 0;
          return (
            <>
              <PageTabs
                label={t('title')}
                tabs={[
                  {
                    value: 'lessons',
                    label: t('plansTab'),
                    content: <Plans options={options} mayAdd={mayAdd} show={show} />,
                  },
                  {
                    value: 'homework',
                    label: t('homeworkTab'),
                    content: <HomeworkList options={options} mayAdd={mayAdd} show={show} />,
                  },
                  {
                    value: 'calendar',
                    label: t('calendarTab'),
                    content: <Calendar options={options} mayAdd={mayAdd} show={show} />,
                  },
                ]}
              />
              {asked.what === 'followUp' ? (
                <FollowUpForm
                  key={`follow ${form.key}`}
                  {...drawer}
                  homeworkId={asked.homework.id}
                  title={asked.homework.title}
                />
              ) : asked.what === 'plan' ? (
                <LessonPlanForm
                  key={`plan ${form.key}`}
                  {...dialog}
                  options={options}
                  plan={asked.plan}
                />
              ) : (
                <HomeworkForm
                  key={`homework ${form.key}`}
                  {...dialog}
                  options={options}
                  homework={asked.homework}
                  plan={asked.plan}
                />
              )}
            </>
          );
        }}
      </QueryView>
    </>
  );
}

interface TabProps {
  options: PlanningOptions;
  mayAdd: boolean;
  show: Open;
}

/** Coming plans first. Earlier ones are one press away and stay readable. */
function useWindow(options: PlanningOptions) {
  const [when, setWhen] = useState<'coming' | 'earlier'>('coming');
  const [values, setValues] = useState<FilterValues>({});
  const [page, setPage] = useState(1);
  const chosen = values.course ? courseIds(values.course) : {};
  return {
    when,
    setWhen: (next: 'coming' | 'earlier') => {
      setWhen(next);
      setPage(1);
    },
    values,
    setValue: (key: string, value: string | undefined) => {
      setValues((now) => ({ ...now, [key]: value }));
      setPage(1);
    },
    clear: () => {
      setValues({});
      setPage(1);
    },
    filtered: Object.values(values).some(Boolean),
    setPage,
    query: {
      page,
      pageSize,
      ...chosen,
      ...(when === 'coming' ? { from: options.today } : { to: addDays(options.today, -1) }),
      status: statuses.find((item) => item === values.status),
    },
  };
}

function useCourseFilters(options: PlanningOptions) {
  const t = useTranslations('Planning.plans');
  const words = useTranslations('Admin');
  const localized = useLocalized();
  return [
    {
      key: 'course',
      label: t('course'),
      all: t('allCourses'),
      options: options.courses.map((item) => ({
        value: courseKey(item.section.id, item.subject.id),
        label: `${localized(item.section.name)}, ${localized(item.subject.name)}`,
      })),
    },
    {
      key: 'status',
      label: words('common.status'),
      all: words('common.allStatuses'),
      options: statuses.map((value) => ({ value, label: words(`status.${value}`) })),
    },
  ];
}

function PlanCard({
  title,
  view,
  filters,
  add,
  children,
}: {
  title: string;
  view: ReturnType<typeof useWindow>;
  filters: ReturnType<typeof useCourseFilters>;
  add: ReactNode;
  children: ReactNode;
}) {
  const t = useTranslations('Planning.plans');
  return (
    <Card aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5 md:px-6">
        <Segmented
          label={t('when')}
          value={view.when}
          onValueChange={view.setWhen}
          options={[
            { value: 'coming', label: t('coming') },
            { value: 'earlier', label: t('earlier') },
          ]}
        />
        {add}
      </div>
      <ListToolbar
        filters={filters}
        values={view.values}
        onChange={view.setValue}
        onClear={view.filtered ? view.clear : undefined}
      />
      {children}
    </Card>
  );
}

function Rows<Row>({
  data,
  busy,
  onPage,
  children,
}: {
  data: { items: readonly Row[]; pageInfo: PageInfo };
  busy: boolean;
  onPage: (page: number) => void;
  children: (row: Row) => ReactNode;
}) {
  return (
    <div aria-busy={busy} className="transition-opacity aria-busy:opacity-60">
      <ul className="divide-y divide-line">{data.items.map(children)}</ul>
      <ListPagination pageInfo={data.pageInfo} onPageChange={onPage} />
    </div>
  );
}

function Plans({ options, mayAdd, show }: TabProps) {
  const t = useTranslations('Planning.plans');
  const common = useTranslations('Common');
  const view = useWindow(options);
  const filters = useCourseFilters(options);
  const query = useLessonPlans(view.query);
  return (
    <PlanCard
      title={t('plansTab')}
      view={view}
      filters={filters}
      add={
        mayAdd ? (
          <Button
            className="max-sm:w-full"
            onClick={() => show({ what: 'plan', plan: null, course: view.values.course })}
          >
            <Plus aria-hidden />
            {t('newPlan')}
          </Button>
        ) : null
      }
    >
      <QueryView query={query} loading={<SkeletonRows rows={5} label={common('loading')} />}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyList
              filtered={view.filtered}
              onClear={view.clear}
              icon={NotebookText}
              title={t('noPlans')}
              description={t(mayAdd ? 'noPlansBody' : 'noPlansRead')}
            />
          ) : (
            <Rows data={data} busy={query.isPlaceholderData} onPage={view.setPage}>
              {(plan) => <PlanRow key={plan.id} plan={plan} show={show} />}
            </Rows>
          )
        }
      </QueryView>
    </PlanCard>
  );
}

const PlanRow = ({ plan, show }: { plan: LessonPlan; show: Open }) => (
  <LessonPlanItem
    plan={plan}
    onEdit={() => show({ what: 'plan', plan })}
    onHomework={() => show({ what: 'homework', homework: null, plan })}
  />
);

function HomeworkList({ options, mayAdd, show }: TabProps) {
  const t = useTranslations('Planning.plans');
  const words = useTranslations('Planning.followUp');
  const common = useTranslations('Common');
  const view = useWindow(options);
  const filters = useCourseFilters(options);
  const kind = (['homework', 'classwork'] as const).find((item) => item === view.values.kind);
  const followUp = followUpStates.find((item) => item === view.values.followUp);
  const query = useHomework({ ...view.query, kind, followUp });
  return (
    <PlanCard
      title={t('homeworkTab')}
      view={view}
      filters={[
        ...filters,
        {
          key: 'kind',
          label: t('kind'),
          all: t('bothKinds'),
          options: [
            { value: 'homework', label: t('homework') },
            { value: 'classwork', label: t('classwork') },
          ],
        },
        {
          key: 'followUp',
          label: words('filter'),
          all: words('anyState'),
          options: followUpStates.map((value) => ({ value, label: words(`state_${value}`) })),
        },
      ]}
      add={
        mayAdd ? (
          <Button
            className="max-sm:w-full"
            onClick={() => show({ what: 'homework', homework: null, course: view.values.course })}
          >
            <Plus aria-hidden />
            {t('newHomework')}
          </Button>
        ) : null
      }
    >
      <QueryView query={query} loading={<SkeletonRows rows={5} label={common('loading')} />}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyList
              filtered={view.filtered}
              onClear={view.clear}
              icon={NotebookPen}
              title={t('noHomework')}
              description={t(mayAdd ? 'noHomeworkBody' : 'noPlansRead')}
            />
          ) : (
            <Rows data={data} busy={query.isPlaceholderData} onPage={view.setPage}>
              {(homework) => (
                <HomeworkItem
                  key={homework.id}
                  homework={homework}
                  onEdit={() => show({ what: 'homework', homework })}
                  onFollowUp={() => show({ what: 'followUp', homework })}
                />
              )}
            </Rows>
          )
        }
      </QueryView>
    </PlanCard>
  );
}

function Calendar({ options, mayAdd, show }: TabProps) {
  const t = useTranslations('Planning.plans');
  const schedule = useTranslations('Planning.schedule');
  const common = useTranslations('Common');
  const { weekStartsOn } = useWorkspace().institution;
  const [day, setDay] = useState(options.today);
  const query = usePlanningCalendar(datesOf('month', day, weekStartsOn));
  return (
    <div className="grid grid-cols-1 gap-4">
      <Card aria-label={t('calendarTab')}>
        <div className="border-b border-line px-4 py-3.5 md:px-6">
          <DateSteps
            span="month"
            day={day}
            today={options.today}
            weekStartsOn={weekStartsOn}
            onChange={setDay}
          />
        </div>
        <QueryView query={query} loading={<SkeletonRows rows={6} label={common('loading')} />}>
          {(days) => (
            <MonthView
              month={day.slice(0, 7)}
              today={options.today}
              caption={t('calendarTab')}
              value={day}
              onDay={setDay}
              days={days.map((item): MonthDay => ({
                date: item.date,
                open: item.open,
                facts: [
                  item.lessons > 0 && {
                    key: 'lessons',
                    text: schedule('lessons', { count: item.lessons }),
                  },
                  item.lessonPlans > 0 && {
                    key: 'plans',
                    text: t('planCount', { count: item.lessonPlans }),
                    tone: 'strong' as const,
                  },
                  item.homeworkDue > 0 && {
                    key: 'due',
                    text: t('dueCount', { count: item.homeworkDue }),
                    tone: 'warning' as const,
                  },
                ].filter((fact) => fact !== false),
              }))}
            />
          )}
        </QueryView>
      </Card>
      <DayPlans day={day} mayAdd={mayAdd} show={show} />
    </div>
  );
}

/** What is planned for, and due on, the day chosen in the calendar. */
function DayPlans({ day, mayAdd, show }: { day: string; mayAdd: boolean; show: Open }) {
  const t = useTranslations('Planning.plans');
  const common = useTranslations('Common');
  const format = useFormat();
  const plans = useLessonPlans({ from: day, to: day, page: 1, pageSize: 50 });
  const homework = useHomework({ from: day, to: day, page: 1, pageSize: 50 });
  const title = format.dateTime(new Date(`${day}T12:00:00Z`), 'fullDate');
  return (
    <Card aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5 md:px-6">
        <h2 aria-live="polite" className="text-heading font-semibold">
          {title}
        </h2>
        {mayAdd ? (
          <Button
            variant="secondary"
            className="max-sm:w-full"
            onClick={() => show({ what: 'plan', plan: null, date: day })}
          >
            <Plus aria-hidden />
            {t('newPlan')}
          </Button>
        ) : null}
      </div>
      <QueryView query={plans} loading={<SkeletonRows rows={2} label={common('loading')} />}>
        {(planned) => {
          const due = (homework.data?.items ?? []).filter((item) => item.dueOn === day);
          return planned.items.length + due.length === 0 ? (
            <p className="px-4 py-6 text-ink-secondary md:px-6">{t('nothingThatDay')}</p>
          ) : (
            <ul className="divide-y divide-line">
              {planned.items.map((plan) => (
                <PlanRow key={plan.id} plan={plan} show={show} />
              ))}
              {due.map((item) => (
                <HomeworkItem
                  key={item.id}
                  homework={item}
                  onEdit={() => show({ what: 'homework', homework: item })}
                  onFollowUp={() => show({ what: 'followUp', homework: item })}
                />
              ))}
            </ul>
          );
        }}
      </QueryView>
    </Card>
  );
}
