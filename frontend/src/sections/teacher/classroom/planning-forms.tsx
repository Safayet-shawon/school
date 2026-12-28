'use client';

import type { LessonPlan } from '@/api/types';
import { HomeworkForm } from '@/shared/academic-planning/plans/homework-form';
import { LessonPlanForm } from '@/shared/academic-planning/plans/lesson-plan-form';
import { usePlanningOptions } from '@/shared/academic-planning/queries';

interface PlanningFormsProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  what: 'plan' | 'homework';
  plan: LessonPlan | null;
  start: { course: string; date: string };
}

/** The forms of the planning page, opened for this lesson. */
export function PlanningForms({ what, plan, ...dialog }: PlanningFormsProps) {
  const options = usePlanningOptions().data;
  if (!options) return null;
  return what === 'plan' ? (
    <LessonPlanForm {...dialog} options={options} plan={null} />
  ) : (
    <HomeworkForm {...dialog} options={options} homework={null} plan={plan} />
  );
}
