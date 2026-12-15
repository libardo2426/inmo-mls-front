import { useIsMutating } from '@tanstack/react-query';
import { useState } from 'react';
import { DescriptionItem, DescriptionList } from '@/components/shared/DescriptionList';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import type { ModerationItem } from '@/lib/api/schemas';
import { useFormatDate } from '@/lib/format';
import { es } from '@/lib/i18n/es';
import { useMe } from '@/lib/permissions';
import { DECIDE_MUTATION_KEY } from '../hooks/useDecideModeration';
import { decisionsFor, type Decision } from '../model';
import { DecisionDialog } from './DecisionDialog';
import { ModerationStatusBadge } from './ModerationStatusBadge';
import { PropertySummary } from './PropertySummary';

const text = es.moderation.detail;

/** Un caso de la cola con las fichas de sus inmuebles. */
export function ModerationDetailSheet({
  item,
  onClose,
  onClosedCase,
}: {
  item: ModerationItem;
  onClose: () => void;
  onClosedCase: (message: string) => void;
}) {
  const formatDate = useFormatDate();
  const me = useMe();
  const [decision, setDecision] = useState<Decision | null>(null);
  const busy = useIsMutating({ mutationKey: DECIDE_MUTATION_KEY }) > 0;
  const decisions = decisionsFor(item, me);
  // Sin `SheetTrigger`, Radix no devuelve el foco: se guarda quién lo tenía al abrir.
  const [opener] = useState(() =>
    document.activeElement instanceof HTMLElement ? document.activeElement : null,
  );

  return (
    <Sheet open onOpenChange={(open) => (open ? undefined : onClose())}>
      <SheetContent
        className="overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-3xl"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          opener?.focus();
        }}
      >
        <SheetHeader>
          <SheetTitle>{text.title}</SheetTitle>
          <SheetDescription>{es.moderation.kinds[item.kind]}</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-4 px-4 pb-6">
          <DescriptionList>
            <DescriptionItem label={es.moderation.list.columns.status}>
              <ModerationStatusBadge status={item.status} />
            </DescriptionItem>
            <DescriptionItem label={es.moderation.list.columns.reason}>
              {item.reason ? es.moderation.reasons[item.reason] : '—'}
            </DescriptionItem>
            <DescriptionItem label={es.moderation.list.columns.message}>
              <span className="block min-w-0 [overflow-wrap:anywhere] whitespace-pre-wrap">
                {item.message ?? '—'}
              </span>
            </DescriptionItem>
            <DescriptionItem label={es.moderation.list.columns.createdAt}>
              {formatDate(item.createdAt)}
            </DescriptionItem>
            <DescriptionItem label={text.fields.createdBy}>
              <span className="break-all">{item.createdByUserId ?? '—'}</span>
            </DescriptionItem>
          </DescriptionList>
          <div className={item.propertyIds.length > 1 ? 'grid gap-3 md:grid-cols-2' : 'grid gap-3'}>
            {item.propertyIds.map((id) => (
              <PropertySummary key={id} propertyId={id} />
            ))}
          </div>
          {decisions.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {decisions.map((option) => (
                <Button
                  key={option}
                  variant={option === 'dismiss' ? 'outline' : 'default'}
                  disabled={busy}
                  onClick={() => setDecision(option)}
                >
                  {es.moderation.decisions.actions[option]}
                </Button>
              ))}
            </div>
          ) : null}
        </div>
        {decision ? (
          <DecisionDialog
            key={decision}
            item={item}
            decision={decision}
            onOpenChange={(open) => (open ? undefined : setDecision(null))}
            onClosedCase={onClosedCase}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
