'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  examinationService as service,
  type AdmitCardQuery,
  type ExamQuery,
  type ExamScheduleQuery,
  type PaperQuery,
  type QuestionQuery,
  type RegisterListQuery,
  type ResultCorrectionQuery,
  type ResultQuery,
} from '@/api/services/examinations';
import { useQueryKeys } from '@/platform/workspace-context';

export const useExamKeys = () => useQueryKeys().admin.examinations;
const steady = { placeholderData: keepPreviousData } as const;

export function useExamOverview() {
  const keys = useExamKeys();
  return useQuery({ queryKey: keys.overview, queryFn: ({ signal }) => service.overview(signal) });
}

export function useExamOptions() {
  const keys = useExamKeys();
  return useQuery({ queryKey: keys.options, queryFn: ({ signal }) => service.options(signal) });
}

export function useExamTypes() {
  const keys = useExamKeys();
  return useQuery({ queryKey: keys.types, queryFn: ({ signal }) => service.types(signal) });
}

export function useExams(query: ExamQuery) {
  const keys = useExamKeys();
  return useQuery({
    queryKey: keys.exams(query),
    queryFn: ({ signal }) => service.exams(query, signal),
    ...steady,
  });
}

export function useExam(id: string) {
  const keys = useExamKeys();
  return useQuery({ queryKey: keys.exam(id), queryFn: ({ signal }) => service.exam(id, signal) });
}

export function useExamSchedule(query: ExamScheduleQuery) {
  const keys = useExamKeys();
  return useQuery({
    queryKey: keys.schedule(query),
    queryFn: ({ signal }) => service.schedule(query, signal),
    ...steady,
  });
}

export function useRegisters(query: RegisterListQuery) {
  const keys = useExamKeys();
  return useQuery({
    queryKey: keys.registers(query),
    queryFn: ({ signal }) => service.registers(query, signal),
    ...steady,
  });
}

export function useMarksRegister(id: string) {
  const keys = useExamKeys();
  return useQuery({
    queryKey: keys.register(id),
    queryFn: ({ signal }) => service.register(id, signal),
  });
}

export function useResults(id: string, query: ResultQuery) {
  const keys = useExamKeys();
  return useQuery({
    queryKey: keys.results(id, query),
    queryFn: ({ signal }) => service.results(id, query, signal),
    ...steady,
  });
}

export function useResultCorrections(query: ResultCorrectionQuery) {
  const keys = useExamKeys();
  return useQuery({
    queryKey: keys.corrections(query),
    queryFn: ({ signal }) => service.corrections(query, signal),
    ...steady,
  });
}

export function useSeating(examId: string, sessionId: string) {
  const keys = useExamKeys();
  return useQuery({
    queryKey: keys.seating(examId, sessionId),
    queryFn: ({ signal }) => service.seating(examId, sessionId, signal),
  });
}

export function useDuties(id: string) {
  const keys = useExamKeys();
  return useQuery({
    queryKey: keys.duties(id),
    queryFn: ({ signal }) => service.duties(id, signal),
  });
}

export function useDutyStaff(id: string, sessionId: string, enabled: boolean) {
  const keys = useExamKeys();
  return useQuery({
    queryKey: keys.dutyStaff(id, sessionId),
    queryFn: ({ signal }) => service.dutyStaff(id, sessionId, signal),
    enabled,
  });
}

export function useAdmitCards(id: string, query: AdmitCardQuery) {
  const keys = useExamKeys();
  return useQuery({
    queryKey: keys.admitCards(id, query),
    queryFn: ({ signal }) => service.admitCards(id, query, signal),
    ...steady,
  });
}

export function useQuestions(query: QuestionQuery, enabled = true) {
  const keys = useExamKeys();
  return useQuery({
    queryKey: keys.questions(query),
    queryFn: ({ signal }) => service.questions(query, signal),
    enabled,
    ...steady,
  });
}

export function usePapers(query: PaperQuery) {
  const keys = useExamKeys();
  return useQuery({
    queryKey: keys.papers(query),
    queryFn: ({ signal }) => service.papers(query, signal),
    ...steady,
  });
}

export function usePaper(id: string) {
  const keys = useExamKeys();
  return useQuery({ queryKey: keys.paper(id), queryFn: ({ signal }) => service.paper(id, signal) });
}

export function useOwnExaminations() {
  const keys = useExamKeys();
  return useQuery({ queryKey: keys.own, queryFn: ({ signal }) => service.own(signal) });
}
