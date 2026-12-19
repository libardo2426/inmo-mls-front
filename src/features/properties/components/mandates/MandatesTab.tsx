import { EmptyState } from '@/components/shared/EmptyState';
import { Section } from '@/components/shared/Section';
import { es } from '@/lib/i18n/es';
import type { PropertyDetail } from '../../api/property-detail-schema';
import { MandateCard } from './MandateCard';

const t = es.properties.detail;

/** Pestaña Encargos: una tarjeta por encargo, con lo que el servidor deja ver. */
export function MandatesTab({ property }: { property: PropertyDetail }) {
  return (
    <Section title={t.sections.mandates}>
      {property.mandates.length === 0 ? (
        <EmptyState title={t.mandates.empty} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {property.mandates.map((mandate) => (
            <MandateCard key={mandate.id} property={property} mandate={mandate} />
          ))}
        </div>
      )}
    </Section>
  );
}
