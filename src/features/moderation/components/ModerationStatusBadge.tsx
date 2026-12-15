import { StatusBadge, type Tone } from '@/components/shared/StatusBadge';
import type { ModerationItem } from '@/lib/api/schemas';
import { es } from '@/lib/i18n/es';

const TONE: Record<ModerationItem['status'], Tone> = {
  open: 'warning',
  pending: 'warning',
  resolved: 'success',
  confirmed: 'success',
  dismissed: 'neutral',
};

export function ModerationStatusBadge({ status }: { status: ModerationItem['status'] }) {
  return <StatusBadge tone={TONE[status]}>{es.moderation.statuses[status]}</StatusBadge>;
}
