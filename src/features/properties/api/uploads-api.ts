import { z } from 'zod';
import { NetworkError, putToPresignedUrl, type HttpClient } from '@/lib/http';
import {
  uploadTicketSchema,
  type DocumentUploadBody,
  type MediaLinksBody,
  type MediaUploadBody,
  type UploadTicket,
} from '@/lib/api/schemas';

const noContent = z.void();
// El cuerpo `{ status }` de `POST /media/{id}/complete` no está en el contrato: el estado real
// sale del polling del detalle, así que se ignora.
const anyBody = z.unknown().transform(() => undefined);

export type MediaKind = 'photo' | 'floor_plan';

/** La subida directa a la URL prefirmada falló: `expired` si la firma venció o no es válida. */
export class UploadError extends Error {
  readonly kind: 'expired' | 'failed';

  constructor(kind: 'expired' | 'failed') {
    super(kind === 'expired' ? 'La URL de subida venció' : 'No se pudo subir el archivo');
    this.name = 'UploadError';
    this.kind = kind;
  }
}

export type UploadsApi = {
  requestMediaUpload(propertyId: string, body: MediaUploadBody): Promise<UploadTicket>;
  completeMedia(mediaId: string): Promise<void>;
  reorderMedia(propertyId: string, kind: MediaKind, mediaIds: string[]): Promise<void>;
  deleteMedia(mediaId: string): Promise<void>;
  setMediaLinks(propertyId: string, body: MediaLinksBody): Promise<void>;
  requestDocumentUpload(propertyId: string, body: DocumentUploadBody): Promise<UploadTicket>;
  completeDocument(documentId: string): Promise<void>;
  deleteDocument(documentId: string): Promise<void>;
  uploadToPresignedUrl(ticket: UploadTicket, file: Blob, signal?: AbortSignal): Promise<void>;
};

const enc = encodeURIComponent;

/** Medios, documentos y subida directa a la URL prefirmada (sin cookies ni `Authorization`). */
export function createUploadsApi(http: HttpClient, fetchImpl?: typeof fetch): UploadsApi {
  return {
    requestMediaUpload: (propertyId, body) =>
      http.request({
        host: 'country',
        path: `/properties/${enc(propertyId)}/media/uploads`,
        method: 'POST',
        body,
        schema: uploadTicketSchema,
      }),
    completeMedia: (mediaId) =>
      http.request({
        host: 'country',
        path: `/media/${enc(mediaId)}/complete`,
        method: 'POST',
        schema: anyBody,
      }),
    reorderMedia: (propertyId, kind, mediaIds) =>
      http.request({
        host: 'country',
        path: `/properties/${enc(propertyId)}/media/order`,
        method: 'PUT',
        body: { kind, mediaIds },
        schema: noContent,
      }),
    deleteMedia: (mediaId) =>
      http.request({
        host: 'country',
        path: `/media/${enc(mediaId)}`,
        method: 'DELETE',
        schema: noContent,
      }),
    setMediaLinks: (propertyId, body) =>
      http.request({
        host: 'country',
        path: `/properties/${enc(propertyId)}/media-links`,
        method: 'PUT',
        body,
        schema: noContent,
      }),
    requestDocumentUpload: (propertyId, body) =>
      http.request({
        host: 'country',
        path: `/properties/${enc(propertyId)}/documents/uploads`,
        method: 'POST',
        body,
        schema: uploadTicketSchema,
      }),
    completeDocument: (documentId) =>
      http.request({
        host: 'country',
        path: `/documents/${enc(documentId)}/complete`,
        method: 'POST',
        schema: noContent,
      }),
    deleteDocument: (documentId) =>
      http.request({
        host: 'country',
        path: `/documents/${enc(documentId)}`,
        method: 'DELETE',
        schema: noContent,
      }),
    uploadToPresignedUrl: async (ticket, file, signal) => {
      let response: Response;
      try {
        response = await putToPresignedUrl(
          {
            url: ticket.uploadUrl,
            contentType: ticket.headers['content-type'],
            body: file,
            ...(signal ? { signal } : {}),
          },
          fetchImpl,
        );
      } catch (error) {
        throw new NetworkError(error);
      }
      if (!response.ok) throw new UploadError(response.status === 403 ? 'expired' : 'failed');
    },
  };
}
