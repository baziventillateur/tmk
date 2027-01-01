// Voix → texte (2 minutes maximum), { texte } → texte remis au propre, ou { lire } → voix (mp3). Rien n'est gardé.
import { cost, MODELS, TIDY, tidied, VOICE_PER_SECOND, voiceParts } from "../_shared/core.ts";
import { VOIX, voixPour } from "../_shared/persos.ts";
import { cors, db, ipHash, json, person } from "../_shared/http.ts";
const MAX = 1_000_000; // 2 minutes à 32 kbit/s, avec de la marge
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const key = Deno.env.get("VENICE_API_KEY");
  if (!key) return json({ error: "NOT_READY" }, 503);
  const user = await person(req);
  if (!user) return json({ error: "SESSION" }, 401);
  if (Number(req.headers.get("content-length") ?? 0) > MAX) return json({ error: "SIZE" }, 413);
  const spend = async (micros: number) => {
    const { data: account } = await db.from("tmk_accounts").select("paid").eq("user_id", user.id).maybeSingle();
    await db.rpc("tmk_spend", { p_user: user.id, p_asked: 0, p_refused: 0, p_cost: micros, p_free: !account?.paid });
  };
  const take = async (parts: number) => (await db.rpc("tmk_voice_take", { p_user: user.id, p_ip: await ipHash(req), p_parts: parts })).data === true;
  if ((req.headers.get("content-type") ?? "").includes("json")) {
    const corps = await req.json().catch(() => null), lire = String(corps?.lire ?? "").trim();
    if (lire) {
      if (lire.length > 1000) return json({ error: "SIZE" }, 413);
      if (!(await take(Math.ceil(lire.length / 250)))) return json({ error: "SLOW" }, 429);
      const v = voixPour(lire, corps.perso), son = await fetch("https://api.venice.ai/api/v1/audio/speech", { method: "POST", signal: AbortSignal.timeout(25_000), headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` }, body: JSON.stringify({ ...v, input: lire, response_format: "mp3" }) }).catch(() => null);
      if (!son?.ok) { console.error("tmk lire", son?.status ?? "timeout"); return json({ error: "BUSY" }, 503); }
      await spend(Math.ceil(lire.length * VOIX[v.model])); return new Response(son.body, { headers: { ...cors, "Content-Type": "audio/mpeg", "Cache-Control": "no-store" } });
    }
    const text = String(corps?.texte ?? "").trim();
    if (!text || text.length > 4000) return json({ error: "SIZE" }, 413);
    if (!(await take(1))) return json({ error: "SLOW" }, 429);
    const res = await fetch("https://api.venice.ai/api/v1/chat/completions", { method: "POST", signal: AbortSignal.timeout(12_000), headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: MODELS.plus.id, temperature: 0, max_completion_tokens: 1500, messages: [{ role: "system", content: TIDY }, { role: "user", content: `<dictee>\n${text}\n</dictee>` }], venice_parameters: { include_venice_system_prompt: false, strip_thinking_response: true, disable_thinking: true, enable_web_search: "off" } }) }).catch(() => null);
    if (!res?.ok) { console.error("tmk tidy", res?.status ?? "timeout"); return json({ error: "BUSY" }, 503); }
    const d = await res.json(); await spend(cost("plus", d.usage?.prompt_tokens ?? 0, d.usage?.completion_tokens ?? 0));
    return json({ text: tidied(text, String(d.choices?.[0]?.message?.content ?? "").replace(/<\/?dictee>/g, "")) });
  }
  const audio = await req.blob();
  if (audio.size < 500 || audio.size > MAX) return json({ error: "SIZE" }, 413);
  if (!(await take(voiceParts(audio.size)))) return json({ error: "SLOW" }, 429);
  const form = new FormData();
  form.append("file", audio, audio.type.includes("mp4") ? "voix.mp4" : "voix.webm");
  form.append("model", Deno.env.get("TMK_VOICE_MODEL") ?? "openai/whisper-large-v3"); form.append("response_format", "json"); form.append("language", "fr");
  const res = await fetch("https://api.venice.ai/api/v1/audio/transcriptions", { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: form, signal: AbortSignal.timeout(40_000) }).catch(() => null);
  if (!res?.ok) { console.error("tmk voice", res?.status ?? "timeout"); return json({ error: "BUSY" }, 503); }
  const out = await res.json();
  // Durée donnée par la transcription, sinon déduite du poids (enregistré à 32 kbit/s).
  const seconds = Number(out.duration) > 0 ? Number(out.duration) : audio.size / 4000;
  await spend(Math.ceil(seconds * VOICE_PER_SECOND));
  return json({ text: String(out.text ?? "").trim() });
});
