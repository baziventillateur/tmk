// Voix → texte (2 minutes maximum). L'enregistrement n'est jamais gardé.
import { VOICE_PER_SECOND } from "../_shared/core.ts";
import { cors, db, ipHash, json, person } from "../_shared/http.ts";
const MAX = 1_000_000; // 2 minutes à 32 kbit/s, avec de la marge
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const key = Deno.env.get("VENICE_API_KEY");
  if (!key) return json({ error: "NOT_READY" }, 503);
  const user = await person(req);
  if (!user) return json({ error: "SESSION" }, 401);
  if (Number(req.headers.get("content-length") ?? 0) > MAX) return json({ error: "SIZE" }, 413);
  const audio = await req.blob();
  if (audio.size < 500 || audio.size > MAX) return json({ error: "SIZE" }, 413);
  const { data: ok } = await db.rpc("tmk_voice_take", { p_user: user.id, p_ip: await ipHash(req) });
  if (!ok) return json({ error: "SLOW" }, 429);
  const form = new FormData();
  form.append("file", audio, audio.type.includes("mp4") ? "voix.mp4" : "voix.webm");
  form.append("model", Deno.env.get("TMK_VOICE_MODEL") ?? "openai/whisper-large-v3"); form.append("response_format", "json"); form.append("language", "fr");
  const res = await fetch("https://api.venice.ai/api/v1/audio/transcriptions", { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: form, signal: AbortSignal.timeout(40_000) }).catch(() => null);
  if (!res?.ok) { console.error("tmk voice", res?.status ?? "timeout"); return json({ error: "BUSY" }, 503); }
  const out = await res.json();
  // Durée donnée par la transcription, sinon déduite du poids (enregistré à 32 kbit/s).
  const seconds = Number(out.duration) > 0 ? Number(out.duration) : audio.size / 4000;
  const { data: account } = await db.from("tmk_accounts").select("paid").eq("user_id", user.id).maybeSingle();
  await db.rpc("tmk_spend", { p_user: user.id, p_asked: 0, p_refused: 0, p_cost: Math.ceil(seconds * VOICE_PER_SECOND), p_free: !account?.paid });
  return json({ text: String(out.text ?? "").trim() });
});
