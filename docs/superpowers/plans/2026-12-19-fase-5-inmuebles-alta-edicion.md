# Fase 5: alta y edición de inmuebles — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que una inmobiliaria registre un inmueble con su primer encargo en un asistente de 3 pasos y luego lo complete y mantenga (datos, precio, comisión, fotos, documentos) en una pantalla de edición por secciones gobernada por `allowedActions`.

**Architecture:** Se amplía `src/features/properties`. Escritura en `api/properties-api.ts` (inmueble) y `api/uploads-api.ts` (medios y documentos), un modelo puro por responsabilidad (`definitions-zod.ts`, `property-form.ts`, `money-input.ts`, `upload-machine.ts`) y pantallas `NewPropertyScreen` y `EditPropertyScreen`. El alta hace un único `POST` y navega a la edición con `duplicados` en la URL. El polling del procesamiento usa el detalle tipado.

**Tech Stack:** React 19, TanStack Router y Query, Zod 4 (generado por openapi-ts), shadcn/ui, `@dnd-kit/core` + `@dnd-kit/sortable` + `@dnd-kit/utilities`, Vitest + Testing Library + MSW.

**Spec:** `docs/superpowers/specs/2026-12-19-fase-5-inmuebles-alta-edicion-design.md`

## Global Constraints

- Las reglas de `CLAUDE.md`: tipos y Zod solo desde `@/lib/api/schemas` (re-exporta `generated/zod.gen.ts`); permisos con `assertCan` en `beforeLoad`, `visibleNavigation()` y `allowedActions` (nunca roles; `can()` solo donde no hay `allowedActions`); textos en `src/lib/i18n/es.ts`; números, fechas y dinero con `me.config.locale` y `me.config.currency`; estados de carga, vacío, error y `ForbiddenState`; mocks y fixtures solo en `src/test/`.
- Dinero: `amountMinor` string `^\d{1,18}$`, 2 decimales fijos (`MINOR_UNIT_DECIMALS` de `format-money.ts`). Nunca `number` para importes.
- Operaciones: `ENABLED_OPERATIONS = ['sale'] as const` (deuda: el contrato no las expone).
- Subida: `PUT` a `uploadUrl` con `credentials: 'omit'` y **solo** el header `content-type` del ticket. Fotos `image/jpeg|png|webp` ≤ 15 MB; documentos `application/pdf|image/jpeg|image/png` ≤ 20 MB.
- Polling: `refetchInterval` 2500 ms solo mientras haya `media.pending[]` en `pending` o `processing`; tope 120 s por archivo → estado `failed` con mensaje.
- Hasta 3 subidas en paralelo.
- Respuestas 204: `schema: z.void()` (patrón de `agencies-api.ts`).
- No se toca nada fuera de `features/properties`, `config/navigation.ts`, `routes/_protegido/inmuebles/`, `lib/api/schemas.ts`, `lib/i18n/es.ts`, `src/test/` y `docs/plan-front-mvp.md`. `pnpm-lock.yaml` solo con los cambios de `@dnd-kit`; el lock ya modificado antes de la fase se restaura con `git checkout pnpm-lock.yaml` antes de instalar.
- Comandos: `pnpm` no está en el PATH: usar `corepack pnpm …`.
- Commits terminan con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **URL prefirmada vencida (600 s) o `PUT` a S3 que falla con 403**: la subida queda en `failed` con "La subida venció, reintente" y el reintento pide un ticket nuevo (Task 7).
2. **Cambio de tipo con atributos ya cargados**: los atributos que el nuevo tipo no define se descartan y se avisa, nunca se envían (422 `invalid_attributes`) (Task 4 y Task 9).
3. **Importes con separadores del locale** (`350.000.000,50` en `es-CO`): se convierten a `amountMinor` sin pérdida de precisión ni redondeo de `number` (Task 3).
4. **Una foto `rejected` por el worker**: sale del polling, se muestra como rechazada con opción de borrar y no deja el polling encendido (Task 7).
5. **Recargar `/inmuebles/:id/editar?duplicados=…` o compartir la URL**: el aviso se vuelve a mostrar hasta que se descarta, y descartarlo quita el param (Task 10).

---

### Task 0: Rama, dependencias y exportaciones del contrato

**Files:**
- Modify: `package.json`, `pnpm-lock.yaml`, `src/lib/api/schemas.ts`

**Interfaces:**
- Produces (en `@/lib/api/schemas`): `registerPropertyBodySchema`, `RegisterPropertyBody`, `registerPropertyResponseSchema`, `RegisterPropertyResponse`, `updatePropertyBodySchema`, `UpdatePropertyBody`, `listPriceBodySchema`, `offeredCommissionBodySchema`, `OfferedCommissionBody`, `mediaUploadBodySchema`, `MediaUploadBody`, `documentUploadBodySchema`, `DocumentUploadBody`, `uploadTicketSchema`, `UploadTicket`, `mediaOrderBodySchema`, `mediaLinksBodySchema`, `MediaLinksBody`.

