import { ActionDialog } from '@/components/shared/ActionDialog';
import type { ModerationItem } from '@/lib/api/schemas';
import { es } from '@/lib/i18n/es';
import { useDecideModeration } from '../hooks/useDecideModeration';
import { isAlreadyDecided, moderationErrorMessage } from '../messages';
import type { Decision } from '../model';

const NOTE_MAX = 2000;

type Props = {
  item: ModerationItem;
  decision: Decision;
  onOpenChange: (open: boolean) => void;
  /** El caso quedó cerrado, por esta decisión o por la de otra persona; `message` lo explica. */
  onClosedCase: (message: string) => void;
};

/** Nota obligatoria para resolver, descartar o confirmar un caso. */
export function DecisionDialog({ item, decision, onOpenChange, onClosedCase }: Props) {
  const text = es.moderation.decisions;
  const mutation = useDecideModeration();
  const titles: Partial<Record<Decision, string>> = text.titles[item.kind];
  const descriptions: Partial<Record<Decision, string>> = text.descriptions[item.kind];
  const done: Partial<Record<Decision, string>> = text.done[item.kind];

  return (
    <ActionDialog
      open
      onOpenChange={onOpenChange}
      title={titles[decision] ?? ''}
      description={descriptions[decision] ?? ''}
      submitLabel={text.actions[decision]}
      cancelLabel={text.cancel}
      text={{ label: text.noteLabel, help: text.noteHelp(NOTE_MAX), max: NOTE_MAX }}
      isPending={mutation.isPending}
      error={mutation.error}
      errorText={(error, waiting) => {
        if (isAlreadyDecided(error)) return null;
        return waiting > 0
          ? es.moderation.errors.rateLimited(waiting)
          : moderationErrorMessage(error);
      }}
      onSubmit={(note) =>
        mutation.mutate(
          { item, decision, note },
          {
            onSuccess: () => onClosedCase(done[decision] ?? ''),
            onError: (error) => {
              if (isAlreadyDecided(error)) onClosedCase(moderationErrorMessage(error));
            },
          },
        )
      }
    />
  );
}
