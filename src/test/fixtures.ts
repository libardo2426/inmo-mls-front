import meJson from '@/lib/api/__fixtures__/me.json';
import type { MeResponse } from '@/lib/api/schemas';

/** `GET /v1/me` de un admin MLS con 2FA activo; `overrides` reemplaza campos de primer nivel. */
export function meFixture(overrides: Partial<MeResponse> = {}): MeResponse {
  const base = meJson as MeResponse;
  return {
    ...base,
    user: { ...base.user, email: 'admin@innmo.test', name: 'Admin Demo', twoFactorEnabled: true },
    membership: {
      role: 'admin',
      agencyId: null,
      agencyStatus: null,
      permissions: { 'agency.read': 'network' },
      twoFactorRequired: true,
    },
    ...overrides,
  };
}

/** `GET /v1/me` de personal del MLS con exactamente estos permisos de red. */
export function meWithPermissions(
  permissions: Record<string, 'own' | 'agency' | 'network'>,
): MeResponse {
  const me = meFixture();
  if (!me.membership) throw new Error('la fixture debe traer membresía');
  return { ...me, membership: { ...me.membership, permissions } };
}

/** Un elemento de `GET /v1/agencies`. */
export function agencySummaryFixture(overrides: Record<string, unknown> = {}) {
  return {
    id: '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a6c',
    tradeName: 'Inmobiliaria Demo',
    legalName: 'Demo S.A.S.',
    taxIdType: 'NIT',
    taxId: '900123456',
    status: 'pending',
    submittedAt: '2026-11-01T10:00:00.000Z',
    ...overrides,
  };
}

/** `GET /v1/agencies/{id}`. */
export function agencyDetailFixture(overrides: Record<string, unknown> = {}) {
  const { id, tradeName, legalName, taxIdType, taxId, status, submittedAt } =
    agencySummaryFixture();
  return {
    id,
    tradeName,
    legalName,
    taxIdType,
    taxId,
    status,
    submittedAt,
    email: 'contacto@demo.test',
    phone: '3001234567',
    attributes: {},
    reviewReason: null,
    reviewedAt: null,
    approvedAt: null,
    mainOffice: {
      id: '0192a3b4-0000-7000-8000-0000000000f1',
      name: 'Sede principal',
      territorialUnitCode: '05001',
      address: 'Calle 1 # 2-3',
      phone: null,
    },
    ...overrides,
  };
}

/** Un elemento de `GET /v1/agencies/{id}/members`. */
export function memberFixture(overrides: Record<string, unknown> = {}) {
  return {
    memberId: '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a70',
    userId: '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a71',
    fullName: 'Luis Demo',
    email: 'luis@demo.test',
    role: 'agent',
    officeId: null,
    status: 'active',
    since: '2026-10-01T12:00:00.000Z',
    ...overrides,
  };
}

/** Una página de `GET /v1/agencies/{id}/members`. */
export function memberPageFixture(
  items: ReturnType<typeof memberFixture>[] = [memberFixture()],
  nextCursor: string | null = null,
) {
  return { items, nextCursor };
}

export const PROPERTY_ID = '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5b01';
const AGENCY_ID = '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a6c';

/** Un elemento de `GET /v1/properties` válido contra el esquema generado. */
export function propertyListItemFixture(overrides: Record<string, unknown> = {}) {
  return {
    id: PROPERTY_ID,
    uniqueIdentifier: '50C-1557984',
    propertyType: 'apartment',
    status: 'active',
    territorialUnitCode: '05001',
    address: 'Calle 1 # 2-3',
    addressVisibility: 'exact',
    location: { latitude: 6.2, longitude: -75.5 },
    builtArea: 85.5,
    landArea: null,
    bedrooms: 3,
    bathrooms: 2,
    prices: [{ operation: 'sale', amountMinor: '35000000000', currency: 'COP' }],
    coverPhotoUrl: null,
    editorAgencyId: AGENCY_ID,
    publishedAt: null,
    createdAt: '2026-10-31T16:11:16.000Z',
    ...overrides,
  };
}

