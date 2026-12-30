import type {Metadata} from "next";
import Link from "next/link";
import {ApplicationPanel} from "../_components/application-panel";
export const metadata:Metadata={title:"Area associazioni",robots:{index:false,follow:true}};
export default function Page(){return <div className="mx-auto max-w-4xl space-y-5"><section className="rounded-3xl bg-[#30486f] p-7 text-white"><h1 className="text-3xl font-semibold">Area associazioni</h1><p className="mt-3">Gestisci le candidature per gli animali della tua associazione. L’accesso è riservato ai membri verificati e autorizzati.</p></section><ApplicationPanel role="shelter"/><Link className="underline" href="/adotta">Torna alle adozioni</Link></div>}
