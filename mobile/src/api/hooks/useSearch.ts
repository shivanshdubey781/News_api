import { useQuery } from '@tanstack/react-query';
import { searchArticles } from '../client';

export function useSearch(query: string) {
  return useQuery({
    queryKey: ['search', query],
    queryFn: () => searchArticles(query),
    enabled: query.trim().length >= 2,
    staleTime: 2 * 60 * 1000,
  });
}

