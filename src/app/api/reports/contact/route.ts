import { NextResponse } from "next/server";

// Legacy, unreferenced direct-email relay. Use the protected contact flow.
export async function POST() {
  return NextResponse.json({ error: "Usa il modulo di contatto protetto dell’annuncio." }, { status: 410 });
}
