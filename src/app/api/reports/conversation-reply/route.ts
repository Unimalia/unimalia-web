import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { resend, EMAIL_FROM_MESSAGES, getBaseUrl } from "@/lib/email/resend";
import { findProtectedConversation, isConversationToken } from "@/lib/security/protected-conversation";
import { verifyChallenge, TURNSTILE_ACTIONS } from "@/lib/security/turnstile";
import { protectedConversationEmail } from "@/lib/email/templates";

type ConversationReplyBody = {
  token?: string;
  message?: string;
  website?: string;
  turnstileToken?: string;
};

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as ConversationReplyBody;

    const token = typeof body?.token === "string" ? body.token.trim() : "";
    const message = typeof body?.message === "string" ? body.message.trim() : "";
    const website = typeof body?.website === "string" ? body.website.trim() : "";

    if (website) {
      return NextResponse.json({ error: "Invio non valido" }, { status: 400 });
    }

    if (!isConversationToken(token) || !message) {
      return NextResponse.json({ error: "Dati mancanti." }, { status: 400 });
    }

    if (message.length < 3 || message.length > 4000) {
      return NextResponse.json({ error: "Il messaggio deve contenere da 3 a 4000 caratteri." }, { status: 400 });
    }

    if (!await verifyChallenge(body.turnstileToken, TURNSTILE_ACTIONS.reply, req.url, process.env.TURNSTILE_SECRET_KEY)) {
      return NextResponse.json({ error: "Completa nuovamente il controllo di sicurezza." }, { status: 403 });
    }

    const admin = supabaseAdmin();
    const match = await findProtectedConversation(admin, token);

    if (!match) {
      return NextResponse.json({ error: "Conversazione non valida." }, { status: 404 });
    }

    const { row: conversation, role: senderRole } = match;
    const report = Array.isArray(conversation.reports)
      ? conversation.reports[0]
      : conversation.reports;

    if (!report || report.status !== "active") {
      return NextResponse.json(
        { error: "L’annuncio non è più attivo. La conversazione è chiusa." },
        { status: 400 }
      );
    }

    const senderEmail =
      senderRole === "owner" ? conversation.owner_email : conversation.requester_email;
    const recipientEmail =
      senderRole === "owner" ? conversation.requester_email : conversation.owner_email;
    const recipientToken =
      senderRole === "owner" ? conversation.requester_token : conversation.owner_token;

    const { error: insertError } = await admin
      .from("report_conversation_messages")
      .insert({
        conversation_id: conversation.id,
        sender_role: senderRole,
        sender_email: senderEmail,
        message,
      });

    if (insertError) {
      return NextResponse.json({ error: "Invio non riuscito." }, { status: 500 });
    }

    await admin
      .from("report_conversations")
      .update({ last_message_at: new Date().toISOString() })
      .eq("id", conversation.id);

    const reportUrl = `${getBaseUrl()}/annuncio/${report.id}`;
    const recipientConversationUrl = `${getBaseUrl()}/messaggi-protetti/${recipientToken}`;

    const email = protectedConversationEmail({
      heading: "Nuova risposta nella conversazione protetta",
      reportTitle: report.title || "Annuncio UNIMALIA",
      reportUrl,
      message,
      conversationUrl: recipientConversationUrl,
    });

    await resend.emails.send({
      from: EMAIL_FROM_MESSAGES,
      to: recipientEmail,
      subject: email.subject,
      html: email.html,
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Errore server." },
      { status: 500 }
    );
  }
}