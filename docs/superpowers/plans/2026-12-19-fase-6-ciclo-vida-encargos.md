# Fase 6: ciclo de vida y encargos — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** En la ficha de un inmueble, mover su ciclo de vida (publicar, pausar, reanudar, reservar, anular reserva, cerrar) y gestionar sus encargos (vincular, prorrogar, terminar, condiciones privadas), todo según lo que devuelve el servidor.

**Architecture:** Métodos nuevos en `createPropertiesApi`; dos hooks por dominio (`useLifecycleActions`, `useMandateMutations`) que invalidan `propertyKeys.all`; reglas puras en `lifecycle-rules.ts`; componentes en `components/lifecycle/` y `components/mandates/`. Las confirmaciones usan `ActionDialog` (base compartida de `ReviewDialog`). Sin rutas nuevas: una pestaña `mandates` en la ficha.

**Tech Stack:** React 19, TanStack Router/Query, Zod 4 generado (`@/lib/api/schemas`), shadcn/ui (Dialog, Popover + Command, Tabs), Vitest + Testing Library + MSW (`mountApp`).

**Spec:** `docs/superpowers/specs/2026-12-19-fase-6-ciclo-vida-encargos-design.md`

## Global Constraints

- Tipos y esquemas solo desde `@/lib/api/schemas` (re-exportar `zTransitionBody`, `zClosePropertyBody`, `zLinkMandateBody`, `zExtendMandateBody`, `zPrivateTermsBody` desde `generated/zod.gen`). Nada escrito a mano que el contrato ya tenga.
- Operación fija: `ENABLED_OPERATIONS = ['sale']`; todas las transiciones envían `operation: "sale"` y leen `allowedActions.<acción>.sale`.
- Visibilidad: por `allowedActions` y presencia del dato; nunca por rol ni por `agencyId`. «Prorrogar» = `mandate.active && mandate.mine`. Condiciones privadas: se muestran si `mandate.privateTerms` llega; se editan con `mandate.allowedActions.updatePrivateTerms`.
- Confirmación fuerte (`destructive`, descripción con la consecuencia): cerrar y terminar encargo. Simple: pausar, reservar, anular reserva. Ninguna: publicar, reanudar, prorrogar, condiciones.
- Tras cualquier mutación con éxito: `queryClient.invalidateQueries({ queryKey: propertyKeys.all })`.
- Errores con `propertyErrorText` (por `status` y `code`, nunca `title`); 429 con la espera de `ActionDialog`.
- Textos en `es.ts` (`es.properties.lifecycle.*`, `es.properties.mandates.*`); fechas y números con `me.config.locale`; dinero con `parseAmountInput`/`amountMinorToInput` de `money-input.ts`.
- shadcn/ui; sin controles nativos sin estilo; responsive (diálogos con scroll en móvil).
- Comandos: `export PATH=/tmp/claude-1000/s/575819080613/scratchpad/bin:$PATH` antes de `pnpm`. Encabezado de commit ≤ 100 caracteres.

## Review Focus

1. `allowedActions.<acción>.lease = true` y `.sale = false`: el botón no aparece (se lee solo `sale`). Test en Task 2.
2. Fallo del servidor en una transición (409/422 sin código conocido): el diálogo sigue abierto con mensaje en español y el botón vuelve a estar activo. Test en Task 3.
3. Directorio de agencias que falla o viene vacío al cerrar: aviso, envío bloqueado, nada se rompe. Test en Task 4.
4. Encargo con `privateTerms` ausente pero `updatePrivateTerms: true`: se muestra «Agregar condiciones privadas» sin valores previos; con `privateTerms` presente y flag `false`: solo lectura. Test en Task 8.
5. Prórroga con fecha igual o anterior al fin actual: error local, sin llamar al servidor. Test en Task 7.

---

### Task 1: Cliente de la API

