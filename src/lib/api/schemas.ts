/**
 * Fachada estable sobre el código generado desde `docs/backend/openapi.json`.
 * El resto de la aplicación importa de aquí, nunca de `./generated`.
 */
import { z } from 'zod';
import {
  zAgencyApplicationResponse,
  zAgencyPageResponse,
  zAgencyWithWarningsResponse,
  zRegisterAgencyBody,
  zUpdateAgencyBody,
  zAcceptedInvitationResponse,
  zInvitationPageResponse,
  zInvitationPreviewResponse,
  zInvitationWithWarningsResponse,
  zInviteMemberBody,
  zMeResponse,
  zMemberPageResponse,
  zModerationMetricsResponse,
  zModerationQueuePageResponse,
  zProblemDetails,
  zPropertyDetailResponse,
  zCreatedReportResponse,
  zCreateReportBody,
  zDocumentDownloadResponse,
  zDocumentUploadBody,
  zListPriceBody,
  zMediaLinksBody,
  zMediaOrderBody,
  zMediaUploadBody,
  zOfferedCommissionBody,
  zCreateAgentRequestBody,
  zAnswerAgentRequestBody,
  zAgentRequestResponse,
  zAgentRequestPageResponse,
  zTransitionBody,
  zClosePropertyBody,
  zLinkMandateBody,
  zLinkMandateResponse,
  zExtendMandateBody,
  zPrivateTermsBody,
  zPropertyDefinitionsResponse,
  zRegisterPropertyBody,
  zRegisterPropertyResponse,
  zUpdatePropertyBody,
  zUploadTicketResponse,
  zPropertyListPageResponse,
  zPropertyTypesResponse,
  zTerritoryPageResponse,
} from './generated/zod.gen';

export const meResponseSchema = zMeResponse;
export const problemDetailsSchema = zProblemDetails;
export const propertyDetailResponseSchema = zPropertyDetailResponse;
export const propertyTypesSchema = zPropertyTypesResponse;
export const createReportBodySchema = zCreateReportBody;
export const createdReportSchema = zCreatedReportResponse;
export type CreateReportBody = z.infer<typeof createReportBodySchema>;
export type CreatedReport = z.infer<typeof createdReportSchema>;
export const documentDownloadSchema = zDocumentDownloadResponse;
export type DocumentDownload = z.infer<typeof documentDownloadSchema>;
export const propertyDefinitionsSchema = zPropertyDefinitionsResponse;
export type PropertyDefinitions = z.infer<typeof propertyDefinitionsSchema>;
export const registerPropertyBodySchema = zRegisterPropertyBody;
export type RegisterPropertyBody = z.infer<typeof registerPropertyBodySchema>;
export const registerPropertyResponseSchema = zRegisterPropertyResponse;
export type RegisterPropertyResponse = z.infer<typeof registerPropertyResponseSchema>;
export const updatePropertyBodySchema = zUpdatePropertyBody;
export type UpdatePropertyBody = z.infer<typeof updatePropertyBodySchema>;
export const listPriceBodySchema = zListPriceBody;
export const offeredCommissionBodySchema = zOfferedCommissionBody;
export type OfferedCommissionBody = z.infer<typeof offeredCommissionBodySchema>;
export const transitionBodySchema = zTransitionBody;
export const closePropertyBodySchema = zClosePropertyBody;
export type ClosePropertyBody = z.infer<typeof closePropertyBodySchema>;
export const linkMandateBodySchema = zLinkMandateBody;
export type LinkMandateBody = z.infer<typeof linkMandateBodySchema>;
export const linkMandateResponseSchema = zLinkMandateResponse;
export const extendMandateBodySchema = zExtendMandateBody;
export const privateTermsBodySchema = zPrivateTermsBody;
export type PrivateTermsBody = z.infer<typeof privateTermsBodySchema>;
export const createAgentRequestBodySchema = zCreateAgentRequestBody;
export type CreateAgentRequestBody = z.infer<typeof createAgentRequestBodySchema>;
export const answerAgentRequestBodySchema = zAnswerAgentRequestBody;
export const agentRequestSchema = zAgentRequestResponse;
export type AgentRequest = z.infer<typeof agentRequestSchema>;
export const agentRequestPageSchema = zAgentRequestPageResponse;
export type AgentRequestPage = z.infer<typeof agentRequestPageSchema>;
export type AgentRequestStatus = AgentRequest['status'];
export const mediaUploadBodySchema = zMediaUploadBody;
export type MediaUploadBody = z.infer<typeof mediaUploadBodySchema>;
export const documentUploadBodySchema = zDocumentUploadBody;
export type DocumentUploadBody = z.infer<typeof documentUploadBodySchema>;
export const uploadTicketSchema = zUploadTicketResponse;
export type UploadTicket = z.infer<typeof uploadTicketSchema>;
export const mediaOrderBodySchema = zMediaOrderBody;
export const mediaLinksBodySchema = zMediaLinksBody;
export type MediaLinksBody = z.infer<typeof mediaLinksBodySchema>;
export type PropertyTypeOption = z.infer<typeof propertyTypesSchema>['items'][number];
export const agencyApplicationResponseSchema = zAgencyApplicationResponse;
export const agencyPageResponseSchema = zAgencyPageResponse;
export const agencyWithWarningsSchema = zAgencyWithWarningsResponse;
export const registerAgencyBodySchema = zRegisterAgencyBody;
export const updateAgencyBodySchema = zUpdateAgencyBody;
export const memberPageSchema = zMemberPageResponse;
export const memberResponseSchema = zMemberPageResponse.shape.items.element;
export const inviteMemberBodySchema = zInviteMemberBody;
export const invitationPageSchema = zInvitationPageResponse;
export const invitationStatusSchema = invitationPageSchema.shape.items.element.shape.status;
export const invitationWithWarningsSchema = zInvitationWithWarningsResponse;
export const invitationPreviewSchema = zInvitationPreviewResponse;
export const acceptedInvitationSchema = zAcceptedInvitationResponse;
export const territoryPageResponseSchema = zTerritoryPageResponse;
export const moderationMetricsSchema = zModerationMetricsResponse;