- [ ] **Step 1:** `git switch -c feat/front-fase-5-inmuebles-edicion` desde `feat/front-fase-4-inmuebles`; `git checkout pnpm-lock.yaml`.
- [ ] **Step 2:** `corepack pnpm add @dnd-kit/core @dnd-kit/sortable @dnd-kit/utilities` (versiones exactas, como el resto de `package.json`).
- [ ] **Step 3:** Añadir a `schemas.ts` los alias de arriba sobre `zRegisterPropertyBody`, `zRegisterPropertyResponse`, `zUpdatePropertyBody`, `zListPriceBody`, `zOfferedCommissionBody`, `zMediaUploadBody`, `zDocumentUploadBody`, `zUploadTicketResponse`, `zMediaOrderBody`, `zMediaLinksBody`.
- [ ] **Step 4:** `corepack pnpm typecheck && corepack pnpm audit --prod` → sin errores ni vulnerabilidades altas.
- [ ] **Step 5:** Commit `chore(inmuebles): dnd-kit y esquemas de escritura`.

### Task 1: API de escritura del inmueble

**Files:**
- Modify: `src/features/properties/api/properties-api.ts`, `src/features/properties/api/properties-api.test.ts`

**Interfaces:**
- Produces, añadidos a `PropertiesApi`:
  - `register(body: RegisterPropertyBody): Promise<RegisterPropertyResponse>` → `POST /properties`
  - `update(id: string, body: UpdatePropertyBody): Promise<void>` → `PATCH /properties/{id}`
  - `setListPrice(id: string, operation: Operation, amountMinor: string): Promise<void>` → `PUT /properties/{id}/list-prices/{operation}`
  - `setOfferedCommission(id: string, operation: Operation, body: OfferedCommissionBody): Promise<void>` → `PUT /properties/{id}/offered-commissions/{operation}`
  - `type Operation = 'sale' | 'lease'` exportado desde `properties-api.ts`.
- Actualizar el comentario "solo lectura" del cliente.

- [ ] **Step 1: Tests que fallan** en `properties-api.test.ts` (mismo estilo que los existentes, `fetchImpl` simulado):
  - `register envía el cuerpo y devuelve propertyId, mandateId y possibleDuplicates` — método `POST`, ruta `/v1/properties`, respuesta parseada.
  - `update usa PATCH y acepta 204`.
  - `setListPrice envía { amountMinor } a list-prices/sale`.
  - `setOfferedCommission envía { kind: 'percentage', percentage: '3.5' } a offered-commissions/sale`.
- [ ] **Step 2:** `corepack pnpm vitest run src/features/properties/api/properties-api.test.ts` → FAIL.
- [ ] **Step 3:** Implementar con `http.request` y `schema: z.void()` en los 204.
- [ ] **Step 4:** Mismo comando → PASS.
- [ ] **Step 5:** Commit `feat(inmuebles): cliente de escritura del inmueble`.

### Task 2: API de medios, documentos y subida a URL prefirmada

**Files:**
- Create: `src/features/properties/api/uploads-api.ts`, `src/features/properties/api/uploads-api.test.ts`, `src/features/properties/hooks/useUploadsApi.ts`

**Interfaces:**
- Produces:
  - `createUploadsApi(http: HttpClient, fetchImpl?: typeof fetch): UploadsApi` con:
    - `requestMediaUpload(propertyId, body: MediaUploadBody): Promise<UploadTicket>`
    - `completeMedia(mediaId): Promise<void>` (el cuerpo `{ status }` no está en el contrato: se ignora con `z.unknown()`)
    - `reorderMedia(propertyId, kind: 'photo' | 'floor_plan', mediaIds: string[]): Promise<void>`
    - `deleteMedia(mediaId): Promise<void>`
    - `setMediaLinks(propertyId, body: MediaLinksBody): Promise<void>`
    - `requestDocumentUpload(propertyId, body: DocumentUploadBody): Promise<UploadTicket>`
    - `completeDocument(documentId): Promise<void>`
    - `deleteDocument(documentId): Promise<void>`
    - `uploadToPresignedUrl(ticket: UploadTicket, file: Blob, signal?: AbortSignal): Promise<void>`: `fetch(ticket.uploadUrl, { method: 'PUT', body: file, credentials: 'omit', headers: { 'content-type': ticket.headers['content-type'] } })`. Si no es 2xx lanza `UploadError` con `kind: 'expired'` (403) o `kind: 'failed'` (otros); un fallo de red lanza `NetworkError`.
  - `class UploadError extends Error { kind: 'expired' | 'failed' }`.
  - `useUploadsApi(): UploadsApi`.

- [ ] **Step 1: Tests que fallan:**
  - `uploadToPresignedUrl envía PUT sin credenciales y con solo content-type`: `init.credentials === 'omit'` y las claves de `headers` son exactamente `['content-type']`.
  - `uploadToPresignedUrl con 403 lanza UploadError expired`.
  - `requestMediaUpload valida el ticket con el esquema generado`.
  - `reorderMedia envía { kind, mediaIds }` con PUT a `/v1/properties/{id}/media/order`.
  - `deleteDocument usa DELETE /v1/documents/{id}`.
- [ ] **Step 2:** `corepack pnpm vitest run src/features/properties/api/uploads-api.test.ts` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Mismo comando → PASS.
- [ ] **Step 5:** Commit `feat(inmuebles): cliente de subidas y medios`.

### Task 3: Montos escritos por el usuario ↔ `amountMinor`

**Files:**
- Create: `src/features/properties/money-input.ts`, `src/features/properties/money-input.test.ts`

