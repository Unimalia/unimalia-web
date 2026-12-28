import {NextResponse} from "next/server";
import {createClient,supabaseAdmin} from "@/lib/supabase/server";
import {validPushEndpoint,PUSH_POLICY_VERSION,parsePushPreferences} from "@/lib/notifications/push-policy";
import {pushPublicKey,sendGenericPush} from "@/lib/notifications/web-push";
export const dynamic="force-dynamic";
export const runtime="nodejs";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
async function auth(){const client=await createClient();const {data,error}=await client.auth.getUser();return error?null:data.user;}
function sameOrigin(req:Request){const origin=req.headers.get("origin");return origin!==null&&origin===new URL(req.url).origin;}
export async function GET(){
 const user=await auth();const key=pushPublicKey();
 if(!user)return reply({enabled:false,authenticated:false});
 return reply({enabled:!!key,authenticated:true,publicKey:key,policyVersion:PUSH_POLICY_VERSION});
}
export async function POST(req:Request){
 if(!sameOrigin(req))return reply({error:"Richiesta non valida"},403);
 const user=await auth();if(!user)return reply({error:"Accedi per continuare"},401);
 if(!pushPublicKey())return reply({error:"Notifiche non disponibili"},503);
 if(Number(req.headers.get("content-length")||0)>4096)return reply({error:"Richiesta non valida"},400);
 const text=await req.text();if(text.length>4096)return reply({error:"Richiesta non valida"},400);
 let body;try{body=JSON.parse(text)}catch{return reply({error:"Richiesta non valida"},400);}
 if(!body||!validPushEndpoint(body.endpoint)||body.policyVersion!==PUSH_POLICY_VERSION||body.optIn!==true)return reply({error:"Consenso o dispositivo non valido"},400);
 const preferences=parsePushPreferences(body.preferences);
 if(!preferences)return reply({error:"Seleziona almeno un tipo di avviso e una provincia valida."},400);
 const admin=supabaseAdmin();
 // The database RPC serializes registration per user and never steals another user's endpoint.
 const {data,error}=await admin.rpc("register_web_push_device",{p_user_id:user.id,p_endpoint:body.endpoint,p_policy_version:PUSH_POLICY_VERSION,p_account_updates:preferences.accountUpdates,p_local_province:preferences.localProvince});
 if(error||data!==true)return reply({error:"Impossibile registrare il dispositivo. Riprova o rimuovi il vecchio collegamento."},409);
 return reply({ok:true});
}
export async function DELETE(req:Request){
 if(!sameOrigin(req))return reply({error:"Richiesta non valida"},403);
 const user=await auth();if(!user)return reply({error:"Accedi per continuare"},401);
 const text=await req.text();if(text.length>4096)return reply({error:"Richiesta non valida"},400);
 let body;try{body=JSON.parse(text)}catch{return reply({error:"Richiesta non valida"},400);}
 if(!body||!validPushEndpoint(body.endpoint))return reply({error:"Dispositivo non valido"},400);
 const {error}=await supabaseAdmin().from("web_push_devices").delete().eq("user_id",user.id).eq("endpoint",body.endpoint);
 return error?reply({error:"Non è stato possibile rimuovere il dispositivo"},500):reply({ok:true});
}
export async function PATCH(req:Request){
 if(!sameOrigin(req))return reply({error:"Richiesta non valida"},403);
 const user=await auth();if(!user)return reply({error:"Accedi per continuare"},401);
 if(!pushPublicKey())return reply({error:"Notifiche non disponibili"},503);
 const text=await req.text();if(text.length>4096)return reply({error:"Richiesta non valida"},400);
 let body;try{body=JSON.parse(text)}catch{return reply({error:"Richiesta non valida"},400);}
 if(!body||!validPushEndpoint(body.endpoint))return reply({error:"Dispositivo non valido"},400);
 const admin=supabaseAdmin();
 const {data,error}=await admin.rpc("claim_web_push_test",{p_user_id:user.id,p_endpoint:body.endpoint,p_policy_version:PUSH_POLICY_VERSION});
 if(error||data!==true)return reply({error:"Dispositivo non attivo o prova già richiesta di recente"},429);
 const result=await sendGenericPush(body.endpoint);
 if(result==="expired")await admin.from("web_push_devices").delete().eq("user_id",user.id).eq("endpoint",body.endpoint);
 return result==="accepted"?reply({ok:true}):reply({error:"Il servizio push non ha accettato la prova"},502);
}
