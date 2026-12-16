import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { server } from '@/test/server';

// El primer render de una ruta carga su chunk perezoso; con la suite en paralelo 1 s no alcanza.
configure({ asyncUtilTimeout: 5000 });

beforeAll(() => {
  // jsdom no implementa scrollTo; el router lo invoca al navegar.
  window.scrollTo = () => undefined;
  // jsdom no implementa elementFromPoint; input-otp lo usa para detectar el gestor de contraseñas.
  document.elementFromPoint = () => null;
  // jsdom no implementa matchMedia; el menú lateral (useIsMobile) lo usa. Por defecto, escritorio.
  window.matchMedia ??= (query: string): MediaQueryList =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    }) satisfies MediaQueryList;
  // jsdom no implementa ResizeObserver ni scrollIntoView; cmdk (selector de municipio) los usa.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.scrollIntoView ??= () => undefined;
  // jsdom no implementa la captura de puntero; Radix Select la usa al abrir.
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => undefined;
  server.listen({ onUnhandledFrame: 'error' });
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
});

afterAll(() => {
  server.close();
});