/** `GET /v1/properties/{id}` válido contra el esquema generado. */
export function propertyDetailFixture(overrides: Record<string, unknown> = {}) {
  return {
    id: PROPERTY_ID,
    uniqueIdentifier: '50C-1557984',
    identifierLabel: 'Matrícula inmobiliaria',
    identifierStatus: 'definitive',
    propertyType: 'apartment',
    status: 'active',
    mlsSuspension: null,
    closing: null,
    territorialUnitCode: '05001',
    address: 'Calle 1 # 2-3',
    addressVisibility: 'exact',
    location: { latitude: 6.2, longitude: -75.5 },
    builtArea: 85.5,
    landArea: null,
    areaUnit: 'm2',
    attributes: { bedrooms: 3, parking: true },
    features: ['Balcón'],
    description: 'Apartamento luminoso.',
    editor: { id: '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5b02', name: 'Ana Pérez' },
    listPrices: [{ operation: 'sale', price: { amountMinor: '35000000000', currency: 'COP' } }],
    offeredCommissions: [],
    mandates: [
      {
        id: '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5b03',
        agency: { id: AGENCY_ID, name: 'Inmobiliaria Demo' },
        operation: 'sale',
        type: 'exclusive',
        startDate: '2026-10-01',
        endDate: '2027-04-01',
        status: 'active',
        active: true,
        mine: false,
        visitInstructions: 'Llamar antes',
        memberNotes: 'Nota interna',
        allowedActions: { terminate: false, updatePrivateTerms: false },
      },
    ],
    history: [
      {
        field: 'list_price',
        oldValue: { amountMinor: '30000000000', currency: 'COP' },
        newValue: { amountMinor: '35000000000', currency: 'COP' },
        agencyId: AGENCY_ID,
        userId: null,
        changedAt: '2026-10-20T10:00:00.000Z',
      },
      {
        field: 'status',
        oldValue: 'draft',
        newValue: 'active',
        agencyId: AGENCY_ID,
        userId: null,
        changedAt: '2026-10-21T10:00:00.000Z',
      },
    ],
    media: {
      photos: [],
      floorPlans: [],
      links: [],
      photoRequirement: { min: 6, current: 0, met: false },
      pending: [],
    },
    documents: [
      {
        id: '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5b04',
        kind: 'deed',
        mandateId: '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5b03',
        visibility: 'agency',
        fileName: 'escritura.pdf',
        contentType: 'application/pdf',
        size: 120000,
        agencyId: AGENCY_ID,
        mine: false,
        createdAt: '2026-10-05T10:00:00.000Z',
        allowedActions: { remove: false },
      },
    ],
    allowedActions: {
      update: false,
      manageMedia: false,
      manageDocuments: false,
      linkMandate: false,
      setListPrice: { sale: false, lease: false },
      setOfferedCommission: { sale: false, lease: false },
      publish: { sale: false, lease: false },
      suspend: { sale: false, lease: false },
      resume: { sale: false, lease: false },
      reserve: { sale: false, lease: false },
      cancelReservation: { sale: false, lease: false },
      close: { sale: false, lease: false },
      moderate: false,
    },
    ...overrides,
  };
}

/** Inmobiliaria de las sesiones `broker`/`agent` de las fixtures. */
export const BROKER_AGENCY_ID = '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a80';

type Scopes = Record<string, 'own' | 'agency' | 'network'>;

function agencyMe(role: string, permissions: Scopes): MeResponse {
  const me = meFixture();
  return {
    ...me,
    user: { ...me.user, id: '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a90', name: 'Persona Demo' },
    membership: {
      role,
      agencyId: BROKER_AGENCY_ID,
      agencyStatus: 'active',
      permissions,
      twoFactorRequired: false,
    },
  };
}

/** `GET /v1/me` de un `broker` activo (gestiona el equipo de su inmobiliaria). */
export function brokerMeFixture(overrides: { permissions?: Scopes } = {}): MeResponse {
  return agencyMe(
    'broker',
    overrides.permissions ?? {
      'member.read': 'agency',
      'member.invite': 'agency',
      'member.update_role': 'agency',
      'member.terminate': 'agency',
    },
  );
}

/** `GET /v1/me` de un `agent`: solo puede renunciar (`member.terminate` propio). */
export function agentMeFixture(): MeResponse {
  return agencyMe('agent', { 'member.terminate': 'own' });
}

export function readOnlyMeFixture(): MeResponse {
  return agencyMe('read_only', { 'agency.read': 'agency', 'property.read': 'network' });
}

/** Una invitación de `GET /v1/agencies/{id}/invitations`. */
export function invitationFixture(overrides: Record<string, unknown> = {}) {
  return {
    id: '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a81',
    agencyId: BROKER_AGENCY_ID,
    officeId: null,
    email: 'nuevo@demo.test',
    fullName: 'Nuevo Demo',
    role: 'agent',
    status: 'pending',
    expiresAt: '2026-11-09T12:00:00.000Z',
    invitedByUserId: '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a90',
    createdAt: '2026-11-02T12:00:00.000Z',
    ...overrides,
  };
}

