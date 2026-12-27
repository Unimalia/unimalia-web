import type { Metadata } from "next";
import PageClient from "./PageClient";

export const metadata: Metadata = {
  title: "Animali smarriti",
  description: "Consulta le segnalazioni di animali smarriti e aiuta i proprietari a ritrovarli.",
  alternates: { canonical: "/smarrimenti" },
};

export default function Page() {
  return <PageClient />;
}
