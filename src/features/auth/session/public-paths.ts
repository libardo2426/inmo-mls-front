import type { AnyRoute } from '@tanstack/react-router';

/** Id de la ruta de diseño bajo la que cuelga todo lo que exige sesión. */
const PROTECTED_LAYOUT_ID = '/_protegido';

function childrenOf(route: AnyRoute): AnyRoute[] {
  const children: unknown = route.children;
  if (!children) return [];
  return (Array.isArray(children) ? children : Object.values(children)) as AnyRoute[];
}

/**
 * Rutas que se pueden abrir sin sesión, derivadas del árbol del router: las hojas que no
 * cuelgan de `/_protegido`. Así una ruta pública nueva no exige editar una lista a mano.
 */
export function publicPaths(tree: AnyRoute): ReadonlySet<string> {
  const paths = new Set<string>();
  const visit = (route: AnyRoute) => {
    if (route.id === PROTECTED_LAYOUT_ID) return;
    const children = childrenOf(route);
    if (children.length === 0) paths.add(route.fullPath);
    else children.forEach(visit);
  };
  childrenOf(tree).forEach(visit);
  return paths;
}
