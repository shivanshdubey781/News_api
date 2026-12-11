import { useQuery } from '@tanstack/react-query';
import { fetchArticle } from '../client';

export function useArticle(id: string) {
  return useQuery({
    queryKey: ['article', id],
    queryFn: () => fetchArticle(id),
    staleTime: 10 * 60 * 1000,
  });
}

