import type { Metadata } from "next";
import PageClient from "./PageClient";

export const metadata: Metadata = {
  title: "Animali ritrovati e avvistati",
  description: "Consulta le segnalazioni di animali trovati e avvistati e contribuisci al ricongiungimento.",
  alternates: { canonical: "/trovati" },
};

export default function Page() {
  return <PageClient />;
}
