# Fase 4: inmuebles en lectura — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Búsqueda de inmuebles con tarjetas, "Mis inmuebles" (vigentes) y ficha completa con historial, descarga de documentos y reporte de fichas ajenas.

**Architecture:** Se amplía `src/features/properties` (ya tiene API, esquemas, rutas y dos pantallas básicas). Los search params se normalizan en `model.ts`, `properties-api.ts` los traduce a la query del backend y las pantallas se componen de componentes pequeños en `components/`. Lo que comparten onboarding e inmuebles (selector de municipio) se mueve a `lib/territory`.

**Tech Stack:** Vite, React 19, TanStack Router y Query, Tailwind 4, shadcn/ui, Zod 4, Vitest + Testing Library + MSW, pnpm.

**Spec:** `docs/superpowers/specs/2026-12-16-fase-4-inmuebles-lectura-design.md`

## Global Constraints

- Tipos y validación desde el código generado, vía `@/lib/api/schemas`. Ningún tipo del contrato escrito a mano. Si falta un endpoint: detenerse y avisar.
- Rutas con `assertCan()` en `beforeLoad`; menú con `visibleNavigation()`. Nunca comparar roles. Acciones sobre un recurso con `allowedActions`; `can()` solo cuando no exista.
- Se muestra todo lo que el servidor devuelve. Ningún filtrado en cliente de datos sensibles.
- Errores por `ApiError` (401, 403 por código, 409, 422, 429) con mensajes en español. Cada pantalla: carga, vacío, error y sin permiso.
- shadcn/ui; ningún control nativo sin estilo.
- Textos en `src/lib/i18n/es.ts`. Fechas y números con `me.config.locale`; ningún `'es-CO'` en código de producción.
- Filtros y `cursor` en search params.
- Ninguna feature importa de otra feature (regla de lint). Datos falsos solo en `src/test/`.
- Nada fuera del alcance; lo que se vea va a "Pendientes detectados". No tocar ni incluir en commits el cambio previo de `pnpm-lock.yaml`, salvo lo que agregue la Task 2 (avisar si hay que mezclar).
- No se despliega a producción hasta que el backend cierre R-03.
- Commits terminan con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. URL pegada o editada a mano con combinaciones que el backend rechaza (precio sin operación, `sort=relevance` sin `q`, mínimo > máximo, `q` de 1 letra): debe cargar resultados, no un 422. → Task 1.
2. Precio escrito en pesos y backend en centavos: filtrar "hasta 450.000.000" debe enviar `45000000000`. → Task 1.
3. `cursor` viejo en un enlace guardado (400 `invalid_cursor`): debe volver a la primera página, no quedarse en error. → Task 3.
4. Foto cuya URL firmada caducó o devuelve 404: debe verse el marcador "sin foto", no una imagen rota. → Tasks 3 y 5.
5. Tipo, atributo o campo de historial que el backend agregue después y el front no conozca: se muestra su código, la pantalla no se cae. → Tasks 5 y 6.

## File Structure

Rutas relativas a `src/`.

| Archivo | Responsabilidad |
|---|---|
| `features/properties/model.ts` | tipos y normalización de search params |
| `features/properties/api/properties-api.ts` | traducción a la query y llamadas HTTP |
| `features/properties/format-money.ts` | importes con locale recibido |
| `features/properties/history.ts` | valor de historial a texto |
| `features/properties/report-rules.ts` | cuándo se puede mostrar Reportar |
| `features/properties/messages.ts` | `ApiError` a texto en español |
| `features/properties/hooks/*` | un hook de Query por recurso |
| `features/properties/components/*` | tarjeta, filtros, paginación, galería, resumen, pestañas, diálogo |
| `features/properties/screens/*` | `PropertiesListScreen`, `MyPropertiesScreen`, `PropertyDetailScreen` |
| `routes/_protegido/inmuebles/*`, `routes/_protegido/mis-inmuebles.tsx` | guardas y search params |
| `lib/territory/MunicipalitySelect.tsx`, `lib/territory/useMunicipalitySearch.ts` | selector compartido |

---

### Task 0: Rama y pedido al backend

**Files:**
- Modify: `docs/fase-4-pedido-backend-mis-inmuebles.md` (línea de Estado)

