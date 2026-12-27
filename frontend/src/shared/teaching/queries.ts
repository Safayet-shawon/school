'use client';

import { useQuery } from '@tanstack/react-query';
import { teachingService } from '@/api/services/teaching';
import { useQueryKeys } from '@/platform/workspace-context';

const useKeys = () => useQueryKeys().admin.teaching;

/** A day moves on by itself, so it is read again now and then while it is open. */
const refetchInterval = 5 * 60_000;

export function useTeachingDay() {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.day,
    queryFn: ({ signal }) => teachingService.day(signal),
    refetchInterval,
  });
}

export function useOwnClasses() {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.classes,
    queryFn: ({ signal }) => teachingService.classes(signal),
  });
}

export function useOwnClass(sectionId: string) {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.class(sectionId),
    queryFn: ({ signal }) => teachingService.class(sectionId, signal),
  });
}

export function useClassroom(lessonId: string) {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.classroom(lessonId),
    queryFn: ({ signal }) => teachingService.classroom(lessonId, signal),
    refetchInterval,
  });
}

export function useFollowUp(homeworkId: string) {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.followUp(homeworkId),
    queryFn: ({ signal }) => teachingService.followUp(homeworkId, signal),
  });
}
