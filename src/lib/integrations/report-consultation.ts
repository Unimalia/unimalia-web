// Candidate admission policy for consultation via a veterinary software connector.
// All context records MUST be freshly loaded by trusted server code after authenticating
// both the integration and the individual veterinarian. Never hydrate these from a request.
// No endpoint, no token issuance, no report discovery or download is implemented here.
// A deny result intentionally does not distinguish missing reports from missing rights.
export type ConsultationContext = {
  nowMs: number;
  organizationId: string;
  integrationId: string;
  integration: { id: string; organizationId: string; active: boolean; canReadReports: boolean } | null;
  veterinarian: { userId: string; approved: boolean; enabled: boolean; premiumActive: boolean } | null;
  membership: { userId: string; organizationId: string; role: string; active: boolean } | null;
  mapping: { organizationId: string; integrationId: string; externalPatientId: string; animalId: string; active: boolean } | null;
  grant: {
    animalId: string; granteeType: "user" | "organization"; granteeId: string;
    active: boolean; revoked: boolean; scopeRead: boolean;
    validFromMs: number | null; validToMs: number | null;
  } | null;
  report: { id: string; animalId: string; state: "published" | "draft" | "quarantined" | "withdrawn"; current: boolean } | null;
};
export type ConsultationRequest = { externalPatientId: string; reportId: string };
export type ConsultationDecision = { decision: "allow"; reportId: string } | { decision: "deny" };
const deny = (): ConsultationDecision => ({ decision: "deny" });
const id = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 200 && v.trim() === v && !/[\x00-\x1f\x7f]/.test(v);

export function decideReportConsultation(request: ConsultationRequest, ctx: ConsultationContext): ConsultationDecision {
  if (!id(request.externalPatientId) || !id(request.reportId) || !id(ctx.organizationId) || !id(ctx.integrationId) || !Number.isFinite(ctx.nowMs)) return deny();
  const i = ctx.integration;
  if (!i || i.active !== true || i.canReadReports !== true || i.id !== ctx.integrationId || i.organizationId !== ctx.organizationId) return deny();
  const v = ctx.veterinarian;
  const m = ctx.membership;
  if (!v || !id(v.userId) || v.approved !== true || v.enabled !== true || v.premiumActive !== true ||
      !m || m.active !== true || m.role !== "vet" || m.userId !== v.userId || m.organizationId !== ctx.organizationId) return deny();
  const p = ctx.mapping;
  if (!p || p.active !== true || !id(p.animalId) || p.organizationId !== ctx.organizationId || p.integrationId !== ctx.integrationId || p.externalPatientId !== request.externalPatientId) return deny();
  const g = ctx.grant;
  if (!g || g.active !== true || g.revoked !== false || g.scopeRead !== true || g.animalId !== p.animalId ||
      !((g.granteeType === "user" && g.granteeId === v.userId) || (g.granteeType === "organization" && g.granteeId === ctx.organizationId)) ||
      (g.validFromMs !== null && (!Number.isFinite(g.validFromMs) || g.validFromMs > ctx.nowMs)) ||
      (g.validToMs !== null && (!Number.isFinite(g.validToMs) || g.validToMs <= ctx.nowMs))) return deny();
  const r = ctx.report;
  if (!r || r.id !== request.reportId || r.animalId !== p.animalId || r.state !== "published" || r.current !== true) return deny();
  // The originating integration is deliberately not a condition: a live grant and
  // verified mapping authorize the receiving veterinarian, regardless of report vendor.
  // Owner Premium is deliberately not a condition. Temporary DICOM links are a separate flow.
  return { decision: "allow", reportId: r.id };
}
