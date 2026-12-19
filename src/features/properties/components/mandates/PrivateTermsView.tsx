import { DescriptionItem, DescriptionList } from '@/components/shared/DescriptionList';
import { es } from '@/lib/i18n/es';
import type { Mandate } from '../../lifecycle-rules';
import { formatMinorAmount } from '../../format-money';

const t = es.properties.detail;
type Terms = NonNullable<Mandate['privateTerms']>;

/** Condiciones privadas tal como llegan del servidor; cada dato ausente no se pinta. */
export function PrivateTermsView({ terms, locale }: { terms: Terms; locale: string }) {
  const money = (value: { amountMinor: string; currency: string }) =>
    formatMinorAmount(value.amountMinor, value.currency, locale);
  const commission = ({ kind, value }: NonNullable<Terms['commission']>) =>
    kind === 'percent'
      ? `${new Intl.NumberFormat(locale, { maximumFractionDigits: 4 }).format(Number(value))} %`
      : new Intl.NumberFormat(locale, {
          style: 'currency',
          currency: terms.currency,
          minimumFractionDigits: 2,
          maximumFractionDigits: 4,
        }).format(Number(value));
  const contact = terms.ownerContact;
  return (
    <div className="flex flex-col gap-1">
      <h4 className="type-label">{t.notes.privateTerms}</h4>
      <DescriptionList>
        {terms.netPrice ? (
          <DescriptionItem label={t.notes.netPrice}>{money(terms.netPrice)}</DescriptionItem>
        ) : null}
        {terms.minPrice ? (
          <DescriptionItem label={t.notes.minPrice}>{money(terms.minPrice)}</DescriptionItem>
        ) : null}
        {terms.commission ? (
          <DescriptionItem label={t.notes.commission}>
            {commission(terms.commission)}
          </DescriptionItem>
        ) : null}
        {contact ? (
          <DescriptionItem label={t.notes.ownerContact}>
            {[contact.name, contact.phone, contact.email].filter(Boolean).join(' · ')}
          </DescriptionItem>
        ) : null}
      </DescriptionList>
    </div>
  );
}
