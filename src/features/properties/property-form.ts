import { z } from 'zod';
import {
  registerPropertyBodySchema,
  type PropertyDefinitions,
  type RegisterPropertyBody,
  type UpdatePropertyBody,
} from '@/lib/api/schemas';
import type { ApiError } from '@/lib/http';
import type { PropertyDetail } from './api/property-detail-schema';
import {
  attributesSchema,
  pruneAttributes,
  pruneFeatures,
  type AttributeValue,
} from './definitions-zod';
import { normalizeDecimal, parseAmountInput, parsePercentInput } from './money-input';
import { ENABLED_OPERATIONS } from './operations';

export type WizardStep = 'ubicacion' | 'caracteristicas' | 'encargo';
export const WIZARD_STEPS: readonly WizardStep[] = ['ubicacion', 'caracteristicas', 'encargo'];

/** Search param `paso` del asistente; un valor desconocido cae en el primero. */
export function parseWizardSearch(search: Record<string, unknown>): { paso: WizardStep } {
  return { paso: WIZARD_STEPS.find((step) => step === search.paso) ?? 'ubicacion' };
}

/** Valores del formulario: casi todo es texto tal como lo escribe la persona (en su locale). */
export type PropertyFormValues = {
  propertyType: string;
  uniqueIdentifier: string;
  territorialUnitCode: string;
  address: string;
  addressVisibility: 'exact' | 'approximate' | 'hidden';
  latitude: string;
  longitude: string;
  builtArea: string;
  landArea: string;
  description: string;
  attributes: Record<string, AttributeValue>;
  features: string[];
  operation: string;
  mandateType: '' | 'exclusive' | 'non_exclusive';
  startDate: string;
  endDate: string;
  listPrice: string;
  visitInstructions: string;
  memberNotes: string;
  privateTermsOpen: boolean;
  netPrice: string;
  minPrice: string;
  commissionKind: 'percent' | 'amount';
  commissionValue: string;
  ownerName: string;
  ownerPhone: string;
  ownerEmail: string;
  /** Atributos y características que se descartaron en el último cambio de tipo (para avisar). */
  lastDropped: string[];
};

export type PropertyFormField =
  | Exclude<keyof PropertyFormValues, 'attributes' | 'features' | 'lastDropped'>
  | `attributes.${string}`;

export type ScalarField = Exclude<
  keyof PropertyFormValues,
  'attributes' | 'features' | 'lastDropped'
>;

export function emptyPropertyForm(): PropertyFormValues {
  return {
    propertyType: '',
    uniqueIdentifier: '',
    territorialUnitCode: '',
    address: '',
    // Por defecto la dirección aproximada: mostrar la exacta es una decisión explícita.
    addressVisibility: 'approximate',
    latitude: '',
    longitude: '',
    builtArea: '',
    landArea: '',
    description: '',
    attributes: {},
    features: [],
    operation: ENABLED_OPERATIONS[0],
    mandateType: '',
    startDate: '',
    endDate: '',
    listPrice: '',
    visitInstructions: '',
    memberNotes: '',
    privateTermsOpen: false,
    netPrice: '',
    minPrice: '',
    commissionKind: 'percent',
    commissionValue: '',
    ownerName: '',
    ownerPhone: '',
    ownerEmail: '',
    lastDropped: [],
  };
}

export type FormAction =
  | { type: 'set'; field: ScalarField; value: string | boolean }
  | { type: 'setAttribute'; code: string; value: AttributeValue | undefined }
  | { type: 'toggleFeature'; code: string }
  | {
      type: 'changeType';
      propertyType: string;
      definitions?: PropertyDefinitions;
      /** Al volver al tipo guardado: lo que se había podado se repone. */
      restore?: Pick<PropertyFormValues, 'attributes' | 'features'>;
    }
  | { type: 'applyDefinitions'; definitions: PropertyDefinitions }
  | { type: 'reset'; values?: PropertyFormValues };

function prune(state: PropertyFormValues, definitions: PropertyDefinitions): PropertyFormValues {
  const attributes = pruneAttributes(state.attributes, definitions);
  const features = pruneFeatures(state.features, definitions);
  return {
    ...state,
    attributes: attributes.kept,
    features: features.kept,
    lastDropped: [...attributes.dropped, ...features.dropped],
  };
}

export function propertyFormReducer(
  state: PropertyFormValues,
  action: FormAction,
): PropertyFormValues {
  switch (action.type) {
    case 'set':
      return { ...state, [action.field]: action.value };
    case 'setAttribute': {
      const attributes = Object.fromEntries(
        Object.entries(state.attributes).filter(([code]) => code !== action.code),
      );
      if (action.value !== undefined) attributes[action.code] = action.value;
      return { ...state, attributes };
    }
    case 'toggleFeature':
      return {
        ...state,
        features: state.features.includes(action.code)
          ? state.features.filter((code) => code !== action.code)
          : [...state.features, action.code],
      };
    case 'changeType': {
      const next = {
        ...state,
        ...action.restore,
        propertyType: action.propertyType,
        lastDropped: [],
      };
      return action.definitions ? prune(next, action.definitions) : next;
    }
    case 'applyDefinitions':
      return prune(state, action.definitions);
    case 'reset':
      return action.values ?? emptyPropertyForm();
  }
}

