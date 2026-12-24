import { authHeaders } from "@/lib/client/authHeaders";

const PART_SIZE = 5 * 1024 * 1024;

type Params = {
  file: File;
  animalId: string;
  finalPath: string;
  resumeUploadId?: string;
  modality?: string | null;
  bodyPart?: string | null;
  waitIfPaused?: () => Promise<void>;
  onFinalizing?: () => void;
  onProgress?: (p: number) => void;
  onStatus?: (s: string) => void;
};

function getLocalKey(file: File, animalId: string) {
  return `upload:${animalId}:${file.name}:${file.size}`;
}

async function safeJson(res: Response) {
  try {
    const text = await res.text();
    if (!text) return null;
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function waitForConnection(onStatus?: (s: string) => void) {
  while (!navigator.onLine) {
    onStatus?.("Connessione assente: ripresa automatica al ritorno della rete…");
    await new Promise<void>((resolve) => setTimeout(resolve, 1500));
  }
}

async function retryFetch(fn: () => Promise<Response>, retries = 3, onStatus?: (s: string) => void) {
  let delay = 1000;
  let failure = "Errore di rete";

  for (let i = 0; i < retries; i++) {
    await waitForConnection(onStatus);
    try {
      const res = await fn();
      if (res.ok) return res;
      failure = `HTTP ${res.status}`;
    } catch (err) {
      failure = err instanceof Error ? err.name : "Errore di rete";
      if (!navigator.onLine) { await waitForConnection(onStatus); i--; continue; }
    }

    await new Promise((r) => setTimeout(r, delay));
    delay *= 2;
  }

  throw new Error(`PUT storage fallito dopo ${retries} tentativi: ${failure}`);
}

export async function multipartUpload({
  file,
  animalId,
  finalPath,
  resumeUploadId,
  modality,
  bodyPart,
  waitIfPaused,
  onFinalizing,
  onProgress,
  onStatus,
}: Params) {
  const localKey = getLocalKey(file, animalId);

  onStatus?.("Init upload...");

  await waitForConnection(onStatus);
  const initHeaders = {
    "Content-Type": "application/json",
    ...(await authHeaders()),
  };

  const initResp = await fetch("/api/clinic/imaging/multipart/init", {
    method: "POST",
    headers: initHeaders,
    body: JSON.stringify({
      fileName: file.name,
      fileSize: file.size,
      fileType: file.type || "application/octet-stream",
      animalId,
      modality,
      bodyPart,
      finalPath,
      resumeUploadId,
    }),
  });

  const init = await safeJson(initResp);

  if (!initResp.ok || !init?.uploadId || !init?.key || !init?.totalParts) {
    throw new Error(init?.error || "Init upload failed");
  }

  const uploadId = String(init.uploadId);
  if (resumeUploadId && uploadId !== resumeUploadId) throw new Error("Sessione di ripresa non corrispondente");
  const key = String(init.key);
  const totalParts = Number(init.totalParts);
  const resumed = Boolean(init.resumed);

  localStorage.setItem(localKey, uploadId);

  onStatus?.(resumed ? "Resume upload..." : "New upload...");

  const statusResp = await retryFetch(async () => fetch(
    `/api/clinic/imaging/multipart/status?uploadId=${encodeURIComponent(uploadId)}`,
    {
      headers: await authHeaders(),
    }
  ), 3, onStatus);

  const status = await safeJson(statusResp);

  if (!statusResp.ok) {
    throw new Error(status?.error || "Status upload failed");
  }

  const uploadedParts = new Set<number>(Array.isArray(status?.uploadedPartNumbers) ? status.uploadedPartNumbers : []);

  const partSize = Number(init.partSize || PART_SIZE);
  if (!Number.isSafeInteger(partSize) || partSize <= 0 || Math.ceil(file.size / partSize) !== totalParts) throw new Error("Dimensioni sessione non coerenti");
  onProgress?.(Math.round([...uploadedParts].reduce((sum, n) => sum + (Number.isInteger(n) && n > 0 && n <= totalParts ? Math.min(partSize, file.size - (n - 1) * partSize) : 0), 0) / file.size * 100));
  for (let part = 1; part <= totalParts; part++) {
    if (uploadedParts.has(part)) continue;
    await waitForConnection(onStatus);
    await waitIfPaused?.();

    onStatus?.(`Chunk ${part}/${totalParts}`);

    const start = (part - 1) * partSize;
    const end = Math.min(start + partSize, file.size);
    const chunk = file.slice(start, end);

    const uploadResp = await retryFetch(async () => {
      // Obtain a fresh signature after a prolonged offline period.
      const fresh = await fetch(`/api/clinic/imaging/multipart/part-url?uploadId=${encodeURIComponent(uploadId)}&partNumber=${part}&key=${encodeURIComponent(key)}`, { headers: await authHeaders() });
      if (!fresh.ok) return fresh;
      const signed = await safeJson(fresh);
      if (!signed?.url) throw new Error("URL storage non disponibile");
      return fetch(String(signed.url), { method: "PUT", body: chunk });
    }, 3, onStatus);

    const etag = uploadResp.headers.get("etag") || "";

    const markResp = await retryFetch(async () => fetch("/api/clinic/imaging/multipart/mark-part", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await authHeaders()) },
      body: JSON.stringify({
        uploadId,
        partNumber: part,
        etag,
      }),
    }), 3, onStatus);

    if (!markResp.ok) {
      throw new Error(`mark-part HTTP ${markResp.status}`);
    }

    uploadedParts.add(part);
    const percent = Math.round([...uploadedParts].reduce((sum, n) => sum + (Number.isInteger(n) && n > 0 && n <= totalParts ? Math.min(partSize, file.size - (n - 1) * partSize) : 0), 0) / file.size * 100);
    onProgress?.(percent);
  }

  await waitForConnection(onStatus);
  await waitIfPaused?.();
  onFinalizing?.();
  onStatus?.("Completing...");

  const completeHeaders = {
    "Content-Type": "application/json",
    ...(await authHeaders()),
  };

  const completeResp = await fetch("/api/clinic/imaging/multipart/complete", {
    method: "POST",
    headers: completeHeaders,
    body: JSON.stringify({
      uploadId,
      animalId,
      key,
    }),
  });

  const complete = await safeJson(completeResp);

  if (!completeResp.ok || !complete?.ok) {
    throw new Error(complete?.error || "Complete upload failed");
  }

  localStorage.removeItem(localKey);

  onStatus?.("Upload completato");

  return complete;
}