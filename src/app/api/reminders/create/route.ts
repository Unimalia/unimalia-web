// src/app/api/reminders/create/route.ts
import { NextResponse } from "next/server";
import { reminderSession, ownsReminderAnimal } from "@/lib/server/requireReminderOwner";
import { isUuid } from "@/lib/server/validators";

export const dynamic = "force-dynamic";

type CreateReminderBody = {
  animalId?: string;
  animal_id?: string;
  type?: string;
  title?: string | null;
  due_date?: string | null;
  dueDate?: string | null;
  status?: string;
};

type AnimalReminderRow = {
  id: string;
  animal_id: string;
  type: string | null;
  title: string | null;
  due_date: string | null;
  status: string | null;
  created_at?: string;
};

export async function POST(req: Request) {
  try {
    const session = await reminderSession();
    if (!session) return NextResponse.json({ error: "Non autorizzato" }, { status: 401 });
    const body = (await req.json().catch(() => ({}))) as CreateReminderBody;
    const animalId = String(body?.animalId || body?.animal_id || "").trim();

    if (!isUuid(animalId)) {
      return NextResponse.json({ error: "animalId non valido" }, { status: 400 });
    }

    if (!await ownsReminderAnimal(session, animalId)) {
      return NextResponse.json({ error: "Accesso negato" }, { status: 403 });
    }
    const db = session.supabase;

    const payload = {
      animal_id: animalId,
      type: body?.type ?? "generic",
      title: body?.title ?? null,
      due_date: body?.due_date ?? body?.dueDate ?? null,
      status: body?.status ?? "active",
    };

    const { data, error } = await db
      .from("animal_reminders")
      .insert(payload)
      .select("*")
      .single<AnimalReminderRow>();

    if (error) {
      return NextResponse.json({ error: "Operazione promemoria non riuscita" }, { status: 400 });
    }

    return NextResponse.json({ ok: true, reminder: data }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Errore server" },
      { status: 500 }
    );
  }
}