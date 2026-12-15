import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ModerationItem } from '@/lib/api/schemas';
import { moderationKeys } from '../api/keys';
import { isAlreadyDecided } from '../messages';
import type { Decision } from '../model';
import { useModerationApi } from './useModerationApi';

export const DECIDE_MUTATION_KEY = ['moderation', 'decide'] as const;

type DecideInput = {
  item: Pick<ModerationItem, 'kind' | 'id'>;
  decision: Decision;
  note: string;
};

/** Resolver, descartar o confirmar. Al terminar (o si otro decidió antes) invalida cola y métricas. */
export function useDecideModeration() {
  const api = useModerationApi();
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: moderationKeys.all });

  return useMutation({
    mutationKey: DECIDE_MUTATION_KEY,
    mutationFn: ({ item, decision, note }: DecideInput) =>
      api.decide(item.kind, item.id, decision, note),
    onSuccess: invalidate,
    onError: (error) => {
      if (isAlreadyDecided(error)) void invalidate();
    },
  });
}
