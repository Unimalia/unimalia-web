import type { Metadata } from "next";
import PageClient from "./PageClient";

export const metadata: Metadata = {
  title: "Servizi e professionisti per animali",
  description: "Cerca professionisti e servizi del settore animale per località e categoria.",
  alternates: { canonical: "/servizi" },
};

export default function Page() {
  return <PageClient />;
}
