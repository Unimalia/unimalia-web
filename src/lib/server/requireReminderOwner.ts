import { createServerSupabaseClient } from "@/lib/supabase/server";

// Standalone owner reminders are separate from clinician-authored events.
// Use the authenticated user's client throughout; never bypass RLS.
export async function reminderSession() {
  const supabase = await createServerSupabaseClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  return error || !user ? null : { supabase, userId: user.id };
}

export async function ownsReminderAnimal(
  session: NonNullable<Awaited<ReturnType<typeof reminderSession>>>,
  animalId: string
) {
  const { data, error } = await session.supabase
    .from("animals")
    .select("id")
    .eq("id", animalId)
    .eq("owner_id", session.userId)
    .maybeSingle();
  return !error && data?.id === animalId;
}