**Interfaces:**
- Produces:
  - `parseAmountInput(text: string, locale: string): string | null`: devuelve `amountMinor`, o `null` si el texto no es un importe válido (vacío, negativo, más de 2 decimales, más de 18 dígitos). Los separadores de miles y decimales se leen de `Intl.NumberFormat(locale).formatToParts(1234.5)`. Solo se usa aritmética de strings o `BigInt`, nunca `parseFloat`.
  - `amountMinorToInput(amountMinor: string, locale: string): string`: inversa, sin símbolo de moneda.
  - `parsePercentInput(text: string, locale: string): string | null`: devuelve `'3.5'` (cumple `^\d{1,3}(\.\d{1,2})?$` y es ≤ 100) o `null`.

- [ ] **Step 1: Tests que fallan:**
  - `expect(parseAmountInput('350.000.000,50', 'es-CO')).toBe('35000000050')`
  - `expect(parseAmountInput('350000000', 'es-CO')).toBe('35000000000')`
  - `expect(parseAmountInput('1,234.5', 'en-US')).toBe('123450')`
  - `expect(parseAmountInput('12,345', 'es-CO')).toBe(null)` (3 decimales)
  - `expect(parseAmountInput('-5', 'es-CO')).toBe(null)`; `expect(parseAmountInput('', 'es-CO')).toBe(null)`
  - `expect(parseAmountInput('9'.repeat(17), 'es-CO')).toBe(null)` (19 dígitos en menores)
  - `expect(amountMinorToInput('35000000050', 'es-CO')).toBe('350.000.000,50')`
  - `expect(parsePercentInput('3,5', 'es-CO')).toBe('3.5')`; `expect(parsePercentInput('101', 'es-CO')).toBe(null)`
- [ ] **Step 2:** `corepack pnpm vitest run src/features/properties/money-input.test.ts` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Mismo comando → PASS.
- [ ] **Step 5:** Commit `feat(inmuebles): conversión de importes escritos`.

### Task 4: Zod de los atributos a partir de `definitions`

**Files:**
- Create: `src/features/properties/definitions-zod.ts`, `src/features/properties/definitions-zod.test.ts`

**Interfaces:**
- Consumes: `PropertyDefinitions` de `@/lib/api/schemas`.
- Produces:
  - `type AttributeValue = string | number | boolean`
  - `definitionFields(defs: PropertyDefinitions): DefinitionField[]`: todos los campos de todos los grupos, en orden.
  - `definitionFeatureCodes(defs: PropertyDefinitions): Set<string>`
  - `attributesSchema(defs: PropertyDefinitions): z.ZodType<Record<string, AttributeValue>>`: objeto estricto con una clave por campo. Reglas por tipo:
    - `text`: string, recortado, `maxLength`.
    - `integer`: `z.number().int()`, `min`/`max`.
    - `number`: `z.number()`, `min`/`max`.
    - `boolean`: `z.boolean()`.
    - `enum`: `z.enum(options.code)`.
    - `date`: string `YYYY-MM-DD`.
    - Opcional si `required: false`.
  - `pruneAttributes(values: Record<string, AttributeValue>, defs: PropertyDefinitions): { kept: Record<string, AttributeValue>; dropped: string[] }`
  - `pruneFeatures(codes: string[], defs: PropertyDefinitions): { kept: string[]; dropped: string[] }`

- [ ] **Step 1: Tests que fallan** (definiciones de ejemplo construidas en el test con `bedrooms` integer requerido 0–50, `area_note` text maxLength 10, `view` enum `city|park`, `parking` boolean, `built` date):
  - `exige los campos requeridos`: `{}` falla con issue en `['bedrooms']`.
  - `rechaza enteros con decimales y fuera de rango`: `3.5` y `51` fallan.
  - `rechaza opciones que no existen`: `view: 'sea'` falla.
  - `rechaza claves que el tipo no define`: `{ bedrooms: 2, pool: true }` falla.
  - `acepta un objeto válido completo`.
  - `pruneAttributes descarta claves ajenas al tipo`: `dropped` es `['pool']`.
  - `pruneFeatures descarta códigos ajenos`.
- [ ] **Step 2:** `corepack pnpm vitest run src/features/properties/definitions-zod.test.ts` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Mismo comando → PASS.
- [ ] **Step 5:** Commit `feat(inmuebles): validación dinámica de atributos`.

### Task 5: Modelo del formulario (valores, pasos, cuerpos, diff y errores)

**Files:**
- Create: `src/features/properties/property-form.ts`, `src/features/properties/property-form.test.ts`, `src/features/properties/operations.ts`

