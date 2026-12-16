import { XIcon } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { es } from '@/lib/i18n/es';
import { useMe } from '@/lib/permissions';
import { MunicipalitySelect } from '@/lib/territory/MunicipalitySelect';
import { useTerritoryName } from '@/lib/territory/useTerritoryName';
import { useAgencyDirectory } from '../hooks/useAgencyDirectory';
import { usePropertyTypes } from '../hooks/usePropertyTypes';
import { OPERATIONS, PROPERTY_STATUSES, type PropertyFilters } from '../model';

const t = es.properties.search;
/** Radix Select no admite una opción con valor vacío. */
export const ALL = '__all__';

type Option = { value: string; label: string };
type Draft = Record<string, string>;

const NUMERIC_FIELDS = [
  'priceMin',
  'priceMax',
  'builtAreaMin',
  'builtAreaMax',
  'landAreaMin',
  'landAreaMax',
  'bedroomsMin',
  'bedroomsMax',
  'bathroomsMin',
  'bathroomsMax',
] as const;
const TEXT_FIELDS = ['type', 'status', 'operation', 'territory', 'agency'] as const;

function toDraft(filters: PropertyFilters): Draft {
  const draft: Draft = {};
  for (const key of [...TEXT_FIELDS, ...NUMERIC_FIELDS]) {
    const value = filters[key];
    if (value !== undefined) draft[key] = String(value);
  }
  return draft;
}

function fromDraft(draft: Draft): Partial<Record<keyof PropertyFilters, unknown>> {
  const patch: Partial<Record<keyof PropertyFilters, unknown>> = {};
  for (const key of TEXT_FIELDS) patch[key] = draft[key] || undefined;
  for (const key of NUMERIC_FIELDS) patch[key] = draft[key] ? Number(draft[key]) : undefined;
  return patch;
}

type NumericField = (typeof NUMERIC_FIELDS)[number];
type Errors = Partial<Record<NumericField, string>>;

const PRICE_FIELDS: readonly string[] = ['priceMin', 'priceMax'];
const INTEGER_FIELDS: readonly string[] = [
  ...PRICE_FIELDS,
  'bedroomsMin',
  'bedroomsMax',
  'bathroomsMin',
  'bathroomsMax',
];

/** Lo que se escribió, sin el separador de miles del locale en los precios. */
function normalize(key: NumericField, raw: string, locale: string): string {
  if (!PRICE_FIELDS.includes(key)) return raw;
  const group = new Intl.NumberFormat(locale)
    .formatToParts(1_000_000)
    .find((part) => part.type === 'group')?.value;
  const text = raw.replace(/\s/g, '');
  return group ? text.split(group).join('') : text;
}

/** Errores del borrador: la URL descartaría estos valores en silencio, así que se avisan antes. */
function validate(draft: Draft, badInput: ReadonlySet<string>): Errors {
  const errors: Errors = {};
  for (const key of NUMERIC_FIELDS) {
    if (PRICE_FIELDS.includes(key) && !draft.operation) continue;
    const raw = draft[key];
    if (badInput.has(key)) errors[key] = t.invalid.number;
    else if (!raw) continue;
    else if (INTEGER_FIELDS.includes(key) && !/^\d+$/.test(raw)) errors[key] = t.invalid.integer;
    else if (!Number.isFinite(Number(raw)) || Number(raw) < 0) errors[key] = t.invalid.number;
  }
  for (let i = 0; i < NUMERIC_FIELDS.length; i += 2) {
    const min = NUMERIC_FIELDS[i];
    const max = NUMERIC_FIELDS[i + 1];
    if (!min || !max || errors[min] || errors[max]) continue;
    if (draft[min] && draft[max] && Number(draft[max]) < Number(draft[min])) {
      errors[max] = t.invalid.range;
    }
  }
  return errors;
}

