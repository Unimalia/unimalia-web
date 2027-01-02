import "server-only";
import {createPrivateKey, createPublicKey, sign} from "node:crypto";
import {supabaseAdmin} from "@/lib/supabase/server";
import {validPushEndpoint,PUSH_POLICY_VERSION} from "./push-policy";
const encode=(value:unknown)=>Buffer.from(JSON.stringify(value)).toString("base64url");
function config(){
 if(process.env.UNIMALIA_WEB_PUSH_ENABLED!=="true")return null;
 const publicKey=process.env.UNIMALIA_VAPID_PUBLIC_KEY, pem=process.env.UNIMALIA_VAPID_PRIVATE_KEY_PEM, subject=process.env.UNIMALIA_VAPID_SUBJECT;
 if(!publicKey||!pem||!subject||!/^mailto:[^\s@]+@[^\s@]+$/.test(subject))return null;
 try{
  const privateKey=createPrivateKey(pem.replace(/\\n/g,"\n"));
  const jwk=createPublicKey(privateKey).export({format:"jwk"});
  if(jwk.crv!=="P-256"||!jwk.x||!jwk.y)return null;
  const derived=Buffer.concat([Buffer.from([4]),Buffer.from(jwk.x,"base64url"),Buffer.from(jwk.y,"base64url")]).toString("base64url");
  if(derived!==publicKey)return null;
  return {privateKey,publicKey,subject};
 }catch{return null}
}
export function pushPublicKey(){return config()?.publicKey??null;}
export async function sendGenericPush(endpoint:string){
 const cfg=config();if(!cfg||!validPushEndpoint(endpoint))return "disabled" as const;
 const aud=new URL(endpoint).origin;
 const body=encode({aud,exp:Math.floor(Date.now()/1000)+300,sub:cfg.subject});
 const input=encode({alg:"ES256",typ:"JWT"})+"."+body;
 const signature=sign("sha256",Buffer.from(input),{key:cfg.privateKey,dsaEncoding:"ieee-p1363"}).toString("base64url");
 try{
 const response=await fetch(endpoint,{method:"POST",headers:{Authorization:"vapid t="+input+"."+signature+", k="+cfg.publicKey,TTL:"60",Urgency:"normal",Topic:"unimalia-update"},redirect:"error",signal:AbortSignal.timeout(2500),cache:"no-store"});
 if(response.status===404||response.status===410)return "expired" as const;
 return response.ok?"accepted" as const:"failed" as const;
 }catch{return "failed" as const}
}
export async function notifyOwnerDevice(ownerId:string){
 if(!config())return;
 const admin=supabaseAdmin();
 const {data,error}=await admin.from("web_push_devices").select("endpoint").eq("user_id",ownerId).eq("account_updates",true).eq("policy_version",PUSH_POLICY_VERSION).gt("expires_at",new Date().toISOString()).limit(5);
 if(error||!data)return;
 await Promise.all(data.map(async ({endpoint})=>{if(await sendGenericPush(endpoint)==="expired")await admin.from("web_push_devices").delete().eq("user_id",ownerId).eq("endpoint",endpoint);}));
}

export async function dispatchLocalPushDigest(){
 if(!config())return {claimed:0,accepted:0,failed:0,expired:0};
 const admin=supabaseAdmin();
 const {data,error}=await admin.rpc("claim_web_push_local_digest",{p_policy_version:PUSH_POLICY_VERSION,p_limit:30});
 if(error)throw new Error("Local digest claim failed");
 const rows=(data??[]) as {endpoint:string;user_id:string;local_province:string;consented_at:string}[];
 const result={claimed:rows.length,accepted:0,failed:0,expired:0};
 for(let i=0;i<rows.length;i+=5){
   await Promise.all(rows.slice(i,i+5).map(async row=>{
     // A preference change/revocation between claim and send must be respected.
     const {data:active,error:readError}=await admin.from("web_push_devices").select("endpoint").eq("endpoint",row.endpoint).eq("user_id",row.user_id).eq("policy_version",PUSH_POLICY_VERSION).eq("local_province",row.local_province).eq("consented_at",row.consented_at).gt("expires_at",new Date().toISOString()).maybeSingle();
     if(readError||!active){result.failed++;return;}
     const status=await sendGenericPush(row.endpoint);
     if(status==="expired"){result.expired++;await admin.from("web_push_devices").delete().eq("user_id",row.user_id).eq("endpoint",row.endpoint);}
     else if(status==="accepted")result.accepted++;
     else result.failed++;
   }));
 }
 return result;
}
