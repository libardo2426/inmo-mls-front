import { privateTermsBodySchema, type PrivateTermsBody } from '@/lib/api/schemas';
import { es } from '@/lib/i18n/es';
import type { Mandate } from './lifecycle-rules';
import { amountMinorToInput, parseAmountInput, separators } from './money-input';
import { parseCommissionValue } from './property-form';

const e = es.properties.form.errors;

export type PrivateTermsDraft = {
  netPrice: string;
  minPrice: string;
  commissionKind: 'percent' | 'amount';
  commissionValue: string;
  ownerName: string;
  ownerPhone: string;
  ownerEmail: string;
};

export type PrivateTermsResult =
  | { ok: true; body: PrivateTermsBody }
  | { ok: false; errors: Partial<Record<keyof PrivateTermsDraft, string>> };

/** Condiciones que llegan del servidor → texto editable en el locale; sin condiciones, todo vacío. */
export function draftFromTerms(
  terms: Mandate['privateTerms'] | undefined,
  locale: string,
): PrivateTermsDraft {
  const { decimal } = separators(locale);
  return {
    netPrice: terms?.netPrice ? amountMinorToInput(terms.netPrice.amountMinor, locale) : '',
    minPrice: terms?.minPrice ? amountMinorToInput(terms.minPrice.amountMinor, locale) : '',
    commissionKind: terms?.commission?.kind ?? 'percent',
    commissionValue: terms?.commission ? terms.commission.value.replace('.', decimal) : '',
    ownerName: terms?.ownerContact?.name ?? '',
    ownerPhone: terms?.ownerContact?.phone ?? '',
    ownerEmail: terms?.ownerContact?.email ?? '',
  };
}

const blank = (text: string) => text.trim() === '';

/** Borrador → cuerpo de `PATCH /mandates/{id}/private-terms`: lo vacío se envía como `null`. */
export function bodyFromDraft(draft: PrivateTermsDraft, locale: string): PrivateTermsResult {
  const errors: Partial<Record<keyof PrivateTermsDraft, string>> = {};
  const money = (field: 'netPrice' | 'minPrice') => {
    if (blank(draft[field])) return null;
    const minor = parseAmountInput(draft[field], locale);
    if (minor === null) errors[field] = e[field];
    return minor;
  };
  const netPriceMinor = money('netPrice');
  const minPriceMinor = money('minPrice');

  let commission: PrivateTermsBody['commission'] = null;
  if (!blank(draft.commissionValue)) {
    const value = parseCommissionValue(draft.commissionKind, draft.commissionValue, locale);
    if (value === null) errors.commissionValue = e.commissionValue;
    else commission = { kind: draft.commissionKind, value };
  }

  const name = draft.ownerName.trim();
  const phone = draft.ownerPhone.trim();
  const email = draft.ownerEmail.trim();
  let ownerContact: PrivateTermsBody['ownerContact'] = null;
  if (name !== '') {
    ownerContact = { name, ...(phone ? { phone } : {}), ...(email ? { email } : {}) };
  } else if (phone !== '' || email !== '') {
    errors.ownerName = e.ownerName;
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  const body = { netPriceMinor, minPriceMinor, commission, ownerContact };
  const parsed = privateTermsBodySchema.safeParse(body);
  if (parsed.success) return { ok: true, body: parsed.data };
  for (const issue of parsed.error.issues) {
    const [root, leaf] = issue.path;
    if (root === 'ownerContact' && leaf === 'email') errors.ownerEmail = e.ownerEmail;
    else if (root === 'ownerContact' && leaf === 'phone') errors.ownerPhone = e.ownerPhone;
    else if (root === 'ownerContact') errors.ownerName = e.ownerName;
    else if (root === 'commission') errors.commissionValue = e.commissionValue;
    else if (root === 'netPriceMinor') errors.netPrice = e.netPrice;
    else if (root === 'minPriceMinor') errors.minPrice = e.minPrice;
  }
  return { ok: false, errors };
}
