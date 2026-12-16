import { readTokenFromHash } from './token';

const ACCEPT_PATH = '/invitaciones/aceptar';

/** Token de un enlace de invitación pegado a mano; `null` si no es un enlace de aceptación. */
export function tokenFromLink(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  return url.pathname === ACCEPT_PATH ? readTokenFromHash(url.hash) : null;
}
