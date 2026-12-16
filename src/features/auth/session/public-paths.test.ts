import { describe, expect, it } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import { createAppRouter } from '@/app/router';
import { loadConfig } from '@/lib/config';
import { createHttpClient } from '@/lib/http';
import { validConfig } from '@/test/mount';
import { publicPaths } from './public-paths';

/** El router inicializa el árbol (ids y rutas completas); sin él las rutas no tienen `fullPath`. */
function routerTree() {
  const config = loadConfig({ __APP_CONFIG__: validConfig });
  const router = createAppRouter({
    queryClient: new QueryClient(),
    http: createHttpClient({ config }),
  });
  return router.routeTree;
}

describe('publicPaths', () => {
  const paths = publicPaths(routerTree());

  it.each([
    '/iniciar-sesion',
    '/verificar',
    '/activar-2fa',
    '/recuperar',
    '/restablecer',
    '/sin-acceso',
    '/mantenimiento',
    '/sin-conexion',
    '/inmobiliaria-inactiva',
    '/crear-cuenta',
    '/registrar-inmobiliaria',
    '/inmobiliaria-inactiva/corregir',
  ])('incluye %s', (path) => {
    expect(paths.has(path)).toBe(true);
  });

  it.each(['/', '/agencias', '/agencias/', '/agencias/$agencyId'])(
    'excluye %s, que está tras la sesión',
    (path) => {
      expect(paths.has(path)).toBe(false);
    },
  );
});
