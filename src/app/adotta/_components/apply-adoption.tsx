"use client";
import {useState} from "react";
import Link from "next/link";
export function ApplyAdoption({listingId}:{listingId:string}){
 const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");const [done,setDone]=useState(false);const [login,setLogin]=useState(false);
 async function apply(){setBusy(true);setMessage("");try{
 const res=await fetch("/api/adoption/applications",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"apply",role:"applicant",listingId})});const body=await res.json();
 if(res.status===401){setLogin(true);setMessage("Accedi con un indirizzo email verificato per inviare la candidatura.");return;}
 if(!res.ok)throw new Error(body.error||"Invio non riuscito.");
 setDone(true);setMessage("Candidatura registrata. Segui gli aggiornamenti nella tua area adottanti.");
 }catch(e){setMessage(e instanceof Error?e.message:"Invio non riuscito.")}finally{setBusy(false)}}
 return <div className="w-full rounded-xl border p-4 space-y-3"><p className="text-sm">La candidatura è gratuita e non comporta il trasferimento di proprietà. L’associazione valuterà la richiesta nella sua area riservata.</p>{!done&&!login&&<button type="button" disabled={busy} onClick={apply} className="rounded-full bg-[#30486f] px-5 py-3 text-white font-semibold disabled:opacity-50">{busy?"Invio…":"Invia candidatura"}</button>}<p role="status" className="text-sm">{message}</p>{login&&<Link className="underline font-semibold" href={"/login?next="+encodeURIComponent("/adotta/"+listingId)}>Accedi</Link>}{done&&<Link className="underline font-semibold" href="/adotta/percorso">Apri le mie candidature</Link>}</div>
}
