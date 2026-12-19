import { StatusBadge } from '@/components/shared/StatusBadge';
import { es } from '@/lib/i18n/es';

const TONE = { new: 'info', answered: 'success', closed: 'neutral' } as const;

export function AgentRequestStatusBadge({ status }: { status: string }) {
  // Un estado nuevo del backend no debe romper la pantalla: tono neutro y valor crudo.
  const label = (es.agentRequests.status as Record<string, string>)[status] ?? status;
  const tone = (TONE as Record<string, 'info' | 'success' | 'neutral'>)[status] ?? 'neutral';
  return <StatusBadge tone={tone}>{label}</StatusBadge>;
}
