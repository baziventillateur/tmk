// Notifications : abonnement d'un appareil, essai et envoi à tous (administrateur seulement).
import webpush from "npm:web-push@3.6.7";
import { cors, db, json, person } from "../_shared/http.ts";
// Seuls les vrais services de notification sont appelés : une adresse inventée ne peut pas servir à viser un autre serveur.
const HOSTS = /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)\//;
async function keys() {
  const read = () => db.from("tmk_push_keys").select("pub, priv").eq("id", 1).maybeSingle();
  let { data } = await read();
  if (!data) { const k = webpush.generateVAPIDKeys(); await db.from("tmk_push_keys").upsert({ id: 1, pub: k.publicKey, priv: k.privateKey }, { onConflict: "id", ignoreDuplicates: true }); ({ data } = await read()); }
  if (!data) throw new Error("keys");
  return data as { pub: string; priv: string };
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const user = await person(req);
  if (!user) return json({ error: "SESSION" }, 401);
  const body = await req.json().catch(() => null);
  try {
    if (body?.cle) return json({ cle: (await keys()).pub });
    if (body?.abonner) {
      const { endpoint, keys: k } = body.abonner;
      if (typeof endpoint !== "string" || endpoint.length > 1000 || !HOSTS.test(endpoint) || !/^[\w-]{60,120}=*$/.test(k?.p256dh ?? "") || !/^[\w-]{16,40}=*$/.test(k?.auth ?? "")) return json({ error: "BAD" }, 400);
      const { count } = await db.from("tmk_push").select("endpoint", { count: "exact", head: true }).eq("user_id", user.id);
      if ((count ?? 0) >= 8) await db.from("tmk_push").delete().eq("user_id", user.id);
      const { error } = await db.from("tmk_push").upsert({ endpoint, user_id: user.id, p256dh: k.p256dh, auth: k.auth });
      return error ? json({ error: "DATABASE" }, 500) : json({ ok: true });
    }
    if (typeof body?.desabonner === "string") { await db.from("tmk_push").delete().eq("endpoint", body.desabonner).eq("user_id", user.id); return json({ ok: true }); }

    const { data: admin } = await db.rpc("tmk_is_admin", { p_user: user.id });
    if (admin !== true) return json({ error: "FORBIDDEN" }, 403);
    if (body?.panneau) {
      const [{ count }, { data: last }] = await Promise.all([db.from("tmk_push").select("endpoint", { count: "exact", head: true }), db.from("tmk_settings").select("value, updated_at").eq("key", "push_dernier").maybeSingle()]);
      return json({ appareils: count ?? 0, dernier: last ? { titre: last.value, le: last.updated_at } : null });
    }
    const titre = String(body?.envoyer?.titre ?? "").trim().slice(0, 60), texte = String(body?.envoyer?.texte ?? "").trim().slice(0, 180), essai = body?.envoyer?.essai === true;
    if (!titre || !texte) return json({ error: "EMPTY" }, 400);
    const { pub, priv } = await keys(); webpush.setVapidDetails("mailto:contact@paceapp.fr", pub, priv);
    let sent = 0, gone = 0, after = "";
    for (;;) {
      let q = db.from("tmk_push").select("endpoint, p256dh, auth").gt("endpoint", after).order("endpoint").limit(100); if (essai) q = q.eq("user_id", user.id);
      const { data: list, error } = await q; if (error) return json({ error: "DATABASE" }, 500); if (!list?.length) break; after = list[list.length - 1].endpoint;
      await Promise.all(list.map(async (s) => {
        try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ titre, texte, tag: essai ? "tmk-essai" : "tmk" }), { TTL: 86400, timeout: 10000 }); sent++; }
        catch (e) { const code = (e as { statusCode?: number }).statusCode; if (code === 404 || code === 410) { gone++; await db.from("tmk_push").delete().eq("endpoint", s.endpoint); } else console.error("tmk push", code ?? "réseau"); }
      }));
    }
    if (!essai && sent) await db.from("tmk_settings").upsert({ key: "push_dernier", value: titre, updated_at: new Date().toISOString() });
    return json({ sent, gone });
  } catch (e) { console.error("tmk push", e instanceof Error ? e.name : ""); return json({ error: "PUSH" }, 500); }
});
