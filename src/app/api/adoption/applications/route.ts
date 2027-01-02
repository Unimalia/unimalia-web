import {NextResponse} from "next/server";
import {createClient,supabaseAdmin} from "@/lib/supabase/server";
import {isUuid} from "@/lib/server/validators";
import {adoptionRole,ADOPTION_STATUSES,normalizeAdoptionMessage,type AdoptionStatus} from "@/lib/adoptionWorkflow";
export const dynamic="force-dynamic";
export const runtime="nodejs";
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const enabled=()=>process.env.UNIMALIA_ADOPTION_APPLICATIONS_ENABLED==="true";
async function getIdentity(){
 const client=await createClient();
 const {data,error}=await client.auth.getUser();
 return !error&&data.user?.email_confirmed_at?data.user:null;
}
export async function GET(req:Request){
 if(!enabled())return reply({enabled:false});
 try{
 const user=await getIdentity();if(!user)return reply({enabled:true,error:"Accedi con un indirizzo email verificato."},401);
 const url=new URL(req.url);const role=adoptionRole(url.searchParams.get("role"));
 if(!role)return reply({error:"Richiesta non valida"},400);
 const admin=supabaseAdmin();
 if(role==="shelter"){
 const {data,error}=await admin.from("adoption_shelter_memberships").select("shelter_id").eq("user_id",user.id).is("revoked_at",null).limit(1);
 if(error)return reply({error:"Servizio non disponibile"},503);
 if(!data?.length)return reply({error:"Area riservata alle associazioni autorizzate."},403);
 }
 const applicationId=url.searchParams.get("applicationId");
 if(applicationId){
 if(!isUuid(applicationId))return reply({error:"Identificativo non valido"},400);
 const {data,error}=await admin.rpc("adoption_list_messages",{p_user:user.id,p_application:applicationId,p_role:role});
 if(error)return reply({error:"Conversazione non disponibile"},503);
 return reply({enabled:true,messages:data??[]});
 }
 const {data,error}=await admin.rpc("adoption_list_applications",{p_user:user.id,p_role:role});
 return error?reply({error:"Candidature non disponibili"},503):reply({enabled:true,applications:data??[]});
 }catch{return reply({error:"Servizio non disponibile"},503);}
}
export async function POST(req:Request){
 if(!enabled())return reply({error:"Candidature non ancora abilitate"},503);
 if(req.headers.get("origin")!==new URL(req.url).origin)return reply({error:"Richiesta non valida"},403);
 try{
 const user=await getIdentity();if(!user)return reply({error:"Accedi con un indirizzo email verificato."},401);
 if(Number(req.headers.get("content-length")||0)>4096)return reply({error:"Richiesta non valida"},400);
 const raw=await req.text();if(raw.length>4096)return reply({error:"Richiesta non valida"},400);
 let body;try{body=JSON.parse(raw)}catch{return reply({error:"Richiesta non valida"},400);}
 const role=adoptionRole(body?.role);if(!role)return reply({error:"Richiesta non valida"},400);
 const admin=supabaseAdmin();
 if(body.action==="apply"&&role==="applicant"&&typeof body.listingId==="string"&&isUuid(body.listingId)){
 const {data,error}=await admin.rpc("adoption_create_application",{p_user:user.id,p_listing:body.listingId});
 return error||!data?reply({error:"Candidatura non disponibile. Verifica l’annuncio o riprova più tardi."},409):reply({ok:true,id:data},201);
 }
 if(typeof body.applicationId!=="string"||!isUuid(body.applicationId))return reply({error:"Identificativo non valido"},400);
 if(body.action==="status"&&ADOPTION_STATUSES.includes(body.status as AdoptionStatus)){
 const {data,error}=await admin.rpc("adoption_update_application",{p_user:user.id,p_application:body.applicationId,p_role:role,p_status:body.status});
 return error||data!==true?reply({error:"Cambio di stato non consentito."},409):reply({ok:true});
 }
 if(body.action==="message"){
 const message=normalizeAdoptionMessage(body.message);if(!message)return reply({error:"Scrivi un messaggio da 2 a 1000 caratteri."},400);
 const {data,error}=await admin.rpc("adoption_send_message",{p_user:user.id,p_application:body.applicationId,p_role:role,p_body:message});
 return error||data!==true?reply({error:"Invio non disponibile. Verifica lo stato della candidatura o riprova più tardi."},409):reply({ok:true});
 }
 return reply({error:"Richiesta non valida"},400);
 }catch{return reply({error:"Servizio non disponibile"},503);}
}
