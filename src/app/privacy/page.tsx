import type { Metadata } from "next";
import PageClient from "./PageClient";

export const metadata: Metadata = {
  title: "Privacy",
  description: "Informativa sulla privacy di UNIMALIA.",
  alternates: { canonical: "/privacy" },
};

export default function Page() {
  return <PageClient />;
}
