// Configuration only. No network calls or automatic replication.
export type ImagingArchivePolicy =
  | { enabled: false }
  | { enabled: true; region: string; bucket: string; storageClass: "DEEP_ARCHIVE" };

export function getImagingArchivePolicy(
  env: Record<string, string | undefined> = process.env
): ImagingArchivePolicy {
  if (env.IMAGING_AWS_ARCHIVE_ENABLED !== "true") return { enabled: false };
  const region = env.IMAGING_AWS_ARCHIVE_REGION?.trim();
  const bucket = env.IMAGING_AWS_ARCHIVE_BUCKET?.trim();
  if (!region || !bucket) throw new Error("AWS imaging archive configuration incomplete");
  return { enabled: true, region, bucket, storageClass: "DEEP_ARCHIVE" };
}
