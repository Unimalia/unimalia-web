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

export async function POST(req: Request, {params}: {params:Promise<{animalId:string}>}) {
 const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
 try{
  const {animalId}=await params;
  if(req.headers.get("origin")!==new URL(req.url).origin)return reply({error:"Richiesta non valida"},403);
  if(!isUuid(animalId))return reply({error:"Identificativo non valido"},400);
  const supabase=await createClient();
  const {data:{user},error:authError}=await supabase.auth.getUser();
  if(authError||!user)return reply({error:"Non autorizzato"},401);
  const admin=supabaseAdmin();
  const {data:animal,error:animalError}=await admin.from("animals").select("id,premium_active,premium_expires_at").eq("id",animalId).eq("owner_id",user.id).maybeSingle();
  if(animalError)return reply({error:"Errore recupero scheda"},500);
  if(!animal)return reply({error:"Scheda non disponibile"},404);
  if(!ownerHistoryPremiumActive(animal))return reply({error:"Funzione Premium"},403);
  const raw=await req.text();if(raw.length>12000)return reply({error:"Dati troppo lunghi"},400);
  const body=JSON.parse(raw);
  if(!body||typeof body.title!=="string"||!body.title.trim()||body.title.trim().length>120||typeof body.description!=="string"||body.description.length>2000)return reply({error:"Dati non validi"},400);
  const reminder=body.reminderAt===null?null:typeof body.reminderAt==="string"&&Number.isFinite(Date.parse(body.reminderAt))?new Date(body.reminderAt).toISOString():undefined;
  if(reminder===undefined||(reminder!==null&&Date.parse(reminder)<=Date.now()))return reply({error:"Scegli una data futura valida"},400);
  const {data,error}=await admin.from("animal_history_events").insert({animal_id:animalId,author_type:"owner",author_user_id:user.id,author_name_snapshot:null,professional_organization_id:null,professional_category:null,source_scope:reminder?"owner_reminder":"owner_note",category:"owner",event_type:reminder?"reminder":"note",title:body.title.trim(),description:body.description.trim()||null,event_date:reminder||new Date().toISOString(),next_action_date:reminder,status:reminder?"planned":"completed",visibility:"owner",meta:{}}).select(HISTORY_TIMELINE_COLUMNS).single();
  if(error||!data)return reply({error:"Salvataggio non riuscito"},500);
  return reply({event:data},201);
 }catch{return reply({error:"Richiesta non valida o servizio non disponibile"},400);}
}