- [ ] **Step 1:** `git switch -c feat/front-fase-4-inmuebles` desde `master`.
- [x] **Step 2:** (hecho el 2026-12-16) Enviar a la sesión `backend` con `SendMessage` los **dos** mensajes de `docs/fase-4-pedido-backend-mis-inmuebles.md` (histórico y bloqueo de reporte propio). El usuario ya autorizó este envío para el inicio de la ejecución. Si `backend` no aparece en `ListAgents`, avisar al usuario y seguir con la Task 1.
- [x] **Step 3:** Cambiar el Estado del archivo a `enviado el <fecha>`.
- [ ] **Step 4:** Commit solo de spec, plan y pedido: `docs(plan): fase 4, spec y plan`.

---

### Task 1: Search params, query al backend e importes

**Files:**
- Modify: `features/properties/model.ts`, `features/properties/api/properties-api.ts`, `features/properties/api/keys.ts`, `features/properties/format-money.ts`, `features/properties/history.ts`
- Test: `features/properties/model.test.ts`, `features/properties/api/properties-api.test.ts`, `features/properties/format-money.test.ts`, `features/properties/history.test.ts`

**Interfaces:**
- Produces:
  ```ts
  type PropertyFilters = {
    q?: string; type?: string; status?: string; operation?: 'sale' | 'lease';
    territory?: string; agency?: string;
    priceMin?: number; priceMax?: number;            // unidades mayores (pesos)
    builtAreaMin?: number; builtAreaMax?: number; landAreaMin?: number; landAreaMax?: number;
    bedroomsMin?: number; bedroomsMax?: number; bathroomsMin?: number; bathroomsMax?: number;
    sort?: 'relevance' | 'published_desc' | 'published_asc' | 'price_asc' | 'price_desc';
    cursor?: string;
  };
  parsePropertyFilters(search: Record<string, unknown>): PropertyFilters
  withFilterChange(current: PropertyFilters, patch: Partial<Record<keyof PropertyFilters, unknown>>): PropertyFilters
  PropertiesApi.list(input?: PropertyFilters & { limit?: number; signal?: AbortSignal }): Promise<PropertyListPage>
  formatMinorAmount(amountMinor: string, currency: string, locale: string): string
  formatHistoryValue(field: string, value: unknown, locale: string): string
  ```
- `PROPERTY_TYPES` deja de ser lista blanca: `type` acepta cualquier código de 1 a 100 caracteres (las opciones vendrán de `/property-types`).

- [ ] **Step 1: Tests que fallan** en `model.test.ts`:
  ```ts
  it.each([
    ['precio sin operación', { priceMin: 100 }, {}],
    ['orden por precio sin operación', { sort: 'price_asc' }, {}],
    ['relevancia sin texto', { sort: 'relevance' }, {}],
    ['q de una letra', { q: 'a' }, {}],
    ['q se recorta', { q: '  casa ' }, { q: 'casa' }],
    ['mínimo > máximo', { bedroomsMin: 5, bedroomsMax: 2 }, { bedroomsMin: 5 }],
    ['negativos', { builtAreaMin: -1 }, {}],
    ['habitaciones no enteras', { bedroomsMin: 2.5 }, {}],
    ['habitaciones > 1000', { bedroomsMax: 1001 }, {}],
    ['operación inválida', { operation: 'swap' }, {}],
    ['municipio numérico', { territory: 11001 }, { territory: '11001' }],
    ['q numérico', { q: 123 }, { q: '123' }],
  ])('%s', (_, input, expected) => expect(parsePropertyFilters(input)).toEqual(expected));

  it('cambiar un filtro borra el cursor', () => {
    expect(withFilterChange({ q: 'casa', cursor: 'abc' }, { bedroomsMin: 2 }))
      .toEqual({ q: 'casa', bedroomsMin: 2 });
  });
  it('quitar la operación borra precio y orden por precio', () => {
    expect(withFilterChange({ operation: 'sale', priceMax: 10, sort: 'price_asc' }, { operation: undefined }))
      .toEqual({});
  });
  ```
  En `properties-api.test.ts`: con `{ operation: 'sale', priceMax: 450_000_000, type: 'house', territory: '05001', agency: ID, cursor: 'c1' }` la URL lleva `priceMax=45000000000`, `propertyType=house`, `territorialUnitCode=05001`, `agencyId=<ID>`, `cursor=c1` y no lleva `type`, `territory` ni `agency`. Un `priceMax` cuyo valor por 100 supera `Number.MAX_SAFE_INTEGER` se descarta en `parsePropertyFilters`.
  En `format-money.test.ts`: `formatMinorAmount('35000000050', 'COP', 'es-CO')` contiene `350.000.000,50` y con `'en-US'` contiene `350,000,000.50`.