**Interfaces:**
- Consumes: Task 3 (`parseAmountInput`, `parsePercentInput`), Task 4 (`attributesSchema`, `pruneAttributes`, `pruneFeatures`), `registerPropertyBodySchema`, `updatePropertyBodySchema`.
- Produces:
  - `operations.ts`: `export const ENABLED_OPERATIONS = ['sale'] as const`, con un comentario que apunta a "Pendientes detectados".
  - `type WizardStep = 'ubicacion' | 'caracteristicas' | 'encargo'`; `WIZARD_STEPS: readonly WizardStep[]`.
  - `type PropertyFormValues`, todo en texto salvo `attributes`, `features` y booleanos:
    - Inmueble: `propertyType`, `uniqueIdentifier`, `territorialUnitCode`, `address`, `addressVisibility`, `latitude`, `longitude`, `builtArea`, `landArea`, `description`, `attributes: Record<string, AttributeValue>`, `features: string[]`.
    - Encargo: `operation`, `mandateType`, `startDate`, `endDate`, `listPrice`, `visitInstructions`, `memberNotes`.
    - Términos privados: `privateTermsOpen: boolean`, `netPrice`, `minPrice`, `commissionKind: 'percent' | 'amount'`, `commissionValue`, `ownerName`, `ownerPhone`, `ownerEmail`. Los campos de `ownerContact` salen del Zod generado.
  - `type PropertyFormField = keyof PropertyFormValues | \`attributes.${string}\``
  - `emptyPropertyForm(): PropertyFormValues`
  - `propertyFormReducer(state: PropertyFormValues, action: FormAction): PropertyFormValues`. Acciones: `set` (campo y valor), `setAttribute`, `toggleFeature`, `changeType` (con las `definitions` nuevas; aplica `pruneAttributes`/`pruneFeatures` y deja los descartados en `lastDropped: string[]` del estado) y `reset`.
  - `toRegisterBody(v: PropertyFormValues, locale: string): RegisterPropertyBody | null` (null si un importe no se puede convertir).
  - `fromDetail(detail: PropertyDetail, locale: string): PropertyFormValues`: solo campos del inmueble, para la edición.
  - `toUpdateBody(initial: PropertyFormValues, current: PropertyFormValues): UpdatePropertyBody`: solo claves cambiadas; si cambió algo de `attributes` o `features`, se envía el objeto o la lista **completa**; las coordenadas van juntas como `location` o `null` si ambas están vacías.
  - `stepFields: Record<WizardStep, (PropertyFormField | 'attributes.*')[]>`
  - `validateStep(step: WizardStep, v: PropertyFormValues, defs: PropertyDefinitions | undefined, locale: string): Set<PropertyFormField>`: corre el Zod generado sobre el cuerpo parcial y `attributesSchema`, y traduce los `path` a campos (mapa tipo `FIELD_BY_PATH` de `onboarding/model.ts`).
  - `fieldsFromApiError(error: ApiError): Set<PropertyFormField>`: lee `error.errors[].path` y `error.details.issues[].path`.
  - `firstStepWithError(fields: Set<PropertyFormField>): WizardStep | null`

- [ ] **Step 1: Tests que fallan:**
  - `toRegisterBody arma el cuerpo del ejemplo de la guía`: valores equivalentes al ejemplo de `contexto-para-frontend.md` → el cuerpo pasa `registerPropertyBodySchema.parse` y `listPriceMinor === '35000000000'`.
  - `toRegisterBody omite privateTerms si está cerrado` y `omite location si no hay coordenadas`.
  - `validateStep('ubicacion') marca uniqueIdentifier, territorialUnitCode y address vacíos`.
  - `validateStep('caracteristicas') marca attributes.bedrooms requerido`.
  - `validateStep('encargo') marca endDate anterior a startDate y listPrice inválido`.
  - `changeType descarta atributos ajenos y los deja en lastDropped`.
  - `toUpdateBody devuelve {} sin cambios`.
  - `toUpdateBody envía attributes completos al cambiar una clave`.
  - `toUpdateBody envía location null al vaciar coordenadas`.
  - `fieldsFromApiError lee details.issues de invalid_attributes` y `firstStepWithError devuelve 'caracteristicas'`.
- [ ] **Step 2:** `corepack pnpm vitest run src/features/properties/property-form.test.ts` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Mismo comando → PASS.
- [ ] **Step 5:** Commit `feat(inmuebles): modelo del formulario de alta y edición`.

### Task 6: Textos y mensajes de error

**Files:**
- Modify: `src/lib/i18n/es.ts` (bloque `properties.form`, `properties.edit`, `properties.uploads`, `properties.errors` y `nav.newProperty`), `src/features/properties/messages.ts`, `src/features/properties/messages.test.ts`

**Interfaces:**
- Produces: `propertyErrorText` reconoce los códigos de §9 y §10 de `contexto-para-frontend.md`:
  - 409: `property_already_registered`, `exclusive_mandate_conflict`, `mandate_conflict_with_exclusive`, `mandate_already_active`, `upload_missing`.
  - 422: `invalid_identifier`, `operation_not_enabled`, `unknown_territorial_unit`, `invalid_attributes`, `invalid_features`, `mandate_too_short`, `mandate_not_started`, `mandate_already_expired`, `unsupported_file_type`, `file_too_large`, `upload_mismatch`.
  - 403: `not_property_editor`.
  - 404: `media_not_found`.
- Produces: `uploadErrorText(error: unknown): string` para `UploadError` (`expired`, `failed`), el tope de tiempo y `rejected`.
- Los anuncios de dnd-kit (`onDragStart`, `onDragOver`, `onDragEnd`, `onDragCancel` y las instrucciones de teclado) también van en `es.properties.uploads.dnd`.

- [ ] **Step 1: Tests que fallan:** uno por código nuevo (`propertyErrorText(new ApiError({status:409, code:'property_already_registered', title:'x'})) === es.properties.errors.alreadyRegistered`, etc.) y `uploadErrorText(new UploadError('expired')) === es.properties.uploads.expired`.
- [ ] **Step 2:** `corepack pnpm vitest run src/features/properties/messages.test.ts` → FAIL.
- [ ] **Step 3:** Implementar textos y mapeo.
- [ ] **Step 4:** Mismo comando → PASS.
- [ ] **Step 5:** Commit `feat(inmuebles): textos y errores de alta y edición`.

### Task 7: Cola de subidas y polling del procesamiento

