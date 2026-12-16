# Fase 2: onboarding Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Crear cuenta, registrar inmobiliaria, seguir/corregir la solicitud y continuar con una invitación pegada.

**Architecture:** Feature nuevo `onboarding` (formulario, selector, estado); `auth` e `invitations` se extienden; las rutas componen las features. La guarda `protected` separa a quien tiene inmobiliaria no activa.

**Tech Stack:** React 19, TanStack Router/Query, shadcn/ui, Zod generado, Vitest + MSW.

**Spec:** `docs/superpowers/specs/2026-12-15-fase-2-onboarding-design.md`

## Global Constraints
- Tipos y Zod solo desde `@/lib/api/schemas` (fachada sobre lo generado).
- Permisos con `assertCan` / `can`; nunca por rol. Sin cambios en el catálogo.
- Textos en `src/lib/i18n/es.ts`; fechas con `me.config.locale`.
- Controles shadcn; sin `<select>` nativos. Sin datos falsos fuera de `src/test/`.
- Una feature no importa de otra.
- Contraseña mínima 12; búsqueda territorial `q` mínimo 3 letras; `taxIdType: 'NIT'`.
- El token de invitación vive solo en memoria (ADR-0003).

## Review Focus
1. Doble clic en "Enviar solicitud" o "Reenviar": una sola petición (test en T3 y T4).
2. Respuestas de búsqueda fuera de orden: solo se muestran las del `q` actual (T3, query key por `q`).
3. Borrar un campo opcional al corregir: el PATCH manda `null`, no lo omite (T4, diff).
4. Sesión vencida con el formulario abierto: 401 lleva a login, no a un error genérico (T3).
5. Enlace pegado con espacios, sin `#token=` o de otra página: error en el campo, sin navegar (T2).

---

### Task 1: Crear cuenta
**Files:** Create `src/features/auth/screens/SignUpPage.tsx` (+test), `src/routes/crear-cuenta.tsx`; Modify `LoginPage.tsx`, `useAuthNavigation.ts`, `es.ts`, `public-paths.test.ts`.
**Produces:** ruta `/crear-cuenta`; `SignUpPage(): JSX.Element`.
- [ ] Tests: envía `{name,email,password}` a sign-up y luego sign-in y termina en `/sin-acceso`; contraseña de 11 no envía y muestra `passwordShort`; `USER_ALREADY_EXISTS` muestra `es.auth.errors.userExists`; login enlaza a `/crear-cuenta`.
- [ ] Ver fallar; implementar con `useAuthApi`, `authErrorMessage`, `useCountdown`; ver pasar; commit.

### Task 2: `/sin-acceso` con dos caminos
**Files:** Create `src/features/invitations/link.ts` (+test), `src/features/invitations/components/PasteInvitationForm.tsx`; Modify `NoAccessPage.tsx` (+test), `routes/sin-acceso.tsx`, `es.ts`.
**Produces:** `tokenFromLink(raw: string): string | null`; `PasteInvitationForm({ onToken }: { onToken: () => void })`; `NoAccessPage({ invitation }: { invitation: ReactNode })`.
- [ ] Tests: `tokenFromLink(' https://app.test/invitaciones/aceptar#token=abc ') === 'abc'`; `null` para `''`, `'hola'`, `'https://app.test/otra#token=abc'`, `'https://app.test/invitaciones/aceptar'`; enlace válido navega a `/invitaciones/aceptar` sin token en la URL; enlace de registro apunta a `/registrar-inmobiliaria`.
- [ ] Ver fallar; implementar; ver pasar; commit.

### Task 3: Selector de municipio y registro
**Files:** Create `src/features/onboarding/{api/onboarding-api.ts,hooks/*.ts,messages.ts,model.ts,components/AgencyForm.tsx,components/MunicipalitySelect.tsx,screens/RegisterAgencyScreen.tsx}` (+tests), `src/routes/registrar-inmobiliaria.tsx`, `components/ui/{command,popover}.tsx` vía `pnpm dlx shadcn add`; Modify `schemas.ts`, `es.ts`, `public-paths.test.ts`.
**Produces:** `type AgencyFormValues` (strings: tradeName, legalName, taxId, email, phone, officeName, municipalityCode, officeAddress, officePhone); `toRegisterBody(v): RegisterAgencyBody`; `AgencyForm({ initial, initialMunicipalityLabel?, submitLabel, pending, error, onSubmit })`; `applicationError(error): { field?: keyof AgencyFormValues; message: string }`; `createOnboardingApi(http)` con `register/get/update/resubmit/searchMunicipalities`.
- [ ] Tests: el POST lleva `taxIdType:'NIT'`, `mainOffice.territorialUnitCode:'05001'`, opcionales vacíos como `null`; 2 letras no piden municipios; sin resultados muestra vacío; error de búsqueda se muestra; `tax_id_in_use` e `invalid_tax_id` en NIT, `unknown_territorial_unit` en municipio; doble clic = 1 POST; 401 → `/iniciar-sesion`; éxito → `/inmobiliaria-inactiva`; con membresía la ruta redirige.
- [ ] Ver fallar; implementar; ver pasar; commit (lockfile: solo lo de `cmdk`).

### Task 4: Estado, corrección, reenvío y guarda
**Files:** Create `onboarding/screens/{ApplicationSection,EditApplicationScreen}.tsx` (+tests), `onboarding/components/ResubmitDialog.tsx`, `src/routes/inmobiliaria-inactiva_.corregir.tsx`; Modify `AgencyStatusPage.tsx`, `routes/inmobiliaria-inactiva.tsx`, `session/guard.ts` (+test), `model.ts`, `es.ts`, `public-paths.test.ts`.
**Consumes:** todo lo producido en T3.
**Produces:** `toUpdateBody(initial: AgencyFormValues, current: AgencyFormValues): UpdateAgencyBody`; `AgencyStatusPage` acepta `children?: ReactNode`.
- [ ] Tests: guard `protected` con `pending|changes_requested|rejected|suspended|terminated` → `{to:'/inmobiliaria-inactiva'}`, con `active|null` → `null`; `toUpdateBody(x,x)` es `{}`; borrar teléfono → `{phone:null}`; cambiar solo dirección → `{mainOffice:{address}}` sin `location`; `pending` muestra datos sin Corregir ni Reenviar; `changes_requested` muestra `reviewReason` + ambos botones; sin `agency.resubmit` no hay Reenviar; sin `agency.update` no hay Corregir y la ruta muestra ForbiddenState; reenviar pide confirmación y hace 1 POST; `agency_not_editable` se muestra en español.
- [ ] Ver fallar; implementar; ver pasar; commit.

### Task 5: Correo distinto, a11y y cierre
**Files:** Modify `AcceptInvitationScreen.tsx` (+test), `es.ts`; Create `src/features/onboarding/a11y.test.tsx`; Modify `src/features/auth/a11y.test.tsx`.
- [ ] Tests: 403/409 `invitation_email_mismatch` muestra el correo invitado y conserva el token para reintentar tras "Usar otra cuenta"; a11y de registro, estado devuelto, corregir, `/crear-cuenta`, `/sin-acceso`.
- [ ] Ver fallar; implementar; ver pasar.
- [ ] `pnpm lint && pnpm format:check && pnpm typecheck && pnpm test && pnpm build`; revisar móvil y escritorio en navegador; commit.