- [ ] **Step 2:** `pnpm test src/features/properties` → FAIL.
- [ ] **Step 3:** Implementar. `withFilterChange` = merge, borrar `cursor` (salvo que venga en `patch`) y pasar por `parsePropertyFilters`. El separador decimal de `formatMinorAmount` sale de `Intl` para el locale; se sigue operando con `BigInt`. Actualizar los llamadores con `useMe().config.locale`.
- [ ] **Step 4:** `pnpm test src/features/properties && pnpm typecheck` → PASS.
- [ ] **Step 5:** Commit `feat(inmuebles): filtros completos en search params`.

---

### Task 2: Select de shadcn y selector de municipio compartido

**Files:**
- Create: `components/ui/select.tsx` (vía `pnpm dlx shadcn@latest add select`)
- Move: `features/onboarding/components/MunicipalitySelect.tsx` → `lib/territory/MunicipalitySelect.tsx`; `features/onboarding/hooks/useMunicipalitySearch.ts` → `lib/territory/useMunicipalitySearch.ts`
- Modify: `lib/territory/territory-api.ts` (recibe `searchMunicipalities`), `features/onboarding/api/onboarding-api.ts`, `features/onboarding/components/AgencyForm.tsx`, `lib/i18n/es.ts` (textos a `es.territory.select`), `test/setup.ts` (polyfills de `hasPointerCapture`/`releasePointerCapture` que Radix Select pide en jsdom)
- Test: `lib/territory/territory.test.tsx`, tests existentes de onboarding

**Interfaces:**
- Produces: `searchMunicipalities(http: HttpClient, country: string, q: string, signal?: AbortSignal): Promise<{ code: string; label: string }[]>`; `<MunicipalitySelect id label invalid describedBy onSelect />` con las mismas props de hoy.

- [ ] **Step 1: Test que falla** en `territory.test.tsx`: `searchMunicipalities(http, 'co', 'med')` con MSW devolviendo `05001 Medellín` (padre `05 Antioquia`) resuelve a `[{ code: '05001', label: 'Medellín, Antioquia' }]`; ajustar el label esperado al formato que hoy produce `onboarding-api.ts`, que no cambia.
- [ ] **Step 2:** `pnpm test src/lib/territory` → FAIL.
- [ ] **Step 3:** Mover sin cambiar comportamiento e instalar `select`.
- [ ] **Step 4:** `pnpm test src/lib/territory src/features/onboarding && pnpm lint && pnpm typecheck` → PASS, sin modificar ninguna aserción de onboarding.
- [ ] **Step 5:** Commit `refactor(territorio): selector de municipio compartido`.

---

### Task 3: Búsqueda con tarjetas, filtros y paginación

**Files:**
- Create: `features/properties/components/{PropertyCard,PropertyResults,PropertyFiltersPanel,CursorPagination}.tsx`, `features/properties/hooks/usePropertyTypes.ts`
- Modify: `features/properties/screens/PropertiesListScreen.tsx`, `features/properties/hooks/useProperties.ts`, `features/properties/hooks/useAgencyDirectory.ts`, `features/properties/api/properties-api.ts`, `lib/api/schemas.ts` (exportar `propertyTypesSchema`), `lib/i18n/es.ts`, `test/fixtures.ts`
- Delete: `features/properties/components/PropertyFiltersBar.tsx`
- Test: `features/properties/screens/PropertiesListScreen.test.tsx`

**Interfaces:**
- Consumes: Task 1 completa; `MunicipalitySelect` y `Select` de Task 2.
- Produces:
  ```ts
  useProperties(filters: PropertyFilters)   // useQuery, una página, limit 24
  usePropertyTypes()                         // UseQueryResult<{ code: string; label: string }[]>
  useAgencyDirectory(options: { enabled: boolean })
  <PropertyResults filters={PropertyFilters} onChange={(next: PropertyFilters) => void}
                   hideAgencyFilter={boolean} linkSearch={Record<string, unknown>} />
  ```
  `PropertyResults` contiene buscador, orden, filtros, tarjetas, estados y paginación; la Task 4 lo reutiliza.