**Files:**
- Modify: `src/lib/api/schemas.ts`, `src/features/properties/api/properties-api.ts`
- Test: `src/features/properties/api/properties-api.test.ts`

**Interfaces:**
- Produces en `schemas.ts`: `transitionBodySchema`, `closePropertyBodySchema` + `type ClosePropertyBody`, `linkMandateBodySchema` + `type LinkMandateBody`, `linkMandateResponseSchema`, `extendMandateBodySchema`, `privateTermsBodySchema` + `type PrivateTermsBody`.
- Produces en `PropertiesApi`:
  - `type LifecycleTransition = 'publish' | 'suspend' | 'resume' | 'reserve' | 'cancel-reservation'`
  - `transition(id: string, action: LifecycleTransition, operation: Operation): Promise<void>` → `POST /properties/{id}/{action}` con `{ operation }`.
  - `close(id: string, body: ClosePropertyBody): Promise<void>` → `POST /properties/{id}/close`.
  - `linkMandate(id: string, body: LinkMandateBody): Promise<{ mandateId: string }>` → `POST /properties/{id}/mandates`.
  - `extendMandate(mandateId: string, endDate: string): Promise<void>` → `POST /mandates/{id}/extend`.
  - `terminateMandate(mandateId: string): Promise<void>` → `POST /mandates/{id}/terminate` sin cuerpo.
  - `updatePrivateTerms(mandateId: string, body: PrivateTermsBody): Promise<void>` → `PATCH /mandates/{id}/private-terms`.

- [ ] **Step 1: Tests que fallan** — un `describe('ciclo de vida y encargos')` en `properties-api.test.ts` con MSW que captura método, ruta y cuerpo:
  - `transition(ID, 'cancel-reservation', 'sale')` → `POST .../properties/ID/cancel-reservation`, cuerpo `{ operation: 'sale' }`.
  - `close(ID, { operation:'sale', priceMinor:'35000000000', closedOn:'2026-12-01', collaboratorAgencyId: AGENCY })` → cuerpo idéntico.
  - `linkMandate` devuelve `{ mandateId }` parseado; una respuesta `{}` lanza `ValidationError`.
  - `extendMandate(M, '2027-06-01')` → cuerpo `{ endDate: '2027-06-01' }`.
  - `terminateMandate(M)` → `POST`, sin cuerpo (`await request.text() === ''`).
  - `updatePrivateTerms(M, { netPriceMinor: null })` → `PATCH`, cuerpo `{ netPriceMinor: null }`.
- [ ] **Step 2:** `pnpm vitest run src/features/properties/api/properties-api.test.ts` → FAIL (`api.transition is not a function`).
- [ ] **Step 3:** Implementar; ids con `encodeURIComponent`; `204` con `noContent`.
- [ ] **Step 4:** mismo comando → PASS.
- [ ] **Step 5:** `git commit -m "feat(inmuebles): cliente de ciclo de vida y encargos"`

### Task 2: Reglas puras

**Files:**
- Create: `src/features/properties/lifecycle-rules.ts`, `src/features/properties/lifecycle-rules.test.ts`

**Interfaces:**
- Consumes: `PropertyDetail` (`api/property-detail-schema`), `ENABLED_OPERATIONS` (`operations.ts`).
- Produces:
  - `type LifecycleAction = 'publish' | 'suspend' | 'resume' | 'reserve' | 'cancelReservation' | 'close'`
  - `LIFECYCLE_ORDER: readonly LifecycleAction[]` = `['publish','resume','reserve','cancelReservation','suspend','close']`
  - `availableLifecycleActions(allowed: PropertyDetail['allowedActions']): LifecycleAction[]` — en ese orden, solo las que tienen `true` en alguna operación de `ENABLED_OPERATIONS`.
  - `CONFIRMATION: Record<LifecycleAction, 'strong' | 'simple' | 'none'>` = publish none, resume none, reserve simple, cancelReservation simple, suspend simple, close strong.
  - `TRANSITION_PATH: Record<Exclude<LifecycleAction,'close'>, LifecycleTransition>` (`cancelReservation` → `'cancel-reservation'`).
  - `type Mandate = PropertyDetail['mandates'][number]`; `canExtend(m: Mandate): boolean` = `m.active && m.mine`.
  - `isLaterDate(next: string, current: string): boolean` (comparación de `YYYY-MM-DD`).

