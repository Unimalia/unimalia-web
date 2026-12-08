import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { getBearerToken } from "@/lib/server/bearer";
import { requireOwnerOrGrant } from "@/lib/server/requireOwnerOrGrant";
import { supabaseAdmin } from "@/lib/supabase/server";
import { createSignedUploadUrl } from "@/lib/storage";

type SignBody = {
  sessionId?: unknown;
  partNumber?: unknown;
};

type ImagingUploadSessionRow = {
  animal_id: string | null;
  created_by_user_id: string | null;
  storage_key: string | null;
  status: string | null;
  total_parts: number | null;
};

export async function POST(req: Request) {
  const token = getBearerToken(req);

  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseAnon) {
      return NextResponse.json({ error: "Sign error" }, { status: 500 });
    }

    const supabase = createClient(supabaseUrl, supabaseAnon, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: userData, error: userError } = await supabase.auth.getUser(token);
    const user = userData?.user;

    if (userError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body: SignBody | null = await req.json().catch(() => null);
    const sessionId = typeof body?.sessionId === "string" ? body.sessionId.trim() : "";
    const partNumber = body?.partNumber;

    if (
      !sessionId ||
      typeof partNumber !== "number" ||
      !Number.isSafeInteger(partNumber) ||
      partNumber < 1
    ) {
      return NextResponse.json({ error: "Invalid params" }, { status: 400 });
    }

    const { data: session, error: sessionError } = await supabaseAdmin()
      .from("clinic_imaging_upload_sessions")
      .select("animal_id, created_by_user_id, storage_key, status, total_parts")
      .eq("id", sessionId)
      .maybeSingle<ImagingUploadSessionRow>();

    if (sessionError) {
      return NextResponse.json({ error: "Sign error" }, { status: 500 });
    }

    if (!session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    if (session.created_by_user_id !== user.id || !session.animal_id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const grant = await requireOwnerOrGrant(supabase, user.id, session.animal_id, "upload");

    if (!grant.ok) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (
      !session.storage_key ||
      (session.status !== "initiated" && session.status !== "uploading") ||
      session.total_parts === null ||
      !Number.isSafeInteger(session.total_parts) ||
      partNumber > session.total_parts
    ) {
      return NextResponse.json({ error: "Invalid upload session or part" }, { status: 400 });
    }

    const path = `${session.storage_key}.part${partNumber}`;
    const signed = await createSignedUploadUrl({
      path,
      contentType: "application/octet-stream",
      expiresInSeconds: 60 * 15,
    });

    return NextResponse.json({
      ok: true,
      data: {
        url: signed.url,
        path,
      },
    });
  } catch {
    return NextResponse.json({ error: "Sign error" }, { status: 500 });
  }
}