function SelectField({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string | undefined;
  options: Option[];
  onChange: (value: string) => void;
}) {
  const id = useId();
  // Un valor de la URL que no está entre las opciones se ofrece tal cual, para poder verlo y quitarlo.
  const known = !value || options.some((option) => option.value === value);
  const all = known ? options : [...options, { value, label: value }];
  return (
    <div className="flex flex-col gap-1.5">
      <Label id={`${id}-label`} htmlFor={id}>
        {label}
      </Label>
      <Select value={value || ALL} onValueChange={(next) => onChange(next === ALL ? '' : next)}>
        <SelectTrigger id={id} aria-labelledby={`${id}-label`} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{t.all}</SelectItem>
          {all.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function AgencyField({
  value,
  onChange,
}: {
  value: string | undefined;
  onChange: (value: string) => void;
}) {
  const directory = useAgencyDirectory({ enabled: true });
  const options = directory.agencies
    .filter((agency) => agency.status === 'active' || agency.id === value)
    .map((agency) => ({ value: agency.id, label: agency.tradeName }));
  return <SelectField label={t.agency} value={value} options={options} onChange={onChange} />;
}

function TerritoryField({
  code,
  onChange,
}: {
  code: string | undefined;
  onChange: (code: string) => void;
}) {
  const id = useId();
  const resolved = useTerritoryName(code);
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{t.territory}</Label>
      <div className="flex gap-2">
        <div className="min-w-0 flex-1">
          <MunicipalitySelect id={id} label={resolved.label} invalid={false} onSelect={onChange} />
        </div>
        {code ? (
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={t.clearTerritory}
            onClick={() => onChange('')}
          >
            <XIcon aria-hidden="true" />
          </Button>
        ) : null}
      </div>
    </div>
  );
}

type Props = {
  filters: PropertyFilters;
  showAgency: boolean;
  onApply: (patch: Partial<Record<keyof PropertyFilters, unknown>>) => void;
  onClear: () => void;
};

/** Filtros de la búsqueda. Se editan en un borrador y solo llegan a la URL con «Aplicar». */
export function PropertyFiltersPanel({ filters, showAgency, onApply, onClear }: Props) {
  const id = useId();
  const [draft, setDraft] = useState(() => toDraft(filters));
  const [errors, setErrors] = useState<Errors>({});
  const { locale } = useMe().config;
  const types = usePropertyTypes();
  const set = (key: string) => (value: string) => setDraft((d) => ({ ...d, [key]: value }));

  const number = (key: NumericField, disabled = false) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`${id}-${key}`}>{t[key]}</Label>
      <Input
        id={`${id}-${key}`}
        name={key}
        {...(PRICE_FIELDS.includes(key)
          ? { type: 'text' }
          : { type: 'number', min: 0, step: 'any' })}
        inputMode={INTEGER_FIELDS.includes(key) ? 'numeric' : 'decimal'}
        disabled={disabled}
        aria-invalid={errors[key] !== undefined}
        aria-describedby={errors[key] ? `${id}-${key}-error` : undefined}
        value={draft[key] ?? ''}
        onChange={(event) => set(key)(event.target.value)}
      />
      {errors[key] ? (
        <p id={`${id}-${key}-error`} role="alert" className="text-destructive text-xs">
          {errors[key]}
        </p>
      ) : null}
    </div>
  );

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // Un `type="number"` con texto que no es número entrega `value` vacío: solo lo delata validity.
    const badInput = new Set(
      [...event.currentTarget.querySelectorAll('input')]
        .filter((input) => input.validity.badInput)
        .map((input) => input.name),
    );
    const clean: Draft = { ...draft };
    for (const key of NUMERIC_FIELDS) {
      if (clean[key]) clean[key] = normalize(key, clean[key], locale);
    }
    const found = validate(clean, badInput);
    setErrors(found);
    if (Object.keys(found).length === 0) onApply(fromDraft(clean));
  };

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label={t.filters}
      className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4"
    >
      <div className="col-span-2 md:col-span-1">
        <SelectField
          label={t.type}
          value={draft.type}
          options={(types.data ?? []).map((type) => ({ value: type.code, label: type.label }))}
          onChange={set('type')}
        />
      </div>
      <div className="col-span-2 md:col-span-1">
        <SelectField
          label={t.status}
          value={draft.status}
          options={PROPERTY_STATUSES.map((s) => ({ value: s, label: es.properties.status[s] }))}
          onChange={set('status')}
        />
      </div>
      <div className="col-span-2 md:col-span-1">
        <SelectField
          label={t.operation}
          value={draft.operation}
          options={OPERATIONS.map((o) => ({
            value: o,
            label: es.properties.detail.operations[o],
          }))}
          onChange={set('operation')}
        />
      </div>
      <div className="col-span-2 md:col-span-1">
        <TerritoryField code={draft.territory} onChange={set('territory')} />
      </div>
      {showAgency ? (
        <div className="col-span-2 md:col-span-1">
          <AgencyField value={draft.agency} onChange={set('agency')} />
        </div>
      ) : null}
      {number('priceMin', !draft.operation)}
      {number('priceMax', !draft.operation)}
      {number('builtAreaMin')}
      {number('builtAreaMax')}
      {number('landAreaMin')}
      {number('landAreaMax')}
      {number('bedroomsMin')}
      {number('bedroomsMax')}
      {number('bathroomsMin')}
      {number('bathroomsMax')}
      {!draft.operation ? (
        <p className="type-data text-text-muted col-span-full">{t.priceHelp}</p>
      ) : null}
      <div className="col-span-full flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClear}>
          {t.clear}
        </Button>
        <Button type="submit">{t.apply}</Button>
      </div>
    </form>
  );
}