**Files:**
- Create: `src/features/properties/upload-machine.ts`, `src/features/properties/upload-machine.test.ts`, `src/features/properties/hooks/useUploadQueue.ts`, `src/features/properties/hooks/useMediaProcessing.ts`, `src/features/properties/hooks/useUploadQueue.test.tsx`
- Modify: `src/test/fixtures.ts` (`uploadTicketFixture(overrides)`, `pendingMediaFixture(overrides)`), `src/features/properties/hooks/useProperty.ts` (acepta `refetchInterval` opcional)

**Interfaces:**
- Produces:
  - `type UploadStatus = 'queued' | 'uploading' | 'completing' | 'processing' | 'ready' | 'rejected' | 'failed'`
  - `type UploadItem = { key: string; fileName: string; status: UploadStatus; serverId?: string; error?: string; startedAt?: number }`
  - `uploadReducer(items: UploadItem[], event: UploadEvent): UploadItem[]`. Eventos:
    - `add`, `start`, `ticket` (con `serverId`), `uploaded`, `completed`, `failed` (con mensaje), `retry`, `dismiss`.
    - `serverState`: recibe `pending[]`, `photos`, `floorPlans` y `documents` del detalle y `now`. Pasa a `ready` si el id ya está en `photos`, `floorPlans` o `documents`; a `rejected` si `pending.status === 'rejected'`; a `failed` si lleva más de 120 s en `processing`.
  - `validateFile(file: File, target: 'media' | 'document'): string | null` (tipo y tamaño de las Global Constraints; devuelve el mensaje de `es`).
  - `useUploadQueue(propertyId: string, target: { kind: 'media'; mediaKind: 'photo' | 'floor_plan' } | { kind: 'document'; meta: { kind: DocumentKind; visibility: 'agency' | 'property_agencies'; mandateId?: string } }): { items: UploadItem[]; add(files: File[]): void; retry(key: string): void; dismiss(key: string): void }`
    - Máximo 3 en paralelo.
    - `retry` pide un ticket nuevo.
    - Al completar invalida `propertyKeys.detail(id)`.
    - Los documentos pasan a `ready` tras `completeDocument` (no hay worker).
  - `useMediaProcessing(propertyId: string, items: UploadItem[]): void`: activa `refetchInterval: 2500` en el detalle mientras algún item esté en `processing`, y despacha `serverState` con cada respuesta.

- [ ] **Step 1: Tests que fallan:**
  - `upload-machine.test.ts`:
    - `processing pasa a ready cuando el id aparece en photos`.
    - `processing pasa a rejected con pending.status rejected`.
    - `processing pasa a failed a los 120 s` (`now = startedAt + 120_001`).
    - `retry vuelve a queued y borra serverId`.
    - `validateFile rechaza image/gif y 15 MB + 1 byte`.
  - `useUploadQueue.test.tsx` (MSW en `server`, con el `PUT` a `https://s3.test/…`):
    - `sube, completa y queda processing hasta que el detalle trae la foto`.
    - `un PUT 403 queda failed con el texto de URL vencida y retry pide otro ticket` (cuenta 2 `POST …/media/uploads`).
    - `no lanza más de 3 PUT a la vez con 5 archivos`.
    - `deja de consultar el detalle cuando no quedan items en processing` (número de GET estable tras `ready`).
- [ ] **Step 2:** `corepack pnpm vitest run src/features/properties/upload-machine.test.ts src/features/properties/hooks/useUploadQueue.test.tsx` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Mismo comando → PASS.
- [ ] **Step 5:** Commit `feat(inmuebles): cola de subidas con polling del procesamiento`.

### Task 8: Campos dinámicos

**Files:**
- Create: `src/features/properties/components/form/DefinitionFields.tsx`, `src/features/properties/components/form/DefinitionFields.test.tsx`

**Interfaces:**
- Consumes: Task 4 y Task 5.
- Produces: `DefinitionFields({ definitions, values, features, invalid, onAttribute, onToggleFeature }: { definitions: PropertyDefinitions; values: Record<string, AttributeValue>; features: string[]; invalid: Set<PropertyFormField>; onAttribute(code: string, value: AttributeValue | undefined): void; onToggleFeature(code: string): void })`.
  - Un `fieldset` con `legend` por grupo y `help` como descripción.
  - Controles shadcn: `text` → `Input`; `integer`/`number` → `Input inputMode="decimal"`; `boolean` → `Checkbox`; `enum` → `Select`; `date` → `Input type="date"`.
  - Las características van como `Checkbox`.
  - Los errores usan `aria-invalid` y `aria-describedby` con el texto de `es`.

- [ ] **Step 1: Tests que fallan:**
  - `renderiza un control por tipo de campo con su etiqueta`.
  - `marca aria-invalid en los campos inválidos y muestra el mensaje`.
  - `enum ofrece solo las opciones de definitions`.
  - `al vaciar un número llama onAttribute con undefined`.
- [ ] **Step 2:** `corepack pnpm vitest run src/features/properties/components/form/DefinitionFields.test.tsx` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Mismo comando → PASS.
- [ ] **Step 5:** Commit `feat(inmuebles): campos según la definición del tipo`.

### Task 9: Asistente de alta

**Files:**
- Create: `src/routes/_protegido/inmuebles/nuevo.tsx`, `src/features/properties/screens/NewPropertyScreen.tsx`, `src/features/properties/screens/NewPropertyScreen.test.tsx`, `src/features/properties/components/form/LocationStep.tsx`, `src/features/properties/components/form/MandateStep.tsx`, `src/features/properties/components/form/WizardSteps.tsx`, `src/features/properties/hooks/useRegisterProperty.ts`
- Modify: `src/config/navigation.ts`, `src/config/navigation.test.ts`, `src/test/fixtures.ts` (`propertyDefinitionsFixture`, `propertyTypesFixture`)

