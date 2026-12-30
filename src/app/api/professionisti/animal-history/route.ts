import { NextRequest, NextResponse } from "next/server";
import { createClient, supabaseAdmin } from "@/lib/supabase/server";
import { getProfessionalOrgId } from "@/lib/professionisti/org";
import {
  parseProfessionalHistoryCreateInput,
} from "@/lib/professionisti/history";
import { hasTrustedProfessionalRole } from "@/lib/authRoles";
import { historyGrantAllows, NON_CLINICAL_HISTORY_SCOPES, PROFESSIONAL_HISTORY_VISIBILITY, HISTORY_TIMELINE_COLUMNS, type HistoryGrant } from "@/lib/professionisti/historyAccess";
import { isUuid } from "@/lib/server/validators";

type ProfessionalRow = {
  id: string;
  owner_id: string;
  display_name?: string | null;
  category?: string | null;
};

async function getProfessionalSnapshot(userId: string) {
  const admin = supabaseAdmin();

  const result = await admin
    .from("professionals")
    .select("id, owner_id, display_name, category")
    .eq("owner_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle<ProfessionalRow>();

  if (result.error) {
    throw result.error;
  }

  return {
    professionalId: result.data?.id ?? null,
    displayName: result.data?.display_name ?? null,
    category: result.data?.category ?? null,
  };
}

async function resolveHistoryPermissions(userId: string, animalId: string) {
  const organizationId = await getProfessionalOrgId(userId);
  if (!organizationId) return null;
  const admin = supabaseAdmin();
  const result = await admin.from("animal_access_grants")
    .select("status,valid_from,valid_to,revoked_at,scope_read,scope_write")
    .eq("animal_id", animalId)
    .eq("grantee_type", "organization")
    .eq("grantee_id", organizationId)
    .is("revoked_at", null)
    .returns<HistoryGrant[]>();
  if (result.error) throw result.error;
  const grants = result.data ?? [];
  const now = Date.now();
  return { organizationId, canRead: grants.some(g => historyGrantAllows(g, "read", now)), canWrite: grants.some(g => historyGrantAllows(g, "write", now)) };
}

const privateHeaders = { "Cache-Control": "private, no-store" };

export async function GET(req: NextRequest) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Non autorizzato" }, { status: 401 });
    }
    if (!hasTrustedProfessionalRole(user)) {
      return NextResponse.json({ error: "Accesso negato" }, { status: 403 });
    }

    const admin = supabaseAdmin();

    const animalId = (req.nextUrl.searchParams.get("animalId") || "").trim();

    if (!animalId) {
      return NextResponse.json({ error: "animalId mancante" }, { status: 400 });
    }

    if (!isUuid(animalId)) {
      return NextResponse.json({ error: "animalId non valido" }, { status: 400 });
    }

    const access = await resolveHistoryPermissions(user.id, animalId);
    if (!access?.canRead) {
      return NextResponse.json({ error: "Accesso in lettura non autorizzato" }, { status: 403 });
    }

    const result = await admin
      .from("animal_history_events")
      .select(HISTORY_TIMELINE_COLUMNS)
      .eq("animal_id", animalId)
      .in("visibility", [...PROFESSIONAL_HISTORY_VISIBILITY])
      .in("source_scope", [...NON_CLINICAL_HISTORY_SCOPES])
      .neq("category", "clinica")
      .order("event_date", { ascending: false })
      .order("created_at", { ascending: false });

    if (result.error) {
      return NextResponse.json(
        { error: "Errore caricamento storia animale" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      events: result.data ?? [],
      canWrite: access.canWrite,
    }, { headers: privateHeaders });
  } catch {
    return NextResponse.json(
      { error: "Errore interno" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Non autorizzato" }, { status: 401 });
    }
    if (!hasTrustedProfessionalRole(user)) {
      return NextResponse.json({ error: "Accesso negato" }, { status: 403 });
    }

    const admin = supabaseAdmin();

    const body = await req.json().catch(() => null);

    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Body non valido" }, { status: 400 });
    }

    let input: ReturnType<typeof parseProfessionalHistoryCreateInput>;
    try { input = parseProfessionalHistoryCreateInput(body); }
    catch { return NextResponse.json({ error: "Dati evento non validi" }, { status: 400 }); }

    if (!isUuid(input.animalId)) {
      return NextResponse.json({ error: "animalId non valido" }, { status: 400 });
    }

    const access = await resolveHistoryPermissions(user.id, input.animalId);
    if (!access?.canWrite) {
      return NextResponse.json({ error: "Accesso in scrittura non autorizzato" }, { status: 403 });
    }
    const organizationId = access.organizationId;

    const professionalSnapshot = await getProfessionalSnapshot(user.id);

    const insertPayload = {
      animal_id: input.animalId,
      author_type: "professional",
      author_user_id: user.id,
      author_name_snapshot: professionalSnapshot.displayName,
      professional_organization_id: organizationId,
      professional_category: professionalSnapshot.category,
      source_scope: input.sourceScope,
      category: input.category,
      event_type: input.eventType,
      title: input.title,
      description: input.description,
      event_date: input.eventDate,
      next_action_date: input.nextActionDate,
      status: input.status,
      visibility: input.visibility,
      meta: {},
    };

    const created = await admin
      .from("animal_history_events")
      .insert(insertPayload)
      .select(HISTORY_TIMELINE_COLUMNS)
      .single();

    if (created.error || !created.data) {
      return NextResponse.json(
        { error: "Errore creazione evento storia animale" },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        event: created.data,
      },
      { status: 201, headers: privateHeaders }
    );
  } catch {
    return NextResponse.json(
      { error: "Errore interno" },
      { status: 500 }
    );
  }
}
