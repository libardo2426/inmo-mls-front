/**
 * `PUT` directo a una URL prefirmada (S3). Va aparte del cliente HTTP único porque no lleva
 * cookies ni `Authorization` ni pasa por el prefijo de la API; solo se permite `fetch` en este módulo.
 * El `content-type` es parte de la firma: debe ser exactamente el del ticket.
 */
export function putToPresignedUrl(
  input: { url: string; contentType: string; body: Blob; signal?: AbortSignal },
  fetchImpl?: typeof fetch,
): Promise<Response> {
  const doFetch: typeof fetch = fetchImpl ?? ((url, init) => fetch(url, init));
  return doFetch(input.url, {
    method: 'PUT',
    body: input.body,
    credentials: 'omit',
    headers: { 'content-type': input.contentType },
    ...(input.signal ? { signal: input.signal } : {}),
  });
}