// ── Conversión de texto a valores ────────────────────────────────────────────────────────────

/** Área escrita en el locale → número positivo, o `null` si no es válida. */
function parseArea(text: string, locale: string): number | null {
  const value = normalizeDecimal(text, locale);
  if (!/^\d+(\.\d+)?$/.test(value)) return null;
  const number = Number(value);
  return number > 0 ? number : null;
}

/**
 * Coordenada: acepta `.` o `,` como decimal (una coordenada no lleva separador de miles y suele
 * copiarse con punto desde un mapa).
 */
function parseCoordinate(text: string): number | null {
  const value = text.trim().replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(value) ? Number(value) : null;
}

export function parseCommissionValue(kind: 'percent' | 'amount', text: string, locale: string) {
  if (kind === 'percent') return parsePercentInput(text, locale);
  const value = normalizeDecimal(text, locale);
  return /^\d+(\.\d{1,4})?$/.test(value) ? value : null;
}

const blank = (text: string) => text.trim() === '';
const orUndefined = (text: string) => (text.trim() === '' ? undefined : text.trim());

function toPrivateTerms(
  v: PropertyFormValues,
  locale: string,
): NonNullable<RegisterPropertyBody['mandate']['privateTerms']> | null {
  const terms: NonNullable<RegisterPropertyBody['mandate']['privateTerms']> = {};
  for (const [key, text] of [
    ['netPriceMinor', v.netPrice],
    ['minPriceMinor', v.minPrice],
  ] as const) {
    if (blank(text)) continue;
    const minor = parseAmountInput(text, locale);
    if (minor === null) return null;
    terms[key] = minor;
  }
  if (!blank(v.commissionValue)) {
    const value = parseCommissionValue(v.commissionKind, v.commissionValue, locale);
    if (value === null) return null;
    terms.commission = { kind: v.commissionKind, value };
  }
  if (!blank(v.ownerName)) {
    terms.ownerContact = {
      name: v.ownerName.trim(),
      ...(orUndefined(v.ownerPhone) ? { phone: v.ownerPhone.trim() } : {}),
      ...(orUndefined(v.ownerEmail) ? { email: v.ownerEmail.trim() } : {}),
    };
  }
  return terms;
}

/** Cuerpo de `POST /v1/properties`; `null` si algún importe escrito no se puede convertir. */
export function toRegisterBody(v: PropertyFormValues, locale: string): RegisterPropertyBody | null {
  const listPriceMinor = parseAmountInput(v.listPrice, locale);
  if (listPriceMinor === null) return null;
  const privateTerms = v.privateTermsOpen ? toPrivateTerms(v, locale) : undefined;
  if (privateTerms === null) return null;
  const latitude = parseCoordinate(v.latitude);
  const longitude = parseCoordinate(v.longitude);
  const builtArea = parseArea(v.builtArea, locale);
  const landArea = parseArea(v.landArea, locale);
  return {
    propertyType: v.propertyType,
    territorialUnitCode: v.territorialUnitCode,
    address: v.address.trim(),
    addressVisibility: v.addressVisibility,
    ...(latitude !== null && longitude !== null ? { location: { latitude, longitude } } : {}),
    ...(builtArea !== null ? { builtArea } : {}),
    ...(landArea !== null ? { landArea } : {}),
    attributes: v.attributes,
    features: v.features,
    ...(orUndefined(v.description) ? { description: v.description.trim() } : {}),
    uniqueIdentifier: v.uniqueIdentifier.trim(),
    listPriceMinor,
    mandate: {
      operation: v.operation as 'sale' | 'lease',
      type: v.mandateType as 'exclusive' | 'non_exclusive',
      startDate: v.startDate,
      endDate: v.endDate,
      ...(orUndefined(v.visitInstructions)
        ? { visitInstructions: v.visitInstructions.trim() }
        : {}),
      ...(orUndefined(v.memberNotes) ? { memberNotes: v.memberNotes.trim() } : {}),
      ...(privateTerms ? { privateTerms } : {}),
    },
  };
}

// ── Edición ──────────────────────────────────────────────────────────────────────────────────

const areaText = (value: number | null, locale: string) =>
  value === null
    ? ''
    : new Intl.NumberFormat(locale, { useGrouping: false, maximumFractionDigits: 4 }).format(value);

