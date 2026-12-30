import { createHash, timingSafeEqual } from "node:crypto";

// Preliminary integrity gate for an already bounded PDF payload.
// This does NOT establish that the PDF is safe or structurally valid.
// Accepted bytes are quarantine-only; parsing and malware screening are separate.
export const DEFAULT_REPORT_LIMIT_BYTES = 25 * 1024 * 1024;
type PayloadResult = { ok: true; quarantine: true; bytes: Buffer; sha256: string } |
  { ok: false; reason: "SIZE" | "CONTENT_TYPE" | "FORMAT" | "DIGEST" };
export function checkReportPayload(input: Uint8Array, contentType: string, claimedDigest: string, maxBytes = DEFAULT_REPORT_LIMIT_BYTES): PayloadResult {
  if (!Number.isSafeInteger(maxBytes) || maxBytes <= 0 || maxBytes > DEFAULT_REPORT_LIMIT_BYTES ||
      input.byteLength < 16 || input.byteLength > maxBytes) return {ok:false,reason:"SIZE"};
  if (contentType !== "application/pdf") return {ok:false,reason:"CONTENT_TYPE"};
  if (!/^[a-f0-9]{64}$/.test(claimedDigest)) return {ok:false,reason:"DIGEST"};
  // Copy once: a caller mutating the original buffer after this call cannot change the checked bytes.
  const bytes=Buffer.from(input);
  const header=bytes.subarray(0,8).toString("latin1");
  if (!/^%PDF-(?:1\.[0-7]|2\.0)$/.test(header)) return {ok:false,reason:"FORMAT"};
  const tail=bytes.subarray(Math.max(0,bytes.length-1024)).toString("latin1");
  if (!/%%EOF[\x00\x09\x0a\x0c\x0d\x20]*$/.test(tail)) return {ok:false,reason:"FORMAT"};
  const digest=createHash("sha256").update(bytes).digest();
  if (!timingSafeEqual(digest,Buffer.from(claimedDigest,"hex"))) return {ok:false,reason:"DIGEST"};
  return {ok:true,quarantine:true,bytes,sha256:digest.toString("hex")};
}
