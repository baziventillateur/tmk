// Une question = un contrôle, puis une réponse en flux. Rien de la conversation n'est enregistré ni journalisé.
import { BASE_PROMPT, cleanTurns, cost, CRITERIA, FIXED_PROMPT, FREE_DAY_CAP, judge, JUDGE_BASE, JUDGE_END, looksRefused, MODELS, ORDER, PEEK, readLine, readVerdict, REFUSALS, refusal, RULES, systemPrompt, toMessages } from "../_shared/core.ts";
import { cors, db, ipHash, json, person } from "../_shared/http.ts";
const API = "https://api.venice.ai/api/v1/chat/completions";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "METHOD" }, 405);
  const user = await person(req);
  if (!user) return json({ error: "SESSION" }, 401);
  const body = await req.json().catch(() => null);
  // Panneau d'administration : textes réellement utilisés par cette version.
  if (body?.admin === "textes") {
    const { data: ok } = await db.rpc("tmk_is_admin", { p_user: user.id });
    return ok === true ? json({ origine: BASE_PROMPT, regles: RULES, fixe: FIXED_PROMPT, criteres: CRITERIA, socle: JUDGE_BASE, rappel: JUDGE_END, refus: REFUSALS }) : json({ error: "FORBIDDEN" }, 403);
  }
  // Questions gratuites réellement disponibles ici : le navigateur ne peut pas le savoir seul (fenêtre privée).
  if (body?.etat) {
    const { data, error } = await db.rpc("tmk_free_left", { p_user: user.id, p_anon: !!user.is_anonymous, p_ip: await ipHash(req), p_device: await ipHash(req, true) });
    if (error || !data) return json({ error: "DATABASE" }, 500);
    return json({ libres: data?.[0] ?? 0, ensuite: data?.[1] ?? 0 });
  }
  const key = Deno.env.get("VENICE_API_KEY");
  if (!key) return json({ error: "NOT_READY" }, 503);
  const turns = cleanTurns(body?.turns);
  if (!turns.length) return json({ error: "EMPTY" }, 400);
  const [{ data: account }, { data: settings }] = await Promise.all([db.from("tmk_accounts").select("adult_at").eq("user_id", user.id).maybeSingle(), db.from("tmk_settings").select("key, value")]);
  const setting = (k: string) => settings?.find((s) => s.key === k)?.value as string | undefined;
  if (!account?.adult_at) return json({ error: "ADULT" }, 403);

  const p_ip = await ipHash(req), p_device = await ipHash(req, true);
  const { data: kind, error } = await db.rpc("tmk_take", { p_user: user.id, p_anon: !!user.is_anonymous, p_ip, p_device, p_day_cap_micros: FREE_DAY_CAP });
  if (error) return json({ error: "DATABASE" }, 500);
  if (kind !== "free" && kind !== "paid") return json({ error: String(kind).toUpperCase() }, 402);
  const giveBack = () => db.rpc("tmk_give_back", { p_user: user.id, p_kind: kind, p_ip, p_device });

  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${key}` };
  const messages = toMessages(turns);
  const call = (payload: Record<string, unknown>, signal: AbortSignal) => fetch(API, { method: "POST", signal, headers, body: JSON.stringify({ ...payload, venice_parameters: { include_venice_system_prompt: false, strip_thinking_response: true, disable_thinking: true, enable_web_search: "off" } }) });

  // Contrôle avant réponse. S'il ne répond pas clairement, la question est rendue.
  let verdict = null; let spent = 0;
  try {
    const res = await call({ model: MODELS.plus.id, temperature: 0, max_completion_tokens: 20, messages: [{ role: "system", content: judge(setting("criteres")) }, ...messages, { role: "user", content: "Classe la demande précédente. Un seul mot." }] }, AbortSignal.timeout(20_000));
    if (res.ok) { const d = await res.json(); verdict = readVerdict(String(d.choices?.[0]?.message?.content ?? "")); spent += cost("plus", d.usage?.prompt_tokens ?? 0, d.usage?.completion_tokens ?? 0); }
    else { await res.body?.cancel(); console.error("tmk control", res.status); }
  } catch { console.error("tmk control timeout"); }
  if (!verdict) { await giveBack(); if (spent) await db.rpc("tmk_spend", { p_user: user.id, p_asked: 0, p_refused: 0, p_cost: spent, p_free: kind === "free" }); return json({ error: "BUSY" }, 503); }

  const enc = new TextEncoder();
  const upstream = new AbortController();
  const stream = new ReadableStream<Uint8Array>({
    async start(c) {
      const send = (e: unknown) => { try { c.enqueue(enc.encode(`data: ${JSON.stringify(e)}\n\n`)); } catch { /* parti */ } };
      let chars = 0; const s = { input: 0, output: 0, error: false };
      try {
        if (verdict !== "ok") {
          // Refus et message d'aide : jamais facturés.
          await giveBack(); if (verdict !== "aide") await db.rpc("tmk_refused", { p_user: user.id, p_ip }); send({ t: "text", v: refusal(verdict, setting(`refus_${verdict}`)) }); send({ t: "done", free: true });
          await db.rpc("tmk_spend", { p_user: user.id, p_asked: 0, p_refused: 1, p_cost: spent, p_free: kind === "free" }); c.close(); return;
        }
        const today = new Intl.DateTimeFormat("fr-FR", { dateStyle: "full", timeZone: "Europe/Paris" }).format(new Date());
        const system = systemPrompt(today, setting("prompt"), setting("regles")), last = ORDER.length - 1;
        for (const [n, model] of ORDER.entries()) {
          // Le premier essai est retenu quelques mots : s'il refuse ou échoue, l'autre IA répond à sa place.
          Object.assign(s, { input: 0, output: 0, error: false }); let held = n < last ? "" : null, got = 0, skip = false; const one = new AbortController(), stop = () => one.abort(); upstream.signal.addEventListener("abort", stop);
          const put = (v: string) => { chars += v.length; send({ t: "text", v }); };
          const flush = () => { if (held === null) return; if (looksRefused(held)) { skip = true; one.abort(); } else { const v = held; held = null; if (v) put(v); } };
          try {
            const res = await call({ model: MODELS[model].id, stream: true, stream_options: { include_usage: true }, max_completion_tokens: MODELS[model].max, messages: [{ role: "system", content: system }, ...messages] }, one.signal);
            if (!res.ok || !res.body) { await res.body?.cancel(); console.error("tmk ia", n, res.status); s.error = true; }
            else {
              const reader = res.body.pipeThrough(new TextDecoderStream()).getReader(); let buf = "";
              const take = (l: string) => { const v = readLine(l, s); if (!v || skip) return; got += v.length; if (held === null) put(v); else { held += v; if (held.length >= PEEK) flush(); } };
              for (;;) { const { value, done } = await reader.read(); if (done) break; buf += value; const lines = buf.split("\n"); buf = lines.pop() ?? ""; lines.forEach(take); if (skip) break; }
              if (!skip) { take(buf); flush(); }
            }
          } catch { if (!upstream.signal.aborted && !skip) { s.error = true; if (held && !looksRefused(held)) flush(); } }
          upstream.signal.removeEventListener("abort", stop);
          spent += cost(model, s.input || Math.ceil(JSON.stringify(messages.map((m) => typeof m.content === "string" ? m.content : "")).length / 3), s.output || Math.ceil(got / 3));
          if (chars || upstream.signal.aborted) break;
        }
      } catch { if (!upstream.signal.aborted) s.error = true; }
      if (!chars && !upstream.signal.aborted) { await giveBack(); send({ t: "error", code: "BUSY" }); } else send({ t: "done", cut: s.error });
      if (verdict === "ok") await db.rpc("tmk_spend", { p_user: user.id, p_asked: chars ? 1 : 0, p_refused: 0, p_cost: spent, p_free: kind === "free" });
      try { c.close(); } catch { /* parti */ }
    },
    cancel() { upstream.abort(); },
  });
  return new Response(stream, { headers: { ...cors, "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform" } });
});
