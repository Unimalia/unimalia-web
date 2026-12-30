"use client";
import { useState } from "react";
import Link from "next/link";
import {useInstallApp} from "@/_components/InstallAppProvider";
export function InstallGuide(){
 const {installed,prompt,clear}=useInstallApp();
 const [message,setMessage]=useState("");
 const install=async()=>{if(!prompt)return;try{await prompt.prompt();const choice=await prompt.userChoice;setMessage(choice.outcome==="accepted"?"Installazione richiesta al dispositivo.":"Puoi installarla in qualsiasi momento.");}catch{setMessage("Usa le istruzioni del tuo dispositivo.");}finally{clear();}};
 return <div className="mx-auto max-w-3xl space-y-5">
 <section className="rounded-3xl bg-[#30486f] p-7 text-white"><h1 className="text-3xl font-semibold">UNIMALIA, sempre con te</h1><p className="mt-3 text-white/90">Aggiungi gratuitamente la web app al telefono. Aprila dalla schermata Home, senza cercare ogni volta il sito e senza scaricare un’app dallo store.</p>
 {installed?<p className="mt-5 font-semibold">Stai usando UNIMALIA come web app.</p>:prompt?<button onClick={install} className="mt-5 rounded-full bg-white px-5 py-3 font-semibold text-[#30486f]">Installa UNIMALIA</button>:null}
 <p role="status" className="mt-2 text-sm">{message}</p></section>
 {!installed&&<div className="grid gap-4 sm:grid-cols-2"><section className="rounded-2xl border bg-white p-5"><h2 className="font-semibold text-lg">iPhone e iPad</h2><ol className="mt-3 list-decimal space-y-2 pl-5 text-sm"><li>Apri unimalia.it in Safari.</li><li>Tocca Condividi.</li><li>Scegli Aggiungi alla schermata Home e conferma.</li><li>Apri UNIMALIA dalla nuova icona.</li></ol></section><section className="rounded-2xl border bg-white p-5"><h2 className="font-semibold text-lg">Android</h2><ol className="mt-3 list-decimal space-y-2 pl-5 text-sm"><li>Apri unimalia.it in Chrome.</li><li>Apri il menu con i tre puntini.</li><li>Scegli Installa app o Aggiungi a schermata Home.</li><li>Conferma e apri la nuova icona.</li></ol></section></div>}
 <section className="rounded-2xl border bg-white p-5"><h2 className="font-semibold text-lg">Notifiche sul telefono</h2><p className="mt-2 text-sm">Sono facoltative e separate dall’installazione. Su iPhone e iPad serve una web app aggiunta alla Home e una versione compatibile del sistema (da iOS/iPadOS 16.4). Puoi gestirle o revocarle quando vuoi.</p><Link className="mt-4 inline-block font-semibold text-[#30486f] underline" href="/app/notifiche">Gestisci notifiche</Link></section>
 <Link href="/" className="text-sm font-semibold text-[#30486f]">Torna a UNIMALIA</Link></div>;
}