/** Valores del formulario a partir del detalle (solo los campos del inmueble, para editar). */
export function fromDetail(detail: PropertyDetail, locale: string): PropertyFormValues {
  return {
    ...emptyPropertyForm(),
    propertyType: detail.propertyType,
    uniqueIdentifier: detail.uniqueIdentifier,
    territorialUnitCode: detail.territorialUnitCode,
    address: detail.address,
    addressVisibility: detail.addressVisibility,
    latitude: detail.location ? String(detail.location.latitude) : '',
    longitude: detail.location ? String(detail.location.longitude) : '',
    builtArea: areaText(detail.builtArea, locale),
    landArea: areaText(detail.landArea, locale),
    description: detail.description,
    attributes: { ...detail.attributes },
    features: [...detail.features],
  };
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const sortedEntries = (record: Record<string, AttributeValue>) =>
  Object.entries(record).sort(([a], [b]) => a.localeCompare(b));

/**
 * Cuerpo de `PATCH`: solo lo que cambió. Si cambia algo de `attributes` o `features` se envía el
 * objeto o la lista completa (el contrato no dice si el servidor mezcla o reemplaza).
 */
export function toUpdateBody(
  initial: PropertyFormValues,
  current: PropertyFormValues,
  locale: string,
): UpdatePropertyBody {
  const body: UpdatePropertyBody = {};
  if (current.propertyType !== initial.propertyType) body.propertyType = current.propertyType;
  if (current.territorialUnitCode !== initial.territorialUnitCode) {
    body.territorialUnitCode = current.territorialUnitCode;
  }
  if (current.address !== initial.address) body.address = current.address.trim();
  if (current.addressVisibility !== initial.addressVisibility) {
    body.addressVisibility = current.addressVisibility;
  }
  if (current.latitude !== initial.latitude || current.longitude !== initial.longitude) {
    const latitude = parseCoordinate(current.latitude);
    const longitude = parseCoordinate(current.longitude);
    body.location = latitude !== null && longitude !== null ? { latitude, longitude } : null;
  }
  if (current.builtArea !== initial.builtArea)
    body.builtArea = parseArea(current.builtArea, locale);
  if (current.landArea !== initial.landArea) body.landArea = parseArea(current.landArea, locale);
  if (current.description !== initial.description) body.description = current.description.trim();
  if (!sameJson(sortedEntries(current.attributes), sortedEntries(initial.attributes))) {
    body.attributes = current.attributes;
  }
  if (!sameJson([...current.features].sort(), [...initial.features].sort())) {
    body.features = current.features;
  }
  return body;
}

// ── Validación por paso y errores del servidor ───────────────────────────────────────────────

export const stepFields: Record<WizardStep, readonly (ScalarField | 'attributes.*')[]> = {
  ubicacion: [
    'propertyType',
    'uniqueIdentifier',
    'territorialUnitCode',
    'address',
    'addressVisibility',
    'latitude',
    'longitude',
  ],
  caracteristicas: ['builtArea', 'landArea', 'description', 'attributes.*'],
  encargo: [
    'operation',
    'mandateType',
    'startDate',
    'endDate',
    'listPrice',
    'visitInstructions',
    'memberNotes',
    'netPrice',
    'minPrice',
    'commissionValue',
    'ownerName',
    'ownerPhone',
    'ownerEmail',
  ],
};

const FIELD_BY_PATH: Record<string, PropertyFormField> = {
  propertyType: 'propertyType',
  uniqueIdentifier: 'uniqueIdentifier',
  territorialUnitCode: 'territorialUnitCode',
  address: 'address',
  addressVisibility: 'addressVisibility',
  'location.latitude': 'latitude',
  'location.longitude': 'longitude',
  builtArea: 'builtArea',
  landArea: 'landArea',
  description: 'description',
  listPriceMinor: 'listPrice',
  'mandate.operation': 'operation',
  'mandate.type': 'mandateType',
  'mandate.startDate': 'startDate',
  'mandate.endDate': 'endDate',
  'mandate.visitInstructions': 'visitInstructions',
  'mandate.memberNotes': 'memberNotes',
  'mandate.privateTerms.netPriceMinor': 'netPrice',
  'mandate.privateTerms.minPriceMinor': 'minPrice',
  'mandate.privateTerms.commission.value': 'commissionValue',
  'mandate.privateTerms.commission': 'commissionValue',
  'mandate.privateTerms.ownerContact.name': 'ownerName',
  'mandate.privateTerms.ownerContact.phone': 'ownerPhone',
  'mandate.privateTerms.ownerContact.email': 'ownerEmail',
};

function fieldForPath(path: string): PropertyFormField | null {
  if (path.startsWith('attributes.')) return path as PropertyFormField;
  return FIELD_BY_PATH[path] ?? null;
}

function collect(
  fields: Set<PropertyFormField>,
  issues: readonly { path: readonly PropertyKey[] }[],
  prefix: readonly string[] = [],
) {
  for (const issue of issues) {
    const field = fieldForPath([...prefix, ...issue.path.map(String)].join('.'));
    if (field) fields.add(field);
  }
}

const ubicacionSchema = registerPropertyBodySchema.pick({
  propertyType: true,
  uniqueIdentifier: true,
  territorialUnitCode: true,
  address: true,
  addressVisibility: true,
});
const mandateSchema = registerPropertyBodySchema.shape.mandate.pick({
  operation: true,
  type: true,
  startDate: true,
  endDate: true,
});

/** Campos del paso que no cumplen las reglas del contrato (y las de `definitions` en el paso 2). */
export function validateStep(
  step: WizardStep,
  v: PropertyFormValues,
  definitions: PropertyDefinitions | undefined,
  locale: string,
): Set<PropertyFormField> {
  const fields = new Set<PropertyFormField>();
  if (step === 'ubicacion') {
    collect(fields, ubicacionSchema.safeParse(v).error?.issues ?? []);
    const hasLat = !blank(v.latitude);
    const hasLng = !blank(v.longitude);
    if (hasLat || hasLng) {
      const lat = parseCoordinate(v.latitude);
      const lng = parseCoordinate(v.longitude);
      if (lat === null || lat < -90 || lat > 90) fields.add('latitude');
      if (lng === null || lng < -180 || lng > 180) fields.add('longitude');
    }
  } else if (step === 'caracteristicas') {
    for (const field of ['builtArea', 'landArea'] as const) {
      if (!blank(v[field]) && parseArea(v[field], locale) === null) fields.add(field);
    }
    if (v.description.length > 10000) fields.add('description');
    if (definitions) {
      const result = attributesSchema(definitions).safeParse(v.attributes);
      if (!result.success) collect(fields, result.error.issues, ['attributes']);
    }
  } else {
    const result = mandateSchema.safeParse({
      operation: v.operation,
      type: v.mandateType,
      startDate: v.startDate,
      endDate: v.endDate,
    });
    collect(fields, result.error?.issues ?? [], ['mandate']);
    if (!fields.has('startDate') && !fields.has('endDate') && v.endDate < v.startDate) {
      fields.add('endDate');
    }
    if (parseAmountInput(v.listPrice, locale) === null) fields.add('listPrice');
    if (v.visitInstructions.length > 2000) fields.add('visitInstructions');
    if (v.memberNotes.length > 2000) fields.add('memberNotes');
    if (v.privateTermsOpen) validatePrivateTerms(v, locale, fields);
  }
  return fields;
}

function validatePrivateTerms(
  v: PropertyFormValues,
  locale: string,
  fields: Set<PropertyFormField>,
) {
  if (!blank(v.netPrice) && parseAmountInput(v.netPrice, locale) === null) fields.add('netPrice');
  if (!blank(v.minPrice) && parseAmountInput(v.minPrice, locale) === null) fields.add('minPrice');
  if (
    !blank(v.commissionValue) &&
    parseCommissionValue(v.commissionKind, v.commissionValue, locale) === null
  ) {
    fields.add('commissionValue');
  }
  if (blank(v.ownerName) && (!blank(v.ownerPhone) || !blank(v.ownerEmail))) fields.add('ownerName');
  if (v.ownerName.length > 200) fields.add('ownerName');
  if (v.ownerPhone.length > 30) fields.add('ownerPhone');
  if (!blank(v.ownerEmail) && !z.email().safeParse(v.ownerEmail.trim()).success) {
    fields.add('ownerEmail');
  }
}

const toPathString = (path: unknown): string | null => {
  if (typeof path === 'string') return path;
  if (Array.isArray(path)) return path.map(String).join('.');
  return null;
};

/** Campos que el servidor marcó (`errors[].path` o `details.issues[].path`). */
export function fieldsFromApiError(error: ApiError): Set<PropertyFormField> {
  const fields = new Set<PropertyFormField>();
  const paths = (error.errors ?? []).map((e) => e.path);
  const issues = error.details?.issues;
  if (Array.isArray(issues)) {
    for (const issue of issues) {
      const path = toPathString((issue as { path?: unknown } | null)?.path);
      if (path) paths.push(path);
    }
  }
  for (const path of paths) {
    const field = fieldForPath(path);
    if (field) fields.add(field);
  }
  return fields;
}

export function firstStepWithError(fields: Set<PropertyFormField>): WizardStep | null {
  for (const step of WIZARD_STEPS) {
    const owned = stepFields[step];
    for (const field of fields) {
      if (
        field.startsWith('attributes.')
          ? owned.includes('attributes.*')
          : owned.includes(field as ScalarField)
      ) {
        return step;
      }
    }
  }
  return null;
}
