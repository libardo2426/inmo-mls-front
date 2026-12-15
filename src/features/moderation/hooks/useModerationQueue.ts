import { useInfiniteQuery } from '@tanstack/react-query';
import { moderationKeys } from '../api/keys';
import type { ModerationFilters } from '../model';
import { useModerationApi } from './useModerationApi';

const PAGE_SIZE = 50;

/** Cola paginada por cursor; «Todos» no envía `kind`. */
export function useModerationQueue(filters: ModerationFilters) {
  const api = useModerationApi();
  return useInfiniteQuery({
    queryKey: moderationKeys.queue(filters),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      api.queue({
        state: filters.state,
        limit: PAGE_SIZE,
        ...(filters.kind === 'all' ? {} : { kind: filters.kind }),
        ...(pageParam ? { cursor: pageParam } : {}),
        signal,
      }),
    // Una página vacía corta la paginación aunque traiga cursor.
    getNextPageParam: (last) =>
      last.items.length > 0 ? (last.nextCursor ?? undefined) : undefined,
  });
}
