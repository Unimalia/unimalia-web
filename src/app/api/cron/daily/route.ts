import { createClient } from "@supabase/supabase-js";
import { resend, EMAIL_FROM_NO_REPLY } from "@/lib/email/resend";
import { isNonPublicDeployment } from "@/lib/seo/deployment";
import { notifyOwnerDevice, pushPublicKey } from "@/lib/notifications/web-push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getSupabaseAdmin() {
  const supabaseUrl =
    process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;

  if (!supabaseUrl) {
    throw new Error("Missing SUPABASE_URL or NEXT_PUBLIC_SUPABASE_URL");
  }

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) {
    throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");
  }

  return createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  });
}

function isAuthorized(req: Request) {
  const expected = process.env.CRON_SECRET;
  if (!expected) return false;

  const got = req.headers.get("x-cron-secret");
  return got === expected;
}

function utcTodayISODate() {
  const d = new Date();
  return d.toISOString().slice(0, 10);
}

function isoDateFromUTC(d: Date) {
  return d.toISOString().slice(0, 10);
}

type ReminderRow = {
  id: string;
  animal_id: string;
  title: string;
  kind: "vaccine" | "visit" | "exam" | "other";
  due_date: string;
  remind_days_before: number;
  recipient_email: string;
  status: "scheduled" | "sent" | "cancelled";
};

export async function POST(req: Request) {
  try {
    if (req.method !== "POST") {
      return new Response("Method Not Allowed", { status: 405 });
    }

    if (!isAuthorized(req)) {
      return new Response("Unauthorized", { status: 401 });
    }

    if (isNonPublicDeployment()) {
      return new Response("Email dispatch disabled in non-public deployments", { status: 403 });
    }

    const supabase = getSupabaseAdmin();
    const todayISO = utcTodayISODate();

    const { data: reminders, error: rErr } = await supabase
      .from("animal_reminders")
      .select("id,animal_id,title,kind,due_date,remind_days_before,recipient_email,status")
      .eq("status", "scheduled");

    if (rErr) throw new Error(rErr.message);

    let animalSent = 0;
    let animalSkipped = 0;
    let animalFailed = 0;
    let animalUnconfirmed = 0;

    for (const r of (reminders ?? []) as ReminderRow[]) {
      let accepted = false;
      try {
        const due = new Date(`${r.due_date}T00:00:00.000Z`);
        const daysBefore =
          typeof r.remind_days_before === "number" ? r.remind_days_before : 7;
        const sendAt = new Date(due.getTime() - daysBefore * 86400000);
        const sendISO = isoDateFromUTC(sendAt);

        if (sendISO !== todayISO) {
          animalSkipped++;
          continue;
        }

        const delivery = await resend.emails.send({
          from: EMAIL_FROM_NO_REPLY,
          to: r.recipient_email,
          subject: `Promemoria: ${r.title}`,
          // Plain text does not interpret reminder titles as markup.
          text: `${r.title} - ${r.due_date}`,
        }, { idempotencyKey: `animal-reminder/${r.id}/${sendISO}` });

        if (delivery.error || !delivery.data?.id) {
          animalFailed++;
          continue;
        }
        accepted = true;

        const { data: updated, error: updateError } = await supabase
          .from("animal_reminders")
          .update({ status: "sent", last_sent_at: new Date().toISOString() })
          .eq("id", r.id)
          .eq("status", "scheduled")
          .select("id")
          .maybeSingle();

        if (updateError || updated?.id !== r.id) {
          animalUnconfirmed++;
          continue;
        }

        animalSent++;
        // Only notify the current owner when the reminder's email recipient is that owner.
        if(pushPublicKey()){
          try{
            const {data:animal,error:animalError}=await supabase.from("animals").select("owner_id").eq("id",r.animal_id).maybeSingle();
            if(!animalError&&animal?.owner_id){
              const {data:auth,error:authError}=await supabase.auth.admin.getUserById(animal.owner_id);
              if(!authError&&auth.user?.email_confirmed_at&&auth.user.email?.trim().toLowerCase()===r.recipient_email.trim().toLowerCase())await notifyOwnerDevice(animal.owner_id);
            }
          }catch{/* push never changes the email result */}
        }
      } catch {
        if (accepted) animalUnconfirmed++;
        else animalFailed++;
        continue;
      }
    }

    const ok = animalFailed === 0 && animalUnconfirmed === 0;
    return Response.json({
      ok,
      today: todayISO,
      animalSent,
      animalSkipped,
      animalFailed,
      animalUnconfirmed,
    }, { status: ok ? 200 : 502 });
  } catch {
    return new Response("Cron error", { status: 500 });
  }
}
