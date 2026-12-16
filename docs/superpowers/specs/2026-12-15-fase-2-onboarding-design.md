# Fase 2: alta de la inmobiliaria (onboarding)

## Context

Hoy quien tiene cuenta pero no membresía queda atrapado en `/sin-acceso`, y quien no tiene cuenta solo puede crearla desde un enlace de invitación. Al terminar la fase, un broker nuevo puede crear su cuenta, registrar su inmobiliaria, ver su solicitud, corregirla si se la devuelven y entrar al portal cuando la aprueben. Un invitado puede continuar pegando su enlace.

Decidido contigo: hay sign-up; "rechazada" queda fuera (depende de B-6 del backend); "Tengo una invitación" es un campo para pegar el enlace.

El contrato tiene todos los endpoints. El de municipios solo exige sesión, no membresía. No hay cambios en el catálogo de permisos.

## Enfoque

Un feature nuevo `src/features/onboarding/` para registro, corrección y selector territorial; las rutas componen con `auth` e `invitations` (se respetan los límites entre features). Se extienden `/inmobiliaria-inactiva` y `/invitaciones/aceptar` en vez de duplicarlas. Descartado: un asistente único de varios pasos, porque repetiría guardas y pantallas que ya existen.

## Rutas y pantallas

| Ruta | Guarda | Pantalla |
|---|---|---|
| `/crear-cuenta` (nueva) | `enforce('public-only')` | Nombre, correo, contraseña 12+. `signUpEmail` + `signInEmail`; la guarda lleva a `/sin-acceso`. Enlace desde y hacia login. |
| `/sin-acceso` (rediseño) | `enforce('no-access')` | Dos tarjetas: Registrar mi inmobiliaria / Tengo una invitación (pegar enlace). Conserva cerrar sesión. |
| `/registrar-inmobiliaria` (nueva) | `enforce('no-access')` | Nombre comercial, razón social, NIT con DV, correo y teléfono; sede: nombre, municipio, dirección, teléfono. |
| `/inmobiliaria-inactiva` (extender) | `enforce('agency-inactive')` | `GET /agencies/:id`. Pendiente: datos enviados y "Volver a intentar". Devuelta: `reviewReason`, "Corregir" y "Reenviar" (con confirmación). Suspendida o de baja: mensaje actual. |
| `/inmobiliaria-inactiva/corregir` (nueva) | `agency-inactive` + `assertCan('agency.update')` | El mismo formulario, precargado. `PATCH` con solo los campos cambiados (el GET no devuelve `mainOffice.location`, no hay que pisarla). |
| `/invitaciones/aceptar` (ajuste) | sin cambio | Ante `invitation_email_mismatch`: mostrar el correo invitado y "Usar otra cuenta" junto al error, conservando el token. |

## Componentes y piezas

- `onboarding/components/AgencyForm.tsx`: compartido por registro y corrección. Valida con el Zod generado (`RegisterAgencyBody`, `UpdateAgencyBody`) expuesto desde `src/lib/api/schemas.ts`.
- `onboarding/components/MunicipalitySelect.tsx`: combobox con búsqueda (`q`, mínimo 3 letras, con debounce), muestra "Municipio, Departamento". Requiere `command` y `popover` de shadcn (agrega `cmdk`). País desde la config (`TENANT_CODE`), porque sin membresía no hay `me` completo.
- `onboarding/components/ResubmitDialog.tsx`: confirmación; reutilizar `ActionDialog` de `components/shared`.
- `invitations/components/PasteInvitationForm.tsx`: usa `readTokenFromHash` y `setInvitationToken` de `token.ts`; el token sigue solo en memoria.
- Se reutilizan `AuthCard`, `LogoutButton`, `ErrorState`, `ForbiddenState`, `AgencyStatusBadge` (compuesto en la ruta), `useTerritoryName`, `authErrorMessage`, `useCountdown`.
- Textos en `lib/i18n/es.ts`; fechas con `useFormatDate`.

## Hooks de TanStack Query

- `useRegisterAgency`: `POST /agencies`; al terminar invalida `/me` y va a `/inmobiliaria-inactiva`. Muestra `trade_name_in_use` como aviso no bloqueante.
- `useMyApplication(agencyId)`: `GET /agencies/:id`; `agencyId` sale de `/me`.
- `useUpdateApplication`, `useResubmitApplication`: `PATCH` y `resubmit`; invalidan solicitud y `/me`.
- `useMunicipalitySearch(q)`.

## Sesión y redirecciones

- `session/guard.ts`: la regla `protected` manda a `/inmobiliaria-inactiva` si `agencyStatus` no es `null` ni `active`. Hoy eso solo ocurre tras un 403, así que un broker pendiente vería primero el portal. El personal del MLS (`agencyStatus: null`) no cambia.
- Tras aprobar: "Volver a intentar" invalida `/me` y la guarda lleva a `/`. Tras aceptar: igual que hoy.
- Las rutas nuevas fuera de `_protegido` cuentan como públicas para el manejador global de 401, así que manejan su propio 401 llevando a login.

## Errores

`tax_id_in_use`, `invalid_tax_id`, `unknown_territorial_unit` junto a su campo; `invalid_agency_attributes` general; `already_member` refresca `/me`; `agency_not_editable` refresca el estado; 401, 403 por código, 429 con cuenta regresiva. Todo por `ApiError`, en español.

## Tests (escritos antes del código)

- Unitarios: guard (cada `agencyStatus`, personal del MLS), mapeo de errores, diff del PATCH, parseo del enlace pegado.
- Pantallas con MSW: sign-up, `/sin-acceso`, registro, estado por cada status, corregir y reenviar, correo distinto.
- Permisos: sin `agency.update` se ve `ForbiddenState` en corregir y no aparece el botón; sin `agency.resubmit` no aparece Reenviar.
- Estados de carga, vacío (búsqueda sin municipios), error y sin permiso.
- `a11y.test.tsx` de onboarding y casos nuevos en los de auth.

## Orden

1. Rama `feat/front-fase-2-onboarding` desde `fix/miembros-paginados` (tiene 2 commits que no están en `master`; el PR los arrastrará si no se fusionan antes).
2. Guardar este diseño en `docs/superpowers/specs/2026-12-15-fase-2-onboarding-design.md`.
3. Sign-up, luego `/sin-acceso` y pegar enlace.
4. Selector y registro.
5. Estado, corrección, reenvío y guard.
6. Correo distinto, a11y y cierre.

`pnpm-lock.yaml` ya tiene cambios tuyos sin commitear y `cmdk` lo va a tocar: no incluiré tus cambios en mis commits; si no se pueden separar, te aviso antes de commitear ese archivo.

## Verificación

`pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`, `pnpm build`. Prueba manual (`app.localtest.me:5173`, móvil y escritorio):

1. Usuario nuevo: crear cuenta, registrar inmobiliaria, ver "Pendiente".
2. Admin del MLS: devolver con motivo. Broker: ver motivo, corregir, reenviar.
3. Admin: aprobar. Broker: "Volver a intentar" y entra al portal.
4. Agent invitado: pegar el enlace de Mailpit, aceptar. Repetir con otra cuenta para ver correo distinto.
5. Admin y compliance: siguen entrando igual, sin pasar por onboarding.

## Pendientes detectados (fuera de alcance)

- Solicitud rechazada invisible para quien la envió (B-6).
- `PropertyFiltersBar.tsx` usa `<select>` nativos y pide el municipio por código.
- `InvitationAuthPanel` no permite completar el login de una cuenta con 2FA.
- `attributes` de la inmobiliaria los define el país, pero `/me` no expone esa definición: el formulario no los incluye.
