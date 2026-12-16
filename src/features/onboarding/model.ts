import type { AgencyApplication, RegisterAgencyBody, UpdateAgencyBody } from '@/lib/api/schemas';

export type AgencyFormValues = {
  tradeName: string;
  legalName: string;
  taxId: string;
  email: string;
  phone: string;
  officeName: string;
  municipalityCode: string;
  officeAddress: string;
  officePhone: string;
};

export type AgencyFormField = keyof AgencyFormValues;

export const emptyValues: AgencyFormValues = {
  tradeName: '',
  legalName: '',
  taxId: '',
  email: '',
  phone: '',
  officeName: '',
  municipalityCode: '',
  officeAddress: '',
  officePhone: '',
};

const orNull = (value: string) => value.trim() || null;

export function toRegisterBody(v: AgencyFormValues): RegisterAgencyBody {
  return {
    tradeName: v.tradeName.trim(),
    legalName: v.legalName.trim(),
    taxIdType: 'NIT',
    taxId: v.taxId.trim(),
    email: orNull(v.email),
    phone: orNull(v.phone),
    mainOffice: {
      name: v.officeName.trim(),
      territorialUnitCode: v.municipalityCode,
      address: orNull(v.officeAddress),
      phone: orNull(v.officePhone),
    },
  };
}

const FIELD_BY_PATH: Record<string, AgencyFormField> = {
  tradeName: 'tradeName',
  legalName: 'legalName',
  taxId: 'taxId',
  email: 'email',
  phone: 'phone',
  'mainOffice.name': 'officeName',
  'mainOffice.territorialUnitCode': 'municipalityCode',
  'mainOffice.address': 'officeAddress',
  'mainOffice.phone': 'officePhone',
};

/** Campos que no cumplen el Zod generado del registro. */
export function invalidFields(
  result: { success: true } | { success: false; error: { issues: { path: PropertyKey[] }[] } },
): Set<AgencyFormField> {
  const fields = new Set<AgencyFormField>();
  if (result.success) return fields;
  for (const issue of result.error.issues) {
    const field = FIELD_BY_PATH[issue.path.join('.')];
    if (field) fields.add(field);
  }
  return fields;
}

export function fromApplication(agency: AgencyApplication): AgencyFormValues {
  return {
    tradeName: agency.tradeName,
    legalName: agency.legalName,
    taxId: agency.taxId,
    email: agency.email ?? '',
    phone: agency.phone ?? '',
    officeName: agency.mainOffice.name,
    municipalityCode: agency.mainOffice.territorialUnitCode,
    officeAddress: agency.mainOffice.address ?? '',
    officePhone: agency.mainOffice.phone ?? '',
  };
}

function changed<T extends object>(before: T, after: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(after).filter(([key, value]) => before[key as keyof T] !== value),
  ) as Partial<T>;
}

/**
 * `PATCH` con solo lo que cambió. No se reenvía lo demás: el `GET` no trae `mainOffice.location`
 * y mandar la sede entera podría borrarla.
 */
export function toUpdateBody(
  initial: AgencyFormValues,
  current: AgencyFormValues,
): UpdateAgencyBody {
  const { mainOffice: officeBefore, ...before } = toRegisterBody(initial);
  const { mainOffice: officeAfter, ...after } = toRegisterBody(current);
  const office = changed(officeBefore, officeAfter);
  return {
    ...changed(before, after),
    ...(Object.keys(office).length > 0 ? { mainOffice: office } : {}),
  };
}
