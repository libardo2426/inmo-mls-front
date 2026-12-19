import { z } from 'zod';
import type { HttpClient } from '@/lib/http';
import { MINOR_UNIT_DECIMALS } from '../format-money';
import type { PropertyFilters } from '../model';
import { propertyDetailSchema, type PropertyDetail } from './property-detail-schema';
import {
  createdReportSchema,
  documentDownloadSchema,
  propertyDefinitionsSchema,
  propertyListPageSchema,
  registerPropertyResponseSchema,
  type OfferedCommissionBody,
  type RegisterPropertyBody,
  type RegisterPropertyResponse,
  type UpdatePropertyBody,
  type CreatedReport,
  type CreateReportBody,
  type DocumentDownload,
  propertyTypesSchema,
  type PropertyDefinitions,
  type PropertyListPage,
  type PropertyTypeOption,
} from '@/lib/api/schemas';

export type PropertyListInput = PropertyFilters & {
  limit?: number;
  signal?: AbortSignal;
};

const toMinor = (amount: number | undefined) =>
  amount === undefined ? undefined : amount * 10 ** MINOR_UNIT_DECIMALS;

const noContent = z.void();

export type Operation = 'sale' | 'lease';

export type PropertiesApi = {
  list(input?: PropertyListInput): Promise<PropertyListPage>;
  get(id: string, signal?: AbortSignal): Promise<PropertyDetail>;
  types(signal?: AbortSignal): Promise<PropertyTypeOption[]>;
  definitions(code: string, signal?: AbortSignal): Promise<PropertyDefinitions>;
  downloadDocument(id: string): Promise<DocumentDownload>;
  report(id: string, body: CreateReportBody): Promise<CreatedReport>;
  register(body: RegisterPropertyBody): Promise<RegisterPropertyResponse>;
  update(id: string, body: UpdatePropertyBody): Promise<void>;
  setListPrice(id: string, operation: Operation, amountMinor: string): Promise<void>;
  setOfferedCommission(
    id: string,
    operation: Operation,
    body: OfferedCommissionBody,
  ): Promise<void>;
};

/** Cliente de `/v1/properties*` (lectura, alta, edición, precios y comisión) sobre el cliente HTTP único. */
export function createPropertiesApi(http: HttpClient): PropertiesApi {
  return {
    list: ({ signal, type, territory, agency, priceMin, priceMax, ...rest } = {}) =>
      http.request({
        host: 'country',
        path: '/properties',
        query: {
          ...rest,
          propertyType: type,
          territorialUnitCode: territory,
          agencyId: agency,
          priceMin: toMinor(priceMin),
          priceMax: toMinor(priceMax),
        },
        schema: propertyListPageSchema,
        ...(signal ? { signal } : {}),
      }),
    types: async (signal) =>
      (
        await http.request({
          host: 'country',
          path: '/property-types',
          schema: propertyTypesSchema,
          ...(signal ? { signal } : {}),
        })
      ).items,
    definitions: (code, signal) =>
      http.request({
        host: 'country',
        path: `/property-types/${encodeURIComponent(code)}/definitions`,
        schema: propertyDefinitionsSchema,
        ...(signal ? { signal } : {}),
      }),
    downloadDocument: (id) =>
      http.request({
        host: 'country',
        path: `/documents/${encodeURIComponent(id)}/download`,
        schema: documentDownloadSchema,
      }),
    report: (id, body) =>
      http.request({
        host: 'country',
        path: `/properties/${encodeURIComponent(id)}/reports`,
        method: 'POST',
        body,
        schema: createdReportSchema,
      }),
    register: (body) =>
      http.request({
        host: 'country',
        path: '/properties',
        method: 'POST',
        body,
        schema: registerPropertyResponseSchema,
      }),
    update: (id, body) =>
      http.request({
        host: 'country',
        path: `/properties/${encodeURIComponent(id)}`,
        method: 'PATCH',
        body,
        schema: noContent,
      }),
    setListPrice: (id, operation, amountMinor) =>
      http.request({
        host: 'country',
        path: `/properties/${encodeURIComponent(id)}/list-prices/${operation}`,
        method: 'PUT',
        body: { amountMinor },
        schema: noContent,
      }),
    setOfferedCommission: (id, operation, body) =>
      http.request({
        host: 'country',
        path: `/properties/${encodeURIComponent(id)}/offered-commissions/${operation}`,
        method: 'PUT',
        body,
        schema: noContent,
      }),
    get: (id, signal) =>
      http.request({
        host: 'country',
        path: `/properties/${encodeURIComponent(id)}`,
        schema: propertyDetailSchema,
        ...(signal ? { signal } : {}),
      }),
  };
}