- [ ] **Step 1: Tests que fallan** (reemplazan los de tabla; conservar los de resolución de municipio y de error/reintento que sigan aplicando):
  - `muestra una tarjeta con precio, tipo, municipio (nombre resuelto con useTerritoryName), habitaciones, baños, área y estado, enlazada a la ficha`
  - `mientras carga muestra el estado de carga (role="status") y ninguna tarjeta`
  - `sin coverPhotoUrl muestra el marcador sin foto` y `si la imagen dispara error muestra el marcador sin foto`
  - `con address null la tarjeta no pinta dirección ni marcador de dato vacío`
  - `el rango de precio está deshabilitado hasta elegir operación`
  - `la opción Relevancia solo aparece con texto de búsqueda`
  - `aplicar filtros escribe la URL y quita el cursor` (assert sobre `history.location.search`)
  - `Siguiente escribe nextCursor en la URL; sin nextCursor no hay Siguiente`
  - `Anterior vuelve a la página previa; con cursor y sin historia previa se ofrece Primera página`
  - `un 400 invalid_cursor quita el cursor con replace y muestra la primera página`
  - `sin agency.list no hay filtro de inmobiliaria y no se pide /v1/agencies`
  - `vacío`, `error con reintento`, `sin property.read muestra ForbiddenState`
- [ ] **Step 2:** `pnpm test PropertiesListScreen` → FAIL.
- [ ] **Step 3:** Implementar. Rejilla `grid-cols-1 sm:grid-cols-2 xl:grid-cols-3`. Filtros en `Sheet` en móvil (`useIsMobile`) y panel en escritorio, con borrador local que se confirma con "Aplicar"; "Limpiar" deja solo `q`. "Anterior" es `history.back()` cuando la entrada actual fue creada por "Siguiente" (marcado en el state de la navegación). `useProperties` usa `placeholderData: keepPreviousData`.
- [ ] **Step 4:** `pnpm test src/features/properties && pnpm lint && pnpm typecheck` → PASS.
- [ ] **Step 5:** Commit `feat(inmuebles): búsqueda con tarjetas y filtros`.

---

### Task 4: Mis inmuebles (vigentes)

**Files:**
- Create: `routes/_protegido/mis-inmuebles.tsx`, `features/properties/screens/MyPropertiesScreen.tsx`, `features/properties/screens/MyPropertiesScreen.test.tsx`
- Modify: `config/navigation.ts`, `config/navigation.test.ts`, `lib/i18n/es.ts`, `routeTree.gen.ts` (generado)

**Interfaces:**
- Consumes: `PropertyResults` (Task 3).
- Produces: ruta `/mis-inmuebles`; `NavItem.requiresAgency?: boolean` (visible solo con `me.membership.agencyId` no nulo).

- [ ] **Step 1: Tests que fallan:**
  - `pide /v1/properties con agencyId de la sesión` (`brokerMeFixture` con `property.read: network` → `agencyId=BROKER_AGENCY_ID`)
  - `el enlace de cada tarjeta lleva from=mine` (assert sobre el `href`)
  - `muestra carga, vacío y error con reintento`
  - `un agency ajeno en la URL no reemplaza el de la sesión`
  - `no muestra filtro de inmobiliaria ni pestaña Histórico`
  - `sin property.read muestra ForbiddenState`
  - `una sesión sin agencyId termina en /inmuebles`
  - en `navigation.test.ts`: aparece para broker y para `readOnlyMeFixture`, no aparece para personal del MLS con `property.read: network`.
- [ ] **Step 2:** `pnpm test MyPropertiesScreen navigation` → FAIL.
- [ ] **Step 3:** Implementar. `beforeLoad`: `assertCan(context.me, 'property.read', 'network')` y después `redirect` a `/inmuebles` si no hay `agencyId`. El `agencyId` se inyecta al llamar a la API; nunca se guarda en la URL. `MyPropertiesScreen` pasa a `PropertyResults` `hideAgencyFilter` y `linkSearch={{ from: 'mine' }}`, para que "Volver" de la ficha (Task 5) regrese aquí.
- [ ] **Step 4:** `pnpm test && pnpm typecheck` → PASS.
- [ ] **Step 5:** Commit `feat(inmuebles): vista Mis inmuebles`.

---

### Task 5: Ficha: resumen, galería y pestaña Detalles

