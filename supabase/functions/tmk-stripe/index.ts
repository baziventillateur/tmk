// Webhook Stripe (sans jeton Supabase : la signature fait foi). Le compte Stripe sert aussi à d'autres applis : on ne traite que `app: tmk`.
import Stripe from "npm:stripe@17";
import { db } from "../_shared/http.ts";
Deno.serve(async (req) => {
  const key = Deno.env.get("TMK_STRIPE_SECRET_KEY"); const secret = Deno.env.get("TMK_STRIPE_WEBHOOK_SECRET");
  // Sans secret, une signature vide serait falsifiable : on refuse tout.
  if (!key || !secret) return new Response("not ready", { status: 503 });
  const stripe = new Stripe(key);
  let event: Stripe.Event;
  try { event = await stripe.webhooks.constructEventAsync(await req.text(), req.headers.get("stripe-signature") ?? "", secret); } catch { return new Response("signature", { status: 400 }); }
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    const s = event.data.object as Stripe.Checkout.Session;
    if (s.metadata?.app === "tmk" && s.payment_status === "paid") {
      const { error } = await db.rpc("tmk_credit", { p_session: s.id, p_user: s.metadata.user_id, p_questions: Number(s.metadata.questions), p_cents: s.amount_total ?? 0 });
      if (error) return new Response("retry", { status: 500 });
    }
  }
  // Remboursement, même partiel, ou litige bancaire : on retire les questions correspondantes.
  if (event.type === "charge.refunded" || event.type === "charge.dispute.created") {
    const c = event.data.object as Stripe.Charge | Stripe.Dispute;
    const pi = typeof c.payment_intent === "string" ? c.payment_intent : c.payment_intent?.id;
    if (pi) {
      try {
        const s = (await stripe.checkout.sessions.list({ payment_intent: pi, limit: 1 })).data[0];
        if (s?.metadata?.app === "tmk") { const { error } = await db.rpc("tmk_refund", { p_session: s.id, p_cents: event.type === "charge.refunded" ? (c as Stripe.Charge).amount_refunded : null }); if (error) throw error; }
      } catch { return new Response("retry", { status: 500 }); }
    }
  }
  return new Response("ok");
});