/** `GET /v1/properties`. `status` se tolera como texto para no romper ante valores nuevos. */
export const propertyListPageSchema = zPropertyListPageResponse.extend({
  items: z.array(zPropertyListPageResponse.shape.items.element.extend({ status: z.string() })),
});

/** Lo que el panel de moderación muestra de una ficha. `status` se tolera como texto. */
export const moderatedPropertySchema = zPropertyDetailResponse
  .pick({
    id: true,
    uniqueIdentifier: true,
    identifierLabel: true,
    propertyType: true,
    territorialUnitCode: true,
    address: true,
    editor: true,
    mlsSuspension: true,
    allowedActions: true,
  })
  .extend({ status: z.string() });

// El contrato declara `reason` como enum `nullable` (un duplicado no tiene motivo), pero el
// generador descarta `nullable` en los enums: se restituye aquí.
const moderationItem = zModerationQueuePageResponse.shape.items.element;
export const moderationQueuePageSchema = zModerationQueuePageResponse.extend({
  items: z.array(moderationItem.extend({ reason: moderationItem.shape.reason.nullable() })),
});

export type MeResponse = z.infer<typeof meResponseSchema>;
export type PropertyDetailResponse = z.infer<typeof propertyDetailResponseSchema>;
export type PropertyListPage = z.infer<typeof propertyListPageSchema>;
export type PropertyListItem = PropertyListPage['items'][number];
export type AgencyApplication = z.infer<typeof agencyApplicationResponseSchema>;
export type AgencyWithWarnings = z.infer<typeof agencyWithWarningsSchema>;
export type RegisterAgencyBody = z.infer<typeof registerAgencyBodySchema>;
export type UpdateAgencyBody = z.infer<typeof updateAgencyBodySchema>;
export type AgencyPage = z.infer<typeof agencyPageResponseSchema>;
export type AgencySummary = AgencyPage['items'][number];
export type AgencyStatus = AgencyApplication['status'];
export type MemberPage = z.infer<typeof memberPageSchema>;
export type Member = MemberPage['items'][number];
export type MemberStatus = Member['status'];
export type MemberRole = Member['role'];
export type InvitationPage = z.infer<typeof invitationPageSchema>;
export type Invitation = InvitationPage['items'][number];
export type InvitationStatus = Invitation['status'];
export type InvitationWithWarnings = z.infer<typeof invitationWithWarningsSchema>;
export type InvitationPreview = z.infer<typeof invitationPreviewSchema>;
export type AcceptedInvitation = z.infer<typeof acceptedInvitationSchema>;

/** Roles que una inmobiliaria puede invitar y asignar (el backend rechaza `admin` y `compliance`). */
export const INVITABLE_ROLES = ['broker', 'agent', 'assistant', 'read_only'] as const;
export type InvitableRole = (typeof INVITABLE_ROLES)[number];
export type TerritoryPage = z.infer<typeof territoryPageResponseSchema>;
export type ModerationMetrics = z.infer<typeof moderationMetricsSchema>;
export type ModerationQueuePage = z.infer<typeof moderationQueuePageSchema>;
export type ModerationItem = ModerationQueuePage['items'][number];
export type ModeratedProperty = z.infer<typeof moderatedPropertySchema>;
