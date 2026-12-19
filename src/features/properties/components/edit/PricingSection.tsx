import { useId, useState, type FormEvent } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import type { OfferedCommissionBody } from '@/lib/api/schemas';
import { es } from '@/lib/i18n/es';
import { useMe } from '@/lib/permissions';
import type { Operation } from '../../api/properties-api';
import type { PropertyDetail } from '../../api/property-detail-schema';
import { formatMinorAmount } from '../../format-money';
import { usePricingMutations } from '../../hooks/usePricingMutations';
import { propertyErrorText } from '../../messages';
import {
  amountMinorToInput,
  parseAmountInput,
  parsePercentInput,
  separators,
} from '../../money-input';
import { ENABLED_OPERATIONS } from '../../operations';
import { FormSelect } from '../form/FormSelect';
import { FormText } from '../form/FormText';

const t = es.properties.pricing;

type Commission = PropertyDetail['offeredCommissions'][number]['commission'];

function commissionText(commission: Commission | undefined, locale: string) {
  if (!commission) return { kind: '', percentage: '', fixed: '' };
  if (commission.kind === 'percentage') {
    return {
      kind: 'percentage',
      percentage: commission.percentage.replace('.', separators(locale).decimal),
      fixed: '',
    };
  }
  return {
    kind: 'fixed',
    percentage: '',
    fixed: amountMinorToInput(commission.amountMinor, locale),
  };
}

function OperationPricing({
  property,
  operation,
}: {
  property: PropertyDetail;
  operation: Operation;
}) {
  const id = useId();
  const me = useMe();
  const { locale, currency } = me.config;
  const { setListPrice, setOfferedCommission } = usePricingMutations(property.id);
  const price = property.listPrices.find((p) => p.operation === operation)?.price;
  const commission = property.offeredCommissions.find((c) => c.operation === operation)?.commission;
  const canPrice = property.allowedActions.setListPrice[operation];
  const canCommission = property.allowedActions.setOfferedCommission[operation];

  const [priceText, setPriceText] = useState(
    price ? amountMinorToInput(price.amountMinor, locale) : '',
  );
  const [priceInvalid, setPriceInvalid] = useState(false);
  const [priceSaved, setPriceSaved] = useState(false);
  const initial = commissionText(commission, locale);
  const [kind, setKind] = useState(initial.kind);
  const [percentage, setPercentage] = useState(initial.percentage);
  const [fixed, setFixed] = useState(initial.fixed);
  const [commissionError, setCommissionError] = useState<'kind' | 'value' | null>(null);
  const [commissionSaved, setCommissionSaved] = useState(false);

  const savePrice = (event: FormEvent) => {
    event.preventDefault();
    setPriceSaved(false);
    const amountMinor = parseAmountInput(priceText, locale);
    setPriceInvalid(amountMinor === null);
    if (amountMinor === null) return;
    setListPrice.mutate({ operation, amountMinor }, { onSuccess: () => setPriceSaved(true) });
  };

  const saveCommission = (event: FormEvent) => {
    event.preventDefault();
    setCommissionSaved(false);
    let body: OfferedCommissionBody | null = null;
    if (kind === '') {
      setCommissionError('kind');
      return;
    }
    if (kind === 'percentage') {
      const value = parsePercentInput(percentage, locale);
      if (value !== null) body = { kind: 'percentage', percentage: value };
    } else {
      const amountMinor = parseAmountInput(fixed, locale);
      if (amountMinor !== null) body = { kind: 'fixed', amountMinor };
    }
    setCommissionError(body ? null : 'value');
    if (!body) return;
    setOfferedCommission.mutate({ operation, body }, { onSuccess: () => setCommissionSaved(true) });
  };

  const shownPrice = price
    ? formatMinorAmount(price.amountMinor, price.currency, locale)
    : t.notSet;
  const shownCommission = !commission
    ? t.notSet
    : commission.kind === 'percentage'
      ? `${commission.percentage} %`
      : formatMinorAmount(commission.amountMinor, commission.currency, locale);

  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-6 rounded-xl border p-4">
      <h3 id={`${id}-title`} className="type-section-title">
        {t.operationTitle[operation]}
      </h3>

      {canPrice ? (
        <form onSubmit={savePrice} noValidate className="flex flex-col gap-3">
          <FormText
            id={`${id}-price`}
            label={t.listPrice}
            value={priceText}
            onChange={(value) => {
              setPriceText(value);
              setPriceSaved(false);
            }}
            error={priceInvalid ? t.invalidAmount : null}
            help={t.listPriceHelp(currency)}
            inputMode="decimal"
          />
          {setListPrice.isError ? (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{propertyErrorText(setListPrice.error, 0)}</AlertDescription>
            </Alert>
          ) : null}
          {priceSaved ? (
            <p role="status" className="text-sm">
              {t.saved}
            </p>
          ) : null}
          <div>
            <Button type="submit" disabled={setListPrice.isPending}>
              {setListPrice.isPending ? <Spinner data-icon="inline-start" /> : null}
              {t.saveListPrice}
            </Button>
          </div>
        </form>
      ) : (
        <p>
          <span className="text-muted-foreground">{t.listPrice}: </span>
          {shownPrice}
        </p>
      )}

      {canCommission ? (
        <form onSubmit={saveCommission} noValidate className="flex flex-col gap-3">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormSelect
              id={`${id}-kind`}
              label={t.commissionKind}
              value={kind}
              onChange={(value) => {
                setKind(value);
                setCommissionSaved(false);
                setCommissionError(null);
              }}
              options={[
                { value: 'percentage', label: t.kinds.percentage },
                { value: 'fixed', label: t.kinds.fixed },
              ]}
              placeholder={t.commissionKindPlaceholder}
              error={commissionError === 'kind' ? t.invalidKind : null}
            />
            {kind === 'percentage' ? (
              <FormText
                id={`${id}-percentage`}
                label={t.percentage}
                value={percentage}
                onChange={(value) => {
                  setPercentage(value);
                  setCommissionSaved(false);
                }}
                error={commissionError === 'value' ? t.invalidPercent : null}
                inputMode="decimal"
              />
            ) : null}
            {kind === 'fixed' ? (
              <FormText
                id={`${id}-fixed`}
                label={t.fixedAmount}
                value={fixed}
                onChange={(value) => {
                  setFixed(value);
                  setCommissionSaved(false);
                }}
                error={commissionError === 'value' ? t.invalidAmount : null}
                help={t.listPriceHelp(currency)}
                inputMode="decimal"
              />
            ) : null}
          </div>
          {setOfferedCommission.isError ? (
            <Alert variant="destructive" role="alert">
              <AlertDescription>
                {propertyErrorText(setOfferedCommission.error, 0)}
              </AlertDescription>
            </Alert>
          ) : null}
          {commissionSaved ? (
            <p role="status" className="text-sm">
              {t.saved}
            </p>
          ) : null}
          <div>
            <Button type="submit" disabled={setOfferedCommission.isPending}>
              {setOfferedCommission.isPending ? <Spinner data-icon="inline-start" /> : null}
              {t.saveCommission}
            </Button>
          </div>
        </form>
      ) : (
        <p>
          <span className="text-muted-foreground">{t.commission}: </span>
          {shownCommission}
        </p>
      )}
    </section>
  );
}

/** Precio de lista y comisión ofrecida por operación; cada bloque guarda por separado. */
export function PricingSection({ property }: { property: PropertyDetail }) {
  return (
    <div className="flex flex-col gap-4">
      {ENABLED_OPERATIONS.map((operation) => (
        <OperationPricing key={operation} property={property} operation={operation} />
      ))}
    </div>
  );
}
