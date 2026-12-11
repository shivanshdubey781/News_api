import { useInfiniteQuery } from '@tanstack/react-query';
import { fetchNews } from '../client';

export function useNews(tab: string) {
  return useInfiniteQuery({
    queryKey: ['news', tab],
    queryFn: ({ pageParam }) => fetchNews(tab, pageParam as number),
    initialPageParam: 0,
    // Surface stalled live API requests as an error instead of retrying while
    // the news screen remains on skeleton cards.
    retry: false,
    getNextPageParam: (lastPage, _allPages, lastPageParam) => {
      if (!lastPage || lastPage.length < 10) return undefined;
      return (lastPageParam as number) + 1;
    },
    staleTime: 5 * 60 * 1000,
  });
}

