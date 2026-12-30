// Pure validation only. Not an ingest endpoint or authorization check.
export type ReportEnvelope = {
  externalPatientId: string;
  externalReportId: string;
  revision: number;
  finalizedAt: string;
  sha256: string;
};

export function parseReportEnvelope(input: unknown): ReportEnvelope {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("INVALID_ENVELOPE");
  }
  const value = input as Record<string, unknown>;
  const keys = ["externalPatientId", "externalReportId", "revision", "finalizedAt", "sha256"];
  if (Object.keys(value).length !== keys.length || keys.some(k => !Object.prototype.hasOwnProperty.call(value, k))) {
    throw new Error("INVALID_ENVELOPE");
  }
  function identifier(key: string): string {
    const id = value[key];
    if (typeof id !== "string" || !id.length || id.length > 200 || id.trim() !== id || /[\x00-\x1f\x7f]/.test(id)) {
      throw new Error("INVALID_IDENTIFIER");
    }
    return id;
  }
  const revision = value.revision;
  if (typeof revision !== "number" || !Number.isSafeInteger(revision) || revision < 1) {
    throw new Error("INVALID_REVISION");
  }
  const finalizedAt = value.finalizedAt;
  if (typeof finalizedAt !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(finalizedAt) ||
      !Number.isFinite(Date.parse(finalizedAt)) || new Date(finalizedAt).toISOString() !== finalizedAt) {
    throw new Error("INVALID_FINALIZED_AT");
  }
  const sha256 = value.sha256;
  if (typeof sha256 !== "string" || !/^[a-f0-9]{64}$/.test(sha256)) {
    throw new Error("INVALID_DIGEST");
  }
  return { externalPatientId: identifier("externalPatientId"), externalReportId: identifier("externalReportId"), revision, finalizedAt, sha256 };
}
