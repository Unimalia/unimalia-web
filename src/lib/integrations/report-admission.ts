import type { ReportEnvelope } from "./report-envelope";

// Pure admission policy. Inputs other than envelope MUST come from trusted,
// server-side records; the caller must authorize and atomically persist changes.
// This function does not perform authentication, database writes or uploads.
export type AdmissionContext = {
  organizationId: string;
  integrationId: string;
  integrationActive: boolean;
  canImportReports: boolean;
  mapping: { organizationId: string; integrationId: string; externalPatientId: string; animalId: string; active: boolean } | null;
  grant: { organizationId: string; animalId: string; active: boolean; scopeWrite: boolean; scopeUpload: boolean; validFromMs: number | null; validToMs: number | null; revoked: boolean } | null;
  current: { organizationId: string; integrationId: string; animalId: string; externalReportId: string; revision: number; sha256: string } | null;
  nowMs: number;
};
export type Admission = { decision: "accept" | "duplicate"; animalId: string } | { decision: "deny"; reason: "INTEGRATION" | "MAPPING" | "GRANT" | "REPORT_CONFLICT" | "REVISION" };
export function decideReportAdmission(envelope: ReportEnvelope, ctx: AdmissionContext): Admission {
  if (!ctx.integrationActive || !ctx.canImportReports || !ctx.organizationId || !ctx.integrationId || !Number.isFinite(ctx.nowMs))
    return {decision:"deny",reason:"INTEGRATION"};
  const m=ctx.mapping;
  if (!m?.active || !m.animalId || m.organizationId!==ctx.organizationId || m.integrationId!==ctx.integrationId || m.externalPatientId!==envelope.externalPatientId)
    return {decision:"deny",reason:"MAPPING"};
  const g=ctx.grant;
  if (!g?.active || g.revoked || !g.scopeWrite || !g.scopeUpload || g.organizationId!==ctx.organizationId || g.animalId!==m.animalId ||
      (g.validFromMs!==null && (!Number.isFinite(g.validFromMs) || g.validFromMs>ctx.nowMs)) ||
      (g.validToMs!==null && (!Number.isFinite(g.validToMs) || g.validToMs<=ctx.nowMs)))
    return {decision:"deny",reason:"GRANT"};
  const p=ctx.current;
  if (!p) return envelope.revision===1 ? {decision:"accept",animalId:m.animalId} : {decision:"deny",reason:"REVISION"};
  if (p.organizationId!==ctx.organizationId || p.integrationId!==ctx.integrationId || p.animalId!==m.animalId || p.externalReportId!==envelope.externalReportId)
    return {decision:"deny",reason:"REPORT_CONFLICT"};
  if (envelope.revision===p.revision)
    return envelope.sha256===p.sha256 ? {decision:"duplicate",animalId:m.animalId} : {decision:"deny",reason:"REPORT_CONFLICT"};
  return envelope.revision===p.revision+1 ? {decision:"accept",animalId:m.animalId} : {decision:"deny",reason:"REVISION"};
}