- [ ] **Step 1: Tests**: todo `false` → `[]`; todas `sale: true` → el orden exacto de `LIFECYCLE_ORDER`; `publish: { sale:false, lease:true }` → no incluye `publish` (Review Focus 1); `canExtend` con `{active:true,mine:false}` → false, `{active:false,mine:true}` → false, ambos true → true; `isLaterDate('2027-04-01','2027-04-01')` → false, `'2027-04-02'` → true.
- [ ] **Step 2:** `pnpm vitest run src/features/properties/lifecycle-rules.test.ts` → FAIL (módulo no existe).
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5:** `git commit -m "feat(inmuebles): reglas del ciclo de vida y de prórroga"`

### Task 3: Panel de ciclo de vida (transiciones)

**Files:**
- Create: `src/features/properties/hooks/useLifecycleActions.ts`, `src/features/properties/components/lifecycle/LifecyclePanel.tsx`, `src/features/properties/components/lifecycle/LifecyclePanel.test.tsx`
- Modify: `src/features/properties/components/PropertySummaryPanel.tsx` (añadir a `EDITABLE_ACTIONS`: `publish`, `suspend`, `resume`, `reserve`, `cancelReservation`, `close`, `linkMandate`; renombrar la constante a `HANDLED_ACTIONS`), `src/features/properties/screens/PropertyDetailScreen.tsx` (renderizar `<LifecyclePanel property={property} />` dentro de `actions`), `src/lib/i18n/es.ts`

**Interfaces:**
- Consumes: Task 1 `transition`, Task 2 reglas.
- Produces:
  - `useLifecycleActions(id: string): { transition: UseMutationResult<void, unknown, LifecycleTransition>; close: UseMutationResult<void, unknown, ClosePropertyBody> }` (operación `'sale'` dentro del hook para `transition`; ambos invalidan `propertyKeys.all`).
  - `LifecyclePanel({ property }: { property: PropertyDetail })` — un botón por acción disponible; `close` delega en `CloseDialog` (Task 4; en esta tarea el botón «Cerrar» se omite).
  - `es.properties.lifecycle`: `{ title, actions: {...}, titles: {...}, descriptions: {...}, done: {...}, cancel }` para las 6 acciones.

- [ ] **Step 1: Tests** (`mountApp('/inmuebles/ID')`, MSW):
  - Sin acciones permitidas: no hay botones de ciclo de vida ni texto «Disponible próximamente» para ellas.
  - `publish.sale: true`: clic en «Publicar» → `POST .../publish` con `{operation:'sale'}` sin diálogo; después se vuelve a pedir `GET /properties/ID` (contar peticiones).
  - `publish` responde `422 { code: 'whatever' }`: se ve `es.properties.errors.validation` en `role="alert"` junto al panel; el botón vuelve a estar habilitado.
  - `suspend.sale: true`: clic en «Pausar» abre diálogo; «Cancelar» → ninguna petición; «Pausar» en el diálogo → `POST .../suspend`, el diálogo se cierra.
  - `reserve` responde `409 { code:'x' }` → el diálogo sigue abierto con `es.properties.errors.generic` (Review Focus 2).
- [ ] **Step 2:** `pnpm vitest run src/features/properties/components/lifecycle` → FAIL.
- [ ] **Step 3:** Implementar. Acciones `none`: botón que muta y muestra el error en un `Alert` bajo los botones. Acciones `simple`: `ActionDialog` sin `text` ni `destructive`. Mientras `isPending`, todos los botones del panel deshabilitados.
- [ ] **Step 4:** el comando del Step 2 y `pnpm vitest run src/features/properties` → PASS.
- [ ] **Step 5:** `git commit -m "feat(inmuebles): panel de ciclo de vida en la ficha"`