**Files:**
- Create: `features/properties/components/{PropertyGallery,PropertySummaryPanel,PropertyDetailsTab}.tsx`, `features/properties/hooks/usePropertyDefinitions.ts`
- Modify: `features/properties/screens/PropertyDetailScreen.tsx`, `routes/_protegido/inmuebles/$propertyId.tsx`, `features/properties/api/properties-api.ts`, `lib/api/schemas.ts` (exportar `propertyDefinitionsSchema`), `lib/i18n/es.ts`, `test/fixtures.ts`
- Test: `features/properties/screens/PropertyDetailScreen.test.tsx`

**Interfaces:**
- Consumes: `formatMinorAmount(…, locale)` (Task 1).
- Produces: `usePropertyDefinitions(code: string)`; search del detalle = `PropertyFilters & { tab?: 'details' | 'history' | 'documents'; from?: 'mine' }` (`tab` por defecto `details`; un valor inválido se descarta; `from` decide si "Volver" va a `/mis-inmuebles`); `<PropertySummaryPanel property={PropertyDetail} actions={ReactNode} />`, donde `actions` es el hueco para Reportar (Task 8).

- [ ] **Step 1: Tests que fallan:**
  - `muestra estado, precio por operación, comisión en porcentaje y comisión fija, y editora`
  - `la galería muestra la foto por position y cambia al pulsar una miniatura`; `sin fotos o con imagen rota muestra el marcador`
  - `mientras carga muestra el estado de carga (role="status")`
  - `los atributos usan label del campo, label de la opción enum y Sí/No para booleanos`
  - `las características usan el label de groups[].features de la definición; un código sin definición se muestra tal cual`
  - `la pestaña Detalles muestra los encargos recibidos (inmobiliaria, operación, tipo, vigencia y estado); sin encargos, su estado vacío`
  - `si definitions falla, o un atributo no está definido, se muestra el código y el valor`
  - `muestra planos y enlaces de video o recorrido cuando llegan` (enlaces con `rel="noopener noreferrer"`; solo se enlazan URL `http:`/`https:`)
  - `muestra visitInstructions, memberNotes, privateTerms y location cuando llegan` — **reemplaza** el test actual `no muestra notas de visita, notas de miembros, coordenadas ni condiciones privadas`, que contradice la regla de `CLAUDE.md`
  - `si no llegan address ni location no se pinta ninguna fila de dirección` (fixture sin esos valores en lo que el esquema actual permita; se completa en Task 10)
  - `muestra cierre y suspensión del MLS cuando no son null`
  - `cada allowedAction en true sale como botón deshabilitado con "Disponible próximamente"; en false no sale`
  - `tab en la URL abre esa pestaña y cambiar de pestaña escribe tab`; `from=mine vuelve a /mis-inmuebles`
  - conservar 404 y 403 existentes.
- [ ] **Step 2:** `pnpm test PropertyDetailScreen` → FAIL.
- [ ] **Step 3:** Implementar. Arriba `lg:grid-cols-[3fr_2fr]`, apilado por debajo de `lg`; `Tabs` de shadcn. La tabla de encargos (`DataTable` actual) pasa a `PropertyDetailsTab`, junto con sus `visitInstructions`, `memberNotes` y `privateTerms` cuando lleguen. Historial y Documentos se trasladan por ahora con sus `DataTable` actuales a sus pestañas. Áreas con `useFormatNumber`. Eliminar `kb()` y `area()` con `'es-CO'`.
- [ ] **Step 4:** `pnpm test src/features/properties && pnpm lint && pnpm typecheck` → PASS.
- [ ] **Step 5:** Commit `feat(inmuebles): ficha con resumen, galería y detalles`.

---

### Task 6: Pestaña Historial (línea de tiempo)

**Files:**
- Create: `features/properties/components/PropertyTimeline.tsx`
- Modify: `features/properties/history.ts`, `features/properties/screens/PropertyDetailScreen.tsx`, `lib/i18n/es.ts`
- Test: `features/properties/history.test.ts`, `PropertyDetailScreen.test.tsx`

**Interfaces:**
- Consumes: `formatHistoryValue` (Task 1), `useAgencyDirectory({ enabled })` (Task 3).
- Produces: `<PropertyTimeline property={PropertyDetail} />`; `agencyNameFor(property: PropertyDetail, id: string | null, directory: Map<string, string>): string` en `history.ts`.

