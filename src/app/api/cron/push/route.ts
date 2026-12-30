import {timingSafeEqual} from "node:crypto";
import {supabaseAdmin} from "@/lib/supabase/server";
import {dispatchLocalPushDigest,pushPublicKey} from "@/lib/notifications/web-push";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;
function authorized(req:Request){const expected=process.env.CRON_SECRET;const got=req.headers.get("x-cron-secret");if(!expected||!got)return false;const a=Buffer.from(expected),b=Buffer.from(got);return a.length===b.length&&timingSafeEqual(a,b);}
export async function POST(req:Request){
 if(!authorized(req))return new Response("Unauthorized",{status:401});
 if(!pushPublicKey())return Response.json({enabled:false});
 try{
   const {error}=await supabaseAdmin().from("web_push_devices").delete().lte("expires_at",new Date().toISOString());
   if(error)throw new Error("Device cleanup failed");
   return Response.json({ok:true,...await dispatchLocalPushDigest()},{headers:{"Cache-Control":"no-store"}});
 }catch{return Response.json({error:"Push task failed"},{status:500});}
}
