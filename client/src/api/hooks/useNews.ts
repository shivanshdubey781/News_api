import { useQuery, useInfiniteQuery } from '@tanstack/react-query';
import { newsApi } from '../client';
import type { NewsFilters } from '../types';

export function useNews(filters?: NewsFilters) {
  return useQuery({
    queryKey: ['news', filters],
    queryFn: () => newsApi.list(filters),
    staleTime: 60_000,
  });
}

export function useNewsInfinite(filters: NewsFilters, enabled = true) {
  return useInfiniteQuery({
    queryKey: ['news-infinite', filters],
    queryFn: ({ pageParam = 0 }) => newsApi.list(filters, pageParam),
    enabled,
    initialPageParam: 0,
    getNextPageParam: (lastPage, pages) => lastPage.length < 20 ? undefined : pages.length,
  });
}
