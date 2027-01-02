// src/app/api/reminders/cancel/route.ts
import { NextResponse } from "next/server";
import { reminderSession, ownsReminderAnimal } from "@/lib/server/requireReminderOwner";
import { isUuid } from "@/lib/server/validators";

type CancelReminderBody = {
  id?: string;
};

export async function POST(req: Request) {
  try {
    const session = await reminderSession();
    if (!session) return NextResponse.json({ error: "Non autorizzato" }, { status: 401 });
    const body = (await req.json().catch(() => ({}))) as CancelReminderBody;
    const id = String(body?.id || "").trim();

    if (!isUuid(id)) {
      return NextResponse.json({ error: "ID non valido" }, { status: 400 });
    }

    const db = session.supabase;
    const { data: reminder, error: lookupError } = await db
      .from("animal_reminders")
      .select("animal_id")
      .eq("id", id)
      .maybeSingle();
    if (lookupError || !reminder || !await ownsReminderAnimal(session, reminder.animal_id)) {
      return NextResponse.json({ error: "Accesso negato" }, { status: 403 });
    }

    const { data: cancelled, error } = await db
      .from("animal_reminders")
      .update({ status: "cancelled" })
      .eq("id", id)
      .eq("animal_id", reminder.animal_id)
      .select("id")
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: "Operazione promemoria non riuscita" }, { status: 400 });
    }

    if (cancelled?.id !== id) {
      return NextResponse.json({ error: "Accesso negato" }, { status: 403 });
    }
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Errore server" },
      { status: 500 }
    );
  }
}