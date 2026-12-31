// Voix → texte (2 minutes maximum). L'enregistrement n'est jamais gardé.
import { cors, db, ipHash, json, person } from "../_shared/http.ts";
const MAX = 3_000_000;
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
  return json({ text: String((await res.json()).text ?? "").trim() });
});