**Interfaces:**
- Consumes: Tasks 1, 4, 5, 6 y 8; `MunicipalitySelect` de `@/lib/territory`; `usePropertyTypes`; `usePropertyDefinitions`.
- Produces:
  - Ruta `/_protegido/inmuebles/nuevo` con `beforeLoad: assertCan(context.me, 'property.create', 'agency')` y `validateSearch` → `{ paso: WizardStep }` (por defecto `ubicacion`; un valor desconocido cae en `ubicacion`). Desde la URL no se puede saltar a un paso posterior si los anteriores no validan.
  - `useRegisterProperty(): UseMutationResult<RegisterPropertyResponse, unknown, RegisterPropertyBody>`; al tener éxito invalida `propertyKeys.all`.
  - Ítem de menú "Nuevo inmueble" (`to: '/inmuebles/nuevo'`, `permission: 'property.create'`, `minScope: 'agency'`, `requiresAgency: true`).
  - Al registrar navega a `/inmuebles/$propertyId/editar` con `search: { seccion: 'fotos', duplicados: possibleDuplicates }` (sin `duplicados` si llega vacío).
  - Con 409 `property_already_registered` muestra el error con un enlace a `/inmuebles/${details.propertyId}`.
  - Con 422 marca los campos (`fieldsFromApiError`) y navega al primer paso con error.
  - Salir con cambios: `useBlocker` de TanStack Router con un `ActionDialog` de confirmación.

- [ ] **Step 1: Tests que fallan** (`mountApp('/inmuebles/nuevo')`, MSW):
  - `sin property.create muestra ForbiddenState` (`readOnlyMeFixture`).
  - `no avanza del paso 1 con campos vacíos y enfoca el primero inválido`.
  - `muestra la etiqueta de matrícula de me.config.uniqueIdentifierLabel`.
  - `carga los campos del tipo elegido en el paso 2`.
  - `cambiar el tipo avisa de los atributos descartados`.
  - `solo ofrece la operación venta`.
  - `registra y navega a la edición con los duplicados` (se captura el cuerpo del POST y se espera `history.location` = `/inmuebles/<id>/editar?seccion=fotos&duplicados=…`).
  - `409 property_already_registered enlaza a la ficha existente`.
  - `422 invalid_attributes vuelve al paso 2 con el campo marcado`.
  - `pide confirmación al salir con cambios`.
  - En `navigation.test.ts`: `Nuevo inmueble solo con property.create y membresía`.
- [ ] **Step 2:** `corepack pnpm vitest run src/features/properties/screens/NewPropertyScreen.test.tsx src/config/navigation.test.ts` → FAIL.
- [ ] **Step 3:** Implementar. Una columna en móvil y dos en escritorio para los pasos 1 y 3; `WizardSteps` usa `<ol>` con `aria-current="step"`.
- [ ] **Step 4:** Mismo comando → PASS.
- [ ] **Step 5:** Commit `feat(inmuebles): asistente de alta`.

### Task 10: Pantalla de edición, aviso de duplicados y sección Datos

**Files:**
- Create: `src/routes/_protegido/inmuebles/$propertyId_.editar.tsx` (ruta hermana de la ficha, sin anidarse en su layout; seguir la convención de `inmobiliaria-inactiva_.corregir.tsx`), `src/features/properties/screens/EditPropertyScreen.tsx`, `src/features/properties/screens/EditPropertyScreen.test.tsx`, `src/features/properties/components/edit/DuplicatesAlert.tsx`, `src/features/properties/components/edit/DataSection.tsx`, `src/features/properties/hooks/useUpdateProperty.ts`, `src/features/properties/edit-model.ts`, `src/features/properties/edit-model.test.ts`

**Interfaces:**
- Consumes: Tasks 1, 5, 8; `useProperty`; `useTerritoryName`.
- Produces:
  - `type EditSection = 'datos' | 'precios' | 'fotos' | 'documentos'`; `parseEditSearch(search: Record<string, unknown>): { seccion: EditSection; duplicados: string[] }` (ids no UUID se descartan; máximo 20).
  - `editableSections(actions: PropertyDetail['allowedActions']): EditSection[]`:
    - `datos` si `update`.
    - `precios` si alguna operación de `ENABLED_OPERATIONS` tiene `setListPrice` o `setOfferedCommission` en `true`.
    - `fotos` si `manageMedia`.
    - `documentos` si `manageDocuments`.
  - Si `editableSections` es `[]`, la pantalla muestra `ForbiddenState`. Si la `seccion` de la URL no está entre las editables, se usa la primera.
  - Ruta con `beforeLoad: assertCan(context.me, 'property.read', 'network')`.
  - `useUpdateProperty(id)`: `PATCH` y luego invalida `detail(id)`.
  - `DuplicatesAlert({ ids, onDismiss })`: `Alert` no bloqueante con enlaces "Ver ficha" a `/inmuebles/${id}`. Descartarla quita `duplicados` de la URL.
  - `DataSection`: formulario con `fromDetail` y `toUpdateBody`; la matrícula se muestra pero no es editable; el botón Guardar está deshabilitado sin cambios.
  - Navegación entre secciones con `Tabs` en escritorio (≥ md) y `NativeSelect` en móvil, ambos ligados a `seccion` en la URL.

