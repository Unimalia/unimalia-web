import { NextResponse } from "next/server";
import { createClient, supabaseAdmin } from "@/lib/supabase/server";
import { isUuid } from "@/lib/server/validators";
import { ownerHistoryPremiumActive, NON_CLINICAL_HISTORY_SCOPES, OWNER_HISTORY_VISIBILITY, HISTORY_TIMELINE_COLUMNS } from "@/lib/professionisti/historyAccess";

export const dynamic = "force-dynamic";
export async function GET(_req: Request, { params }: { params: Promise<{ animalId: string }> }) {
  const reply = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
  try {
    const { animalId } = await params;
    if (!isUuid(animalId)) return reply({ error: "Identificativo non valido" }, 400);
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return reply({ error: "Non autorizzato" }, 401);
    const admin = supabaseAdmin();
    const { data: animal, error: animalError } = await admin.from("animals")
      .select("id,premium_active,premium_expires_at")
      .eq("id", animalId).eq("owner_id", user.id).maybeSingle();
    if (animalError) return reply({ error: "Errore recupero scheda" }, 500);
    if (!animal) return reply({ error: "Scheda non disponibile" }, 404);
    if (!ownerHistoryPremiumActive(animal)) return reply({ error: "Funzione Premium", code: "PREMIUM_REQUIRED" }, 403);
    const { data, error } = await admin.from("animal_history_events")
      .select(HISTORY_TIMELINE_COLUMNS)
      .eq("animal_id", animalId)
      .in("visibility", [...OWNER_HISTORY_VISIBILITY])
      .in("source_scope", [...NON_CLINICAL_HISTORY_SCOPES])
      .neq("category", "clinica")
      .order("event_date", { ascending: false }).order("created_at", { ascending: false });
    if (error) return reply({ error: "Storia animale temporaneamente non disponibile" }, 500);
    return reply({ events: data ?? [] });
  } catch {
    return reply({ error: "Errore interno" }, 500);
  }
}