/** Un elemento de `GET /v1/moderation/queue`; por defecto, un reporte abierto. */
export function moderationItemFixture(overrides: Record<string, unknown> = {}) {
  return {
    kind: 'report',
    id: '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5c01',
    propertyIds: [PROPERTY_ID],
    reason: 'wrong_data',
    message: 'El área publicada no corresponde',
    status: 'open',
    createdAt: '2026-11-03T15:00:00.000Z',
    createdByUserId: '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a71',
    ...overrides,
  };
}

/** Página de `GET /v1/moderation/queue`. */
export function moderationQueueFixture(
  items: object[] = [moderationItemFixture()],
  nextCursor: string | null = null,
) {
  return { items, nextCursor };
}

/** `GET /v1/moderation/metrics`. */
export function moderationMetricsFixture(overrides: Record<string, unknown> = {}) {
  return {
    propertiesByStatus: {
      draft: 3,
      active: 12345,
      reserved: 7,
      closed: 21,
      suspended: 2,
      withdrawn: 4,
      expired: 5,
    },
    activeAgencies: 48,
    agentRequestsByWeek: [{ weekStart: '2026-11-30', count: 9 }],
    reports: { open: 6, resolved: 30, dismissed: 11 },
    pendingDuplicates: 8,
    ...overrides,
  };
}

/** `POST …/media/uploads` o `…/documents/uploads` válido contra el esquema generado. */
export function uploadTicketFixture(overrides: Record<string, unknown> = {}) {
  return {
    id: '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a70',
    uploadUrl: 'https://s3.test/bucket/key?signature=abc',
    headers: { 'content-type': 'image/jpeg' },
    expiresInSeconds: 600,
    ...overrides,
  };
}

/** Un elemento de `media.pending[]` del detalle. */
export function pendingMediaFixture(overrides: Record<string, unknown> = {}) {
  return {
    id: '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a70',
    kind: 'photo',
    status: 'processing',
    ...overrides,
  };
}

/** Una foto procesada de `media.photos[]` del detalle. */
export function readyPhotoFixture(overrides: Record<string, unknown> = {}) {
  return {
    id: '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a70',
    kind: 'photo',
    position: 0,
    width: 1600,
    height: 900,
    variants: [{ width: 640, url: 'https://cdn.test/p-640.jpg' }],
    ...overrides,
  };
}

/** `GET /v1/property-types` válido contra el esquema generado. */
export function propertyTypesFixture() {
  return {
    items: [
      { code: 'apartment', label: 'Apartamento' },
      { code: 'lot', label: 'Lote' },
    ],
  };
}

/** `GET /v1/property-types/{code}/definitions` de un apartamento. */
export function propertyDefinitionsFixture(overrides: Record<string, unknown> = {}) {
  return {
    propertyType: { code: 'apartment', label: 'Apartamento' },
    groups: [
      {
        code: 'general',
        label: 'General',
        fields: [
          {
            code: 'bedrooms',
            label: 'Habitaciones',
            type: 'integer',
            required: true,
            min: 0,
            max: 50,
          },
          { code: 'bathrooms', label: 'Baños', type: 'integer', required: false },
          { code: 'stratum', label: 'Estrato', type: 'text', required: false },
        ],
        features: [
          { code: 'elevator', label: 'Ascensor' },
          { code: 'security', label: 'Vigilancia' },
        ],
      },
    ],
    ...overrides,
  };
}

const REQUEST_ID = '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5d01';

/** Una solicitud entre agentes; por defecto, una `new` de tipo información. */
export function agentRequestFixture(overrides: Record<string, unknown> = {}) {
  return {
    id: REQUEST_ID,
    propertyId: PROPERTY_ID,
    propertyUniqueIdentifier: '50C-1557984',
    kind: 'information',
    message: '¿Sigue disponible?',
    proposedVisitAt: null,
    status: 'new',
    requesterUserId: '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a90',
    requesterAgencyId: BROKER_AGENCY_ID,
    targetAgencyId: '0192a3b4-5c6d-7e8f-9a0b-1c2d3e4f5a6c',
    response: null,
    answeredByUserId: null,
    answeredAt: null,
    closedByUserId: null,
    closedAt: null,
    createdAt: '2026-12-10T10:00:00.000Z',
    ...overrides,
  };
}

/** Página de `GET /v1/agent-requests/{received|sent}`. */
export function agentRequestPageFixture(
  items: object[] = [agentRequestFixture()],
  nextCursor: string | null = null,
) {
  return { items, nextCursor };
}
