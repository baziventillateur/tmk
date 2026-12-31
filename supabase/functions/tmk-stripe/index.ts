// Webhook Stripe (sans jeton Supabase : la signature fait foi). Le compte Stripe sert aussi à d'autres applis : on ne traite que `app: tmk`.
import Stripe from "npm:stripe@17";
import { db } from "../_shared/http.ts";
Deno.serve(async (req) => {
  const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") ?? "");
  let event: Stripe.Event;
  try { event = await stripe.webhooks.constructEventAsync(await req.text(), req.headers.get("stripe-signature") ?? "", Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? ""); } catch { return new Response("signature", { status: 400 }); }
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    const s = event.data.object as Stripe.Checkout.Session;
    if (s.metadata?.app === "tmk" && s.payment_status === "paid") {
      const { error } = await db.rpc("tmk_credit", { p_session: s.id, p_user: s.metadata.user_id, p_questions: Number(s.metadata.questions), p_cents: s.amount_total ?? 0 });
      if (error) return new Response("retry", { status: 500 });
    }
  }
  return new Response("ok");
});