- [ ] **Step 1: Tests que fallan:**
  - `edit-model.test.ts`:
    - `editableSections con todo false devuelve []`.
    - `precios solo cuenta operaciones habilitadas` (`setListPrice.lease: true` y `sale: false` → sin `precios`).
    - `parseEditSearch descarta ids inválidos`.
  - `EditPropertyScreen.test.tsx`:
    - `sin acciones de edición muestra ForbiddenState`.
    - `solo muestra las secciones permitidas`.
    - `muestra los duplicados y al descartarlos limpia la URL`.
    - `recargar con duplicados en la URL los vuelve a mostrar`.
    - `Datos envía solo lo cambiado con PATCH`.
    - `Datos envía attributes completos al cambiar uno`.
    - `la matrícula no es editable`.
    - `muestra el error 422 en el campo`.
- [ ] **Step 2:** `corepack pnpm vitest run src/features/properties/edit-model.test.ts src/features/properties/screens/EditPropertyScreen.test.tsx` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Mismo comando → PASS.
- [ ] **Step 5:** Commit `feat(inmuebles): edición por secciones con aviso de duplicados`.

### Task 11: Sección Precio y comisión

**Files:**
- Create: `src/features/properties/components/edit/PricingSection.tsx`, `src/features/properties/components/edit/PricingSection.test.tsx`, `src/features/properties/hooks/usePricingMutations.ts`

**Interfaces:**
- Consumes: Tasks 1, 3 y 10.
- Produces:
  - `usePricingMutations(id)` → `{ setListPrice, setOfferedCommission }`; cada una invalida `detail(id)`.
  - `PricingSection({ property })`: una tarjeta por operación de `ENABLED_OPERATIONS`.
    - Precio de lista: editable si `allowedActions.setListPrice[op]`; si no, solo se muestra.
    - Comisión ofrecida: `RadioGroup` de shadcn (porcentaje o valor fijo; si no existe en `components/ui`, se añade con `corepack pnpm dlx shadcn add radio-group`) y su campo. Editable si `setOfferedCommission[op]`.
    - Cada bloque guarda por separado.

- [ ] **Step 1: Tests que fallan:**
  - `guarda el precio en amountMinor` (escribe `350.000.000` y el cuerpo es `{ amountMinor: '35000000000' }`).
  - `guarda comisión porcentual { kind: 'percentage', percentage: '3.5' }`.
  - `guarda comisión fija { kind: 'fixed', amountMinor }`.
  - `sin setListPrice muestra el precio sin control de edición`.
  - `rechaza porcentaje mayor a 100 sin llamar al servidor`.
- [ ] **Step 2:** `corepack pnpm vitest run src/features/properties/components/edit/PricingSection.test.tsx` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Mismo comando → PASS.
- [ ] **Step 5:** Commit `feat(inmuebles): precio de lista y comisión ofrecida`.

### Task 12: Sección Fotos (subida, reordenar, borrar, enlaces)

**Files:**
- Create: `src/features/properties/components/edit/MediaSection.tsx`, `src/features/properties/components/edit/SortableMediaGrid.tsx`, `src/features/properties/components/edit/UploadDropzone.tsx`, `src/features/properties/components/edit/MediaLinksForm.tsx`, `src/features/properties/components/edit/MediaSection.test.tsx`, `src/features/properties/media-order.ts`, `src/features/properties/media-order.test.ts`

**Interfaces:**
- Consumes: Tasks 2, 6 y 7; `variantUrl` de `media.ts`.
- Produces:
  - `media-order.ts`: `moveTo(ids: string[], id: string, index: number): string[]`, `moveToStart(ids, id)`, `moveToEnd(ids, id)`.
  - `SortableMediaGrid({ items, kind, disabled, onReorder(ids: string[]) })`:
    - `DndContext` con `PointerSensor`, `TouchSensor` y `KeyboardSensor` (`sortableKeyboardCoordinates`).
    - `accessibility.announcements` y `screenReaderInstructions` salen de `es.properties.uploads.dnd`.
    - Cada foto tiene un asa (`button` con `aria-label` "Mover foto N") y un `DropdownMenu` con "Mover al inicio", "Mover al final" y "Eliminar".
  - El reorden es optimista: se aplica el orden local, se envía `reorderMedia` con **todos** los ids del `kind` y, si falla, se revierte y se muestra el error.
  - "Eliminar" abre un `ActionDialog`, llama a `deleteMedia` e invalida el detalle.
  - `UploadDropzone({ onFiles, accept, multiple })`: área de soltar más un botón "Elegir archivos" (`input type=file` oculto, accesible por el botón).
  - `MediaLinksForm({ links, onSave })`: hasta 10 enlaces `video`/`virtual_tour`, solo `https://`, validados con `mediaLinksBodySchema` más la regla de `https`.
  - `MediaSection`: listas de fotos y planos, contador `photoRequirement` ("{current} de {min} fotos para publicar") y cola de `useUploadQueue` con estado y reintento por archivo.

