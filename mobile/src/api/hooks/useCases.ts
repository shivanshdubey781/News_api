import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchCases, fetchCase, createCase, fetchAiHistory, addArticleToCase, scoutArticlesForCase } from '../client';
import type { Article } from '../../types';

export function useCases() {
  return useQuery({
    queryKey: ['cases'],
    queryFn: fetchCases,
    staleTime: 5 * 60 * 1000,
  });
}

export function useCase(id: string) {
  return useQuery({
    queryKey: ['case', id],
    queryFn: () => fetchCase(id),
    staleTime: 5 * 60 * 1000,
  });
}

export function useCreateCase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ title, description }: { title: string; description: string }) =>
      createCase(title, description),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cases'] });
    },
  });
}

export function useAiHistory(caseId?: string) {
  return useQuery({
    queryKey: ['ai-history', caseId || 'all'],
    queryFn: () => fetchAiHistory(caseId),
    staleTime: 60 * 1000,
    refetchInterval: 30 * 1000,
  });
}

export function useAddArticleToCase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ caseId, article }: { caseId: string; article: Article }) =>
      addArticleToCase(caseId, article),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ['cases'] });
      qc.invalidateQueries({ queryKey: ['case', vars.caseId] });
    },
  });
}

export function useScoutArticles(caseId: string, query: string, enabled = true) {
  return useQuery({
    queryKey: ['scout-articles', caseId, query],
    queryFn: () => scoutArticlesForCase(caseId, query),
    enabled: enabled && Boolean(query),
    staleTime: 5 * 60 * 1000,
  });
}

