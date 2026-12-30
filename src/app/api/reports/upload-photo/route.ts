import "server-only";
import { NextResponse } from "next/server";
import crypto from "crypto";
import sharp from "sharp";
import { supabaseAdmin } from "@/lib/supabase/server";
import { verifyChallenge, TURNSTILE_ACTIONS } from "@/lib/security/turnstile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BUCKET = "animal-photos";
const MAX_FILE_SIZE_BYTES = 8 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

export async function POST(req: Request) {
  try {
    const size = Number(req.headers.get("content-length"));
    if (size > MAX_FILE_SIZE_BYTES + 256 * 1024) {
      return NextResponse.json({ error: "File troppo grande." }, { status: 413 });
    }
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File) || !ALLOWED_MIME_TYPES.has(file.type.toLowerCase())) {
      return NextResponse.json({ error: "Formato non valido. Usa JPG, PNG, WEBP o GIF." }, { status: 400 });
    }
    if (!file.size || file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json({ error: "File troppo grande (max 8 MB)." }, { status: 413 });
    }
    // A separate challenge is mandatory; the publication challenge is single-use.
    if (!await verifyChallenge(form.get("turnstileToken"), TURNSTILE_ACTIONS.photo, req.url, process.env.TURNSTILE_SECRET_KEY)) {
      return NextResponse.json({ error: "Completa nuovamente il controllo di sicurezza della foto." }, { status: 403 });
    }
    let image: Buffer;
    try {
      // Decode actual image, limit decompression, remove EXIF/GPS and trailing
      // payloads. Static WEBP output also safely normalizes animated GIFs.
      const decoder = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 25_000_000, animated: false });
      const metadata = await decoder.metadata();
      if (!["jpeg", "png", "webp", "gif"].includes(metadata.format || "")) {
        return NextResponse.json({ error: "Formato immagine non valido." }, { status: 400 });
      }
      image = await decoder.rotate().resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 85 }).toBuffer();
    } catch {
      return NextResponse.json({ error: "Immagine non valida o troppo grande." }, { status: 400 });
    }
    const admin = supabaseAdmin();
    const path = `reports/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.webp`;
    const { error } = await admin.storage.from(BUCKET).upload(path, image, {
      upsert: false, contentType: "image/webp", cacheControl: "3600",
    });
    if (error) return NextResponse.json({ error: "Caricamento non riuscito." }, { status: 500 });
    const { data } = admin.storage.from(BUCKET).getPublicUrl(path);
    if (!data.publicUrl) return NextResponse.json({ error: "Caricamento non riuscito." }, { status: 500 });
    return NextResponse.json({ publicUrl: data.publicUrl });
  } catch {
    return NextResponse.json({ error: "Caricamento non riuscito." }, { status: 500 });
  }
}