- [ ] **Step 1: Tests que fallan:**
  - `las entradas salen de la más reciente a la más antigua, en una lista ordenada`
  - `offered_commission en porcentaje se muestra como "3 %" y fija como importe`
  - `un field desconocido muestra su código`; `ningún valor produce [object Object]`
  - `agencyNameFor` resuelve en este orden: `editor`, `mandates[].agency`, `closing`, `directory`, y por último `es.properties.unknownAgency`
  - `sin agency.list no se pide /v1/agencies y el nombre sale de los encargos`
  - `sin historial muestra el estado vacío`
- [ ] **Step 2:** `pnpm test history PropertyDetailScreen` → FAIL.
- [ ] **Step 3:** Implementar con `<ol>` y `useFormatDate`; `directory` solo se pide con `can(me, 'agency.list')`. Agregar la etiqueta `offered_commission` a `es.ts`.
- [ ] **Step 4:** Mismos tests + `pnpm typecheck` → PASS.
- [ ] **Step 5:** Commit `feat(inmuebles): historial como línea de tiempo`.

---

### Task 7: Pestaña Documentos con descarga

**Files:**
- Create: `features/properties/components/PropertyDocumentsTab.tsx`, `features/properties/hooks/useDownloadDocument.ts`, `features/properties/messages.ts`, `features/properties/messages.test.ts`
- Modify: `features/properties/api/properties-api.ts`, `lib/api/schemas.ts` (exportar `documentDownloadSchema`), `features/properties/screens/PropertyDetailScreen.tsx`, `lib/i18n/es.ts`
- Test: `PropertyDetailScreen.test.tsx`

**Interfaces:**
- Produces: `PropertiesApi.downloadDocument(id: string): Promise<{ url: string; expiresInSeconds: number; fileName: string; contentType: string }>` (tipo inferido del esquema generado); `useDownloadDocument()` (mutación); `propertyErrorText(error: unknown, waitingSeconds?: number): string`.

- [ ] **Step 1: Tests que fallan:**
  - `lista exactamente los documentos recibidos, con tipo, visibilidad, tamaño y fecha`
  - `no llama a /download hasta que se pulsa Descargar` 
  - `Descargar abre la url recibida` (espía sobre `HTMLAnchorElement.prototype.click`; el ancla lleva `href` de la respuesta, `download=fileName`, `target="_blank"`, `rel="noopener noreferrer"`)
  - `dos descargas del mismo documento hacen dos peticiones` (la URL caduca, no se cachea)
  - `403 y 404 muestran un mensaje en español y la lista sigue visible`
  - `sin documentos muestra el estado vacío`
  - en `messages.test.ts`: texto distinto para 403, 404, 429 con segundos, `NetworkError` y genérico.
- [ ] **Step 2:** `pnpm test PropertyDetailScreen messages` → FAIL.
- [ ] **Step 3:** Implementar; botón con nombre accesible `Descargar <fileName>` y deshabilitado mientras su petición está en curso.
- [ ] **Step 4:** Mismos tests + `pnpm lint && pnpm typecheck` → PASS.
- [ ] **Step 5:** Commit `feat(inmuebles): descarga de documentos`.

---

### Task 8: Reportar ficha

**Files:**
- Create: `features/properties/report-rules.ts`, `features/properties/report-rules.test.ts`, `features/properties/components/ReportPropertyDialog.tsx`, `features/properties/hooks/useReportProperty.ts`
- Modify: `features/properties/api/properties-api.ts`, `lib/api/schemas.ts` (exportar `createReportBodySchema`, `createdReportSchema` y el tipo `CreateReportBody`), `features/properties/messages.ts`, `features/properties/screens/PropertyDetailScreen.tsx`, `lib/i18n/es.ts`
- Test: `PropertyDetailScreen.test.tsx`, `messages.test.ts`

**Interfaces:**
- Consumes: `actions` de `PropertySummaryPanel` (Task 5), `propertyErrorText` (Task 7).
- Produces: `canReportProperty(me: MeResponse, property: PropertyDetail): boolean`; `PropertiesApi.report(id: string, body: CreateReportBody): Promise<{ reportId: string }>`.

