import type { Metadata } from "next";
import PageClient from "./PageClient";

export const metadata: Metadata = {
  title: "Lieti fine",
  description: "Scopri le storie degli animali ritrovati e ricongiunti con le loro famiglie.",
  alternates: { canonical: "/lieti-fine" },
};

export default function Page() {
  return <PageClient />;
}