### Task 4: Cerrar el inmueble

**Files:**
- Create: `src/features/properties/components/lifecycle/AgencyCombobox.tsx`, `src/features/properties/components/lifecycle/CloseDialog.tsx`, `src/features/properties/components/lifecycle/CloseDialog.test.tsx`
- Modify: `LifecyclePanel.tsx` (botón «Cerrar» con `CloseDialog`), `src/lib/i18n/es.ts`

**Interfaces:**
- Consumes: `useLifecycleActions(id).close`, `useAgencyDirectory({ enabled })`, `useCan()`, `parseAmountInput`, `closePropertyBodySchema`.
- Produces:
  - `AgencyCombobox({ id, label, value, onChange, agencies, error }: { id: string; label: string; value: string; onChange: (id: string) => void; agencies: AgencySummary[]; error: string | null })` — Popover + Command con búsqueda por `tradeName` (patrón de `MunicipalitySelect`).
  - `CloseDialog({ property, open, onOpenChange })`.

- [ ] **Step 1: Tests:**
  - Con `agency.list`: precio «350.000.000» (locale `es-CO`), fecha `2026-12-01`, colaboradora elegida escribiendo parte del nombre → `POST .../close` con `{ operation:'sale', priceMinor:'35000000000', closedOn:'2026-12-01', collaboratorAgencyId }`.
  - El diálogo es `destructive` y su descripción es `es.properties.lifecycle.descriptions.close`.
  - Faltan campos → mensajes de campo y ninguna petición.
  - Sin `agency.list` (`useCan()('agency.list')` falso): aviso `es.properties.lifecycle.close.noDirectory`, botón de enviar deshabilitado, no se pide `/v1/agencies`.
  - `GET /v1/agencies` responde 500 → aviso `es.properties.lifecycle.close.directoryError`, envío bloqueado (Review Focus 3).
- [ ] **Step 2:** `pnpm vitest run src/features/properties/components/lifecycle/CloseDialog.test.tsx` → FAIL.
- [ ] **Step 3:** Implementar. Validación local con `closePropertyBodySchema.safeParse`; solo agencias `active` (`directory.activeAgencies`). `closedOn` con `FormText type="date"`.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5:** `git commit -m "feat(inmuebles): cierre con precio, fecha y colaboradora"`

### Task 5: Pestaña «Encargos» (lectura)

**Files:**
- Create: `src/features/properties/components/mandates/MandatesTab.tsx`, `src/features/properties/components/mandates/MandateCard.tsx`, `src/features/properties/components/mandates/PrivateTermsView.tsx`, `src/features/properties/components/mandates/MandatesTab.test.tsx`
- Modify: `src/features/properties/model.ts` (`DETAIL_TABS = ['details','mandates','history','documents']`), `PropertyDetailScreen.tsx` (nuevo `TabsContent value="mandates"`), `PropertyDetailsTab.tsx` (quitar la sección de encargos y mover `PrivateTerms` a `PrivateTermsView`), `es.ts` (`tabs.mandates: 'Encargos'`), y los tests existentes de la pestaña Detalles que buscaban la tabla de encargos (moverlos a `MandatesTab.test.tsx`).

**Interfaces:**
- Produces: `MandatesTab({ property })`, `MandateCard({ property, mandate })` (agencia, operación, tipo, vigencia, estado, instrucciones, notas, `PrivateTermsView` si `privateTerms` llega; espacio para acciones de Tasks 6–8).

