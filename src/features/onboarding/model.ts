import type { RegisterAgencyBody } from '@/lib/api/schemas';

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
