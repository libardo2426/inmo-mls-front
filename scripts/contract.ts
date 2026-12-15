/**
 * Sincroniza el contrato del backend (OpenAPI y permisos de usuario) con `docs/backend/`.
 *
 *   node scripts/contract.ts sync    copia desde el backend y regenera el código
 *   node scripts/contract.ts check   falla si la copia difiere del backend (no escribe)
 *
 * Variables: BACKEND_REPO (por defecto `../innmo-mls`) y BACKEND_REF (por defecto `origin/main`).
 * Solo lee el backend con `git show`; nunca escribe en él.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const OPENAPI_BACKEND_PATH = 'apps/core-api/openapi.json';
const CATALOG_BACKEND_PATH = 'libs/shared/permissions/src/lib/catalog.ts';
const OPENAPI_FILE = 'docs/backend/openapi.json';
const PERMISSIONS_FILE = 'docs/backend/permissions.json';
const SOURCE_FILE = 'docs/backend/SOURCE';

/** Fábricas del catálogo del backend que producen permisos de audiencia `user`. */
const USER_FACTORIES = new Set(['read', 'write', 'networkAdmin']);
/** Constante del catálogo del backend para los permisos de audiencia `system`. */
const SYSTEM_FACTORY = 'system';

export function serializePermissions(list: string[]): string {
  return JSON.stringify(list, null, 2) + '\n';
}

/** Nombres ordenados de los permisos de audiencia `user` del `catalog.ts` del backend. */
export function extractUserPermissions(catalogSource: string): string[] {
  const names: string[] = [];
  let found = 0;
  for (const match of catalogSource.matchAll(/'([a-z_]+\.[a-z_]+)':\s*([A-Za-z]+)/g)) {
    const name = match[1] as string;
    const factory = match[2] as string;
    found += 1;
    if (USER_FACTORIES.has(factory)) names.push(name);
    else if (factory !== SYSTEM_FACTORY) {
      throw new Error(`Fábrica desconocida en ${name}: ${factory}`);
    }
  }
  if (found === 0) throw new Error('No se encontró ninguna entrada de permisos en el catálogo');
  return names.sort();
}

type Texts = { openapi: string; permissions: string };

/** Archivos de `docs/backend/` cuyo contenido difiere entre `current` y `next`. */
export function diffContract(current: Texts, next: Texts): string[] {
  const different: string[] = [];
  if (current.openapi !== next.openapi) different.push(OPENAPI_FILE);
  if (current.permissions !== next.permissions) different.push(PERMISSIONS_FILE);
  return different;
}

function git(repo: string, args: string[]): string {
  return execFileSync('git', ['-C', repo, ...args], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

/** Lee el contrato del backend en `ref` sin tocar su árbol de trabajo. */
export function readBackend(opts: { repo: string; ref: string }): {
  openapi: string;
  permissions: string[];
  commit: string;
} {
  const { repo, ref } = opts;
  try {
    if (ref.startsWith('origin/')) git(repo, ['fetch', 'origin', '--quiet']);
    return {
      openapi: git(repo, ['show', `${ref}:${OPENAPI_BACKEND_PATH}`]),
      permissions: extractUserPermissions(git(repo, ['show', `${ref}:${CATALOG_BACKEND_PATH}`])),
      commit: git(repo, ['rev-parse', '--short', ref]).trim(),
    };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`No se pudo leer ${ref} en ${repo}: ${reason}`, { cause: error });
  }
}

function readLocal(file: string): string {
  return existsSync(file) ? readFileSync(file, 'utf8') : '';
}

function main(command: string | undefined): number {
  if (command !== 'sync' && command !== 'check') {
    console.error('Uso: node scripts/contract.ts sync|check');
    return 2;
  }
  const repo = process.env.BACKEND_REPO ?? '../innmo-mls';
  const ref = process.env.BACKEND_REF ?? 'origin/main';
  // Todo se calcula antes de escribir: un fallo no deja la copia a medias.
  const backend = readBackend({ repo, ref });
  const next: Texts = {
    openapi: backend.openapi,
    permissions: serializePermissions(backend.permissions),
  };
  const different = diffContract(
    { openapi: readLocal(OPENAPI_FILE), permissions: readLocal(PERMISSIONS_FILE) },
    next,
  );

  if (command === 'check') {
    if (different.length === 0) {
      console.log(`El contrato está al día con ${ref} (${backend.commit}).`);
      return 0;
    }
    console.error(`El contrato difiere del backend (${ref} @ ${backend.commit}):`);
    for (const file of different) console.error(`  - ${file}`);
    console.error('Ejecute `pnpm contract:sync`, revise los cambios y corrija lo que se rompa.');
    return 1;
  }

  writeFileSync(OPENAPI_FILE, next.openapi);
  writeFileSync(PERMISSIONS_FILE, next.permissions);
  writeFileSync(SOURCE_FILE, `${backend.commit}\n`);
  execFileSync('node_modules/.bin/openapi-ts', [], { stdio: 'inherit' });
  console.log(`Contrato sincronizado con ${ref} @ ${backend.commit}.`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = main(process.argv[2]);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