- [ ] **Step 1: Tests:** `?tab=mandates` muestra una tarjeta por encargo con agencia, tipo y vigencia formateada con el locale; sin encargos → `EmptyState` `t.mandates.empty`; `privateTerms` ausente → no aparece el título «Condiciones privadas»; presente → se ven precio neto y contacto. `parseDetailSearch({tab:'mandates'})` conserva la pestaña.
- [ ] **Step 2:** `pnpm vitest run src/features/properties/components/mandates src/features/properties/model.test.ts` → FAIL.
- [ ] **Step 3:** Implementar; tarjetas apiladas (`grid gap-3 md:grid-cols-2`).
- [ ] **Step 4:** → PASS, y `pnpm vitest run src/features/properties` sin regresiones.
- [ ] **Step 5:** `git commit -m "feat(inmuebles): pestaña de encargos en la ficha"`

### Task 6: Vincular encargo

**Files:**
- Create: `src/features/properties/hooks/useMandateMutations.ts`, `src/features/properties/components/mandates/LinkMandateDialog.tsx`, `src/features/properties/components/mandates/LinkMandateDialog.test.tsx`
- Modify: `MandatesTab.tsx` (botón «Vincular encargo» en la cabecera si `property.allowedActions.linkMandate`), `es.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces: `useMandateMutations(propertyId: string): { link: UseMutationResult<{mandateId:string}, unknown, LinkMandateBody>; extend: UseMutationResult<void, unknown, { mandateId: string; endDate: string }>; terminate: UseMutationResult<void, unknown, string>; updatePrivateTerms: UseMutationResult<void, unknown, { mandateId: string; body: PrivateTermsBody }> }` — todos invalidan `propertyKeys.all`.

- [ ] **Step 1: Tests:** sin `linkMandate` no hay botón; con él: tipo «No exclusivo», fechas, instrucciones → `POST .../mandates` con `{ operation:'sale', type:'non_exclusive', startDate, endDate, visitInstructions:'…', memberNotes:null }` y sin `privateTerms`; fin ≤ inicio → error local; `409 { code:'mandate_already_active' }` → `es.properties.errors.mandateActive` en el diálogo.
- [ ] **Step 2:** `pnpm vitest run src/features/properties/components/mandates/LinkMandateDialog.test.tsx` → FAIL.
- [ ] **Step 3:** Implementar con `FormSelect`/`FormText` del asistente; texto vacío → `null`; validar con `linkMandateBodySchema`.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5:** `git commit -m "feat(inmuebles): vincular encargo desde la ficha"`

### Task 7: Prorrogar y terminar

**Files:**
- Create: `src/features/properties/components/mandates/ExtendMandateDialog.tsx`, `src/features/properties/components/mandates/MandateActions.test.tsx`
- Modify: `MandateCard.tsx` (botones), `es.ts`

**Interfaces:**
- Consumes: `canExtend`, `isLaterDate` (Task 2), `useMandateMutations` (Task 6), `ActionDialog`.

- [ ] **Step 1: Tests:**
  - `mine:false, active:true` → sin «Prorrogar»; `mine:true, active:true` → lo hay.
  - Prórroga a `2027-04-01` (igual al fin) → error local, sin petición (Review Focus 5); a `2027-06-01` → `POST .../mandates/M/extend` `{endDate:'2027-06-01'}`.
  - `allowedActions.terminate:false` → sin «Terminar»; `true` con `mine:false` (admin del MLS) → «Terminar» visible y «Prorrogar» no.
  - «Terminar» abre `ActionDialog` destructivo con `es.properties.mandates.descriptions.terminate`; Cancelar → sin petición; confirmar → `POST .../terminate`.
  - `403` en prórroga → `es.properties.errors.forbidden` en el diálogo.
- [ ] **Step 2:** `pnpm vitest run src/features/properties/components/mandates/MandateActions.test.tsx` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5:** `git commit -m "feat(inmuebles): prorrogar y terminar encargos"`

### Task 8: Condiciones privadas

**Files:**
- Create: `src/features/properties/components/mandates/PrivateTermsDialog.tsx`, `src/features/properties/components/mandates/PrivateTermsDialog.test.tsx`, `src/features/properties/private-terms-form.ts` (+ `.test.ts`)
- Modify: `MandateCard.tsx`, `es.ts`

**Interfaces:**
- Produces:
  - `type PrivateTermsDraft = { netPrice: string; minPrice: string; commissionKind: 'percent' | 'amount'; commissionValue: string; ownerName: string; ownerPhone: string; ownerEmail: string }`
  - `draftFromTerms(terms: Mandate['privateTerms'] | undefined, locale: string): PrivateTermsDraft`
  - `bodyFromDraft(draft: PrivateTermsDraft, locale: string): { ok: true; body: PrivateTermsBody } | { ok: false; errors: Partial<Record<keyof PrivateTermsDraft, string>> }` — vacío → `null`; contacto `null` si nombre, teléfono y correo vacíos; nombre obligatorio si hay teléfono o correo; comisión `percent` con `parsePercentInput`, `amount` con `normalizeDecimal`; resultado validado con `privateTermsBodySchema`.

- [ ] **Step 1: Tests** (unitarios de `private-terms-form` y de diálogo):
  - `bodyFromDraft` con todo vacío → `{ netPriceMinor:null, minPriceMinor:null, commission:null, ownerContact:null }`.
  - neto «1.500.000,50» en `es-CO` → `netPriceMinor:'150000050'`.
  - teléfono sin nombre → error en `ownerName`.
  - `draftFromTerms` de unas condiciones con `netPrice` → texto con el locale.
  - Diálogo: botón «Editar condiciones» solo con `updatePrivateTerms:true`; con `privateTerms` ausente y flag `true` → «Agregar condiciones privadas» con campos vacíos; con `privateTerms` y flag `false` → solo lectura, sin botón (Review Focus 4). Guardar → `PATCH .../private-terms` con el cuerpo esperado.
- [ ] **Step 2:** `pnpm vitest run src/features/properties/private-terms-form.test.ts src/features/properties/components/mandates/PrivateTermsDialog.test.tsx` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5:** `git commit -m "feat(inmuebles): condiciones privadas del encargo"`

### Task 9: Roles, accesibilidad, pendientes y verificación

**Files:**
- Modify: `src/features/properties/a11y.test.tsx`, `src/features/properties/screens/PropertyDetailScreen.test.tsx`, `docs/plan-front-mvp.md`

- [ ] **Step 1: Tests de rol** en `PropertyDetailScreen.test.tsx`, con fixtures de `src/test/fixtures.ts`:
  - `readOnlyMeFixture()` + todo `false`: ningún botón de ciclo de vida ni de encargos.
  - agencia dueña (todo `sale:true`, `linkMandate:true`, encargo `mine:true`, ambos flags del encargo `true`): ve todos.
  - agencia con encargo ajeno (`mine:false`, flags `false`): ve la tarjeta, sin acciones.
  - admin del MLS (`terminate:true`, `mine:false`): ve «Terminar», no «Prorrogar».
- [ ] **Step 2: a11y** (`axe` sin violaciones): panel de ciclo de vida, pestaña Encargos, y cada diálogo abierto (simple, cerrar, vincular, prorrogar, terminar, condiciones). Al cerrar un diálogo, el foco vuelve al botón que lo abrió.
- [ ] **Step 3:** `pnpm vitest run src/features/properties` → PASS.
- [ ] **Step 4:** Añadir «Pendientes detectados en la fase 6» a `docs/plan-front-mvp.md` con los 4 hallazgos del spec y marcar la fase 6 en la lista de fases.
- [ ] **Step 5:** `pnpm lint && pnpm format:check && pnpm typecheck && pnpm test && pnpm build` → todo OK.
- [ ] **Step 6:** `git commit -m "test(inmuebles): roles y accesibilidad de ciclo de vida y encargos"`