- [ ] **Step 1: Tests que fallan:**
  ```ts
  it.each([
    ['con permiso, ficha ajena', agentWithReport, [{ mine: false, active: true }], true],
    ['con permiso, encargo propio vigente', agentWithReport, [{ mine: true, active: true }], false],
    ['con permiso, encargo propio ya terminado', agentWithReport, [{ mine: true, active: false }], true],
    ['sin permiso', readOnlyMeFixture(), [{ mine: false, active: true }], false],
  ])('%s', /* canReportProperty(me, detalle con esos mandates) === esperado */);
  ```
  Y en pantalla:
  - `read_only no ve Reportar`; `en una ficha propia no aparece Reportar`
  - `no se puede enviar sin motivo ni con mensaje en blanco; máximo 2000`
  - `relatedPropertyId solo se muestra y se envía con motivo duplicate` (elegir duplicate, escribir id, cambiar a other → el body no lo lleva); un id que no es UUID bloquea el envío con mensaje
  - `éxito: POST con { reason, message } recortado, cierra el diálogo y muestra confirmación`
  - `409 duplicate_open_report`, `429` y `own_property_report` muestran su mensaje y el diálogo sigue abierto con lo escrito
- [ ] **Step 2:** `pnpm test report-rules PropertyDetailScreen messages` → FAIL.
- [ ] **Step 3:** Implementar. `Dialog` + `Select` + `Textarea`, validación con el Zod generado; tomar de `components/shared/ActionDialog.tsx` la devolución del foco y la espera por 429 (`useCountdown`). No modificar `ActionDialog`.
- [ ] **Step 4:** Mismos tests + `pnpm lint && pnpm typecheck` → PASS.
- [ ] **Step 5:** Commit `feat(inmuebles): reportar fichas de otras inmobiliarias`.

---

### Task 9: Accesibilidad, responsive y cierre

**Files:**
- Create: `features/properties/a11y.test.tsx`
- Modify: `docs/plan-front-mvp.md` (Pendientes; la casilla de la fase 4 **no** se marca hasta completar la Task 10)

- [ ] **Step 1: Escribir `a11y.test.tsx`** siguiendo `features/members/a11y.test.tsx`:
  - búsqueda: un solo `h1`; cada campo de filtro tiene nombre accesible; cada tarjeta es un enlace con nombre que incluye el identificador
  - Mis inmuebles: un solo `h1`
  - ficha: `tablist` navegable con flechas; miniaturas de galería con nombre; botones Descargar con nombre único
  - diálogo de reporte: `dialog` con nombre, campos con etiqueta, foco devuelto al botón Reportar al cerrar
- [ ] **Step 2:** `pnpm test a11y` → PASS (corregir componentes si falla).
- [ ] **Step 3:** Con `pnpm dev`, revisar a 390 px y a 1440 px: búsqueda, filtros, Mis inmuebles, ficha y diálogo. Sin scroll horizontal; filtros en `Sheet` en móvil. Si no hay backend local para verlo, decirlo en el resumen en vez de darlo por revisado.
- [ ] **Step 4:** `pnpm lint && pnpm format:check && pnpm typecheck && pnpm test && pnpm build` → todo en verde.
- [ ] **Step 5:** Commit `test(inmuebles): accesibilidad de la fase 4`.
- [ ] **Step 6:** Entregar el resumen que pide `CLAUDE.md`: qué cambió, qué quedó pendiente y cómo probarlo a mano como broker, agent, assistant, read_only, admin MLS y compliance.

---

### Task 10: Integrar las respuestas del backend (bloqueada hasta que entregue)

**Files:** `docs/backend/openapi.json`, `src/lib/api/generated/*`, lo que rompa el contrato nuevo.

- [ ] **Step 1:** Con el commit del backend para R-03: `pnpm contract:sync && pnpm api:generate`; corregir lo que marque `pnpm typecheck` por `address` nullable.
- [ ] **Step 2:** Completar el test de Task 5 con `address: null` y `location: null`; `pnpm test` → PASS.
- [ ] **Step 3:** Si llegó `allowedActions.report`, `canReportProperty` pasa a devolver ese valor y sus tests se actualizan.
- [ ] **Step 4:** Si llegó el filtro de histórico: **detenerse**, leer el contrato nuevo y proponer al usuario el mini-plan de la pestaña Histórico. Su forma no se conoce todavía.
- [ ] **Step 5:** Confirmar con el usuario qué decidió el backend sobre `memberNotes` antes de cualquier despliegue: desde la Task 5 la ficha lo muestra tal como llega.
- [ ] **Step 6:** Commit, y marcar la fase 4 en `docs/plan-front-mvp.md` solo cuando Histórico esté conectado.
