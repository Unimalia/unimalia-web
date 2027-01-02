// src/app/api/reminders/list/route.ts
import { NextResponse } from "next/server";
import { reminderSession, ownsReminderAnimal } from "@/lib/server/requireReminderOwner";
import { isUuid } from "@/lib/server/validators";

export const dynamic = "force-dynamic";

type ListRemindersBody = {
  animalId?: string;
  animal_id?: string;
};

type AnimalReminderRow = {
  id: string;
  animal_id: string;
  type: string | null;
  title: string | null;
  due_date: string | null;
  status: string | null;
  created_at: string | null;
};

export async function POST(req: Request) {
  try {
    const session = await reminderSession();
    if (!session) return NextResponse.json({ error: "Non autorizzato" }, { status: 401 });
    const body = (await req.json().catch(() => ({}))) as ListRemindersBody;
    const animalId = String(body?.animalId || body?.animal_id || "").trim();

    if (!isUuid(animalId)) {
      return NextResponse.json({ error: "animalId non valido" }, { status: 400 });
    }

    if (!await ownsReminderAnimal(session, animalId)) {
      return NextResponse.json({ error: "Accesso negato" }, { status: 403 });
    }
    const db = session.supabase;

    const { data, error } = await db
      .from("animal_reminders")
      .select("id, animal_id, type, title, due_date, status, created_at")
      .eq("animal_id", animalId)
      .neq("status", "cancelled")
      .order("due_date", { ascending: true })
      .returns<AnimalReminderRow[]>();

    if (error) {
      return NextResponse.json({ error: "Operazione promemoria non riuscita" }, { status: 400 });
    }

    return NextResponse.json({ ok: true, reminders: data ?? [] }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Errore server" },
      { status: 500 }
    );
  }
}