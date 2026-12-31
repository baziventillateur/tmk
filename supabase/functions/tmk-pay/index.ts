// Ouvre la page de paiement Stripe. Le prix et le nombre de questions viennent du serveur, jamais du navigateur.
import Stripe from "npm:stripe@17";
import { PACK } from "../_shared/core.ts";
import { cors, json, person, SITE } from "../_shared/http.ts";
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const key = Deno.env.get("TMK_STRIPE_SECRET_KEY");
  if (!key) return json({ error: "NOT_READY" }, 503);
  const user = await person(req);
  if (!user || user.is_anonymous || !user.email) return json({ error: "LOGIN" }, 401);
  try {
    const session = await new Stripe(key).checkout.sessions.create({
      mode: "payment", customer_email: user.email, client_reference_id: user.id, locale: "fr",
      line_items: [{ quantity: 1, price_data: { currency: "eur", unit_amount: PACK.cents, product_data: { name: `TMK : ${PACK.questions} questions` } } }],
      metadata: { app: "tmk", user_id: user.id, questions: String(PACK.questions) }, payment_intent_data: { metadata: { app: "tmk" }, statement_descriptor_suffix: "TMK" },
      success_url: `${SITE}/?paye=1`, cancel_url: `${SITE}/?annule=1`,
    });
    return json({ url: session.url });
  } catch (e) { console.error("tmk pay", e instanceof Error ? e.name : ""); return json({ error: "STRIPE" }, 502); }
});