- [ ] **Step 1: Tests que fallan:**
  - `media-order.test.ts`: `moveTo`, `moveToStart` y `moveToEnd` con 4 ids.
  - `MediaSection.test.tsx`:
    - `reordena con teclado y envía todos los ids` (foco en el asa, `Space`, `ArrowRight`, `Space` → cuerpo de `PUT …/media/order` con el orden nuevo y `kind: 'photo'`).
    - `Mover al inicio envía el orden nuevo`.
    - `revierte el orden si el PUT falla`.
    - `borrar pide confirmación y llama DELETE /v1/media/{id}`.
    - `muestra el contador de fotos para publicar`.
    - `rechaza un archivo .gif sin pedir ticket`.
    - `una foto rejected se muestra rechazada con opción de quitarla`.
    - `enlaces: rechaza http:// y guarda https://`.
- [ ] **Step 2:** `corepack pnpm vitest run src/features/properties/media-order.test.ts src/features/properties/components/edit/MediaSection.test.tsx` → FAIL.
- [ ] **Step 3:** Implementar. Rejilla de 2 columnas en móvil y 4 en escritorio.
- [ ] **Step 4:** Mismo comando → PASS.
- [ ] **Step 5:** Commit `feat(inmuebles): fotos con subida, orden accesible y enlaces`.

### Task 13: Sección Documentos

**Files:**
- Create: `src/features/properties/components/edit/DocumentsSection.tsx`, `src/features/properties/components/edit/DocumentsSection.test.tsx`

**Interfaces:**
- Consumes: Tasks 2 y 7; `useDownloadDocument`; `UploadDropzone` (Task 12).
- Produces: `DocumentsSection({ property })`.
  - Formulario previo a la subida:
    - Tipo de documento (`DocumentUploadBody['kind']`).
    - Visibilidad: `agency` o `property_agencies`, con una descripción en español de cada una; por defecto `agency`.
    - Si el tipo es `mandate_support`, un `Select` del encargo entre `property.mandates` con `mine: true`, y el encargo es obligatorio.
  - Lista con tipo, visibilidad, descargar y "Eliminar" solo si `documents[].allowedActions.remove`.

- [ ] **Step 1: Tests que fallan:**
  - `sube con visibilidad property_agencies y la envía en el ticket`.
  - `mandate_support exige elegir encargo`.
  - `oculta Eliminar si allowedActions.remove es false`.
  - `eliminar pide confirmación y llama DELETE /v1/documents/{id}`.
  - `rechaza un archivo de 20 MB + 1 byte`.
- [ ] **Step 2:** `corepack pnpm vitest run src/features/properties/components/edit/DocumentsSection.test.tsx` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Mismo comando → PASS.
- [ ] **Step 5:** Commit `feat(inmuebles): documentos con visibilidad`.

### Task 14: Entradas desde la ficha y Mis inmuebles

**Files:**
- Modify: `src/features/properties/components/PropertySummaryPanel.tsx` (o el encabezado de `PropertyDetailScreen.tsx`, donde estén las acciones), `src/features/properties/screens/MyPropertiesScreen.tsx`, y los tests de ambas pantallas.

**Interfaces:**
- Consumes: `editableSections` (Task 10).
- Produces:
  - Botón "Editar" → `/inmuebles/$propertyId/editar`, solo si `editableSections(property.allowedActions).length > 0`.
  - Botón "Nuevo inmueble" en Mis inmuebles, visible con `useCan('property.create', 'agency')` (no hay `allowedActions` para crear).

- [ ] **Step 1: Tests que fallan:**
  - `la ficha muestra Editar con allowedActions.update`.
  - `un agent sobre un inmueble ajeno no ve Editar` (todas las acciones en `false`).
  - `Mis inmuebles muestra Nuevo inmueble solo con property.create`.
- [ ] **Step 2:** `corepack pnpm vitest run src/features/properties/screens/PropertyDetailScreen.test.tsx src/features/properties/screens/MyPropertiesScreen.test.tsx` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Mismo comando → PASS.
- [ ] **Step 5:** Commit `feat(inmuebles): accesos a alta y edición`.

### Task 15: Accesibilidad, pendientes y verificación final

**Files:**
- Modify: `src/features/properties/a11y.test.tsx`, `docs/plan-front-mvp.md`

- [ ] **Step 1:** Añadir a `a11y.test.tsx`, con el mismo helper `axe` que los casos existentes, los casos: asistente en cada paso, paso con errores, edición en cada sección, rejilla ordenable, diálogos de eliminar y aviso de duplicados → sin violaciones.
- [ ] **Step 2:** `corepack pnpm vitest run src/features/properties/a11y.test.tsx` → PASS.
- [ ] **Step 3:** En `docs/plan-front-mvp.md`, sección "Pendientes detectados en la fase 5":
  - Duplicados solo después de guardar.
  - `/media` y `complete` sin esquema.
  - `operations` fijo en `sale`.
  - Semántica del `PATCH` sobre `attributes` y `features`.
  - Unidades de `privateTerms.commission.value` con `amount`.
  - Sin endpoint de nombre por `territorialUnitCode`.
- [ ] **Step 4:** Revisión manual con `corepack pnpm dev` a 390 px y 1440 px: asistente, edición de cada sección y arrastre con teclado.
- [ ] **Step 5:** `corepack pnpm lint && corepack pnpm format:check && corepack pnpm typecheck && corepack pnpm test && corepack pnpm build` → todo en verde.
- [ ] **Step 6:** Commit `test(inmuebles): accesibilidad de la fase 5` y entregar el resumen final: qué cambió, qué quedó pendiente y prueba manual por rol (broker crea y edita todo; agent solo lo suyo; assistant como broker en inmuebles; read_only sin "Nuevo inmueble" ni "Editar" y `ForbiddenState` por URL; admin MLS y compliance sin alta).
