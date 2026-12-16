import { useInfiniteQuery } from '@tanstack/react-query';
import { memberKeys } from '../api/keys';
import { useMembersApi } from './useMembersApi';

export const MEMBERS_PAGE_SIZE = 50;

/** Miembros de una inmobiliaria (`GET /v1/agencies/{id}/members`), paginados por cursor. */
export function useMembers(agencyId: string) {
  const api = useMembersApi();
  return useInfiniteQuery({
    queryKey: memberKeys.list(agencyId),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      api.list(agencyId, {
        limit: MEMBERS_PAGE_SIZE,
        ...(pageParam ? { cursor: pageParam } : {}),
        signal,
      }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}
