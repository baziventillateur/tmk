// Une question = un contrôle, puis une réponse en flux. Journal (question et réponse, sans compte) seulement si la page affiche l'avis aux visiteurs.
import { BASE_PROMPT, cleanDoc, cleanTurns, cost, CRITERIA, DOC_RULES, FAUX, FIRST_WORDS, FIXED_PROMPT, FREE_DAY_CAP, judge, JUDGE_BASE, JUDGE_END, LOCK, LOCK_PROMPT, mask, MODELS, type Model, overcautious, PAPIERS, readLine, readVerdict, refusal, REFUSALS, RULES, sansBloc, strictest, systemPrompt, toMessages, type Verdict, withDoc } from "../_shared/core.ts";
import { PERSOS, persoOf, creees, dejaVues, demandes, estMineur, persoPrompt, rappelCadeau, rappelFin, rappelLangue, rappelPhoto, rappelVide, resteDe, trieBalises, SEDUCTION, SEDUCTION_FIN } from "../_shared/persos.ts";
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
    return ok === true ? json({ origine: BASE_PROMPT, regles: RULES, fixe: FIXED_PROMPT, criteres: CRITERIA, socle: JUDGE_BASE, rappel: JUDGE_END, verrou: LOCK, verrou_reponse: LOCK_PROMPT, refus: REFUSALS, seduction: SEDUCTION, seduction_fin: `${SEDUCTION_FIN}\n\n${LOCK_PROMPT}`, persos: PERSOS }) : json({ error: "FORBIDDEN" }, 403);
  }
  // Questions gratuites réellement disponibles ici : le navigateur ne peut pas le savoir seul (fenêtre privée).
  if (body?.etat) {
    const { data, error } = await db.rpc("tmk_free_left", { p_user: user.id, p_anon: !!user.is_anonymous, p_ip: await ipHash(req), p_device: await ipHash(req, true) });
    return error || !data ? json({ error: "DATABASE" }, 500) : json({ libres: data[0], ensuite: data[1] });
  }
  const key = Deno.env.get("VENICE_API_KEY");
  if (!key) return json({ error: "NOT_READY" }, 503);
  const turns = cleanTurns(body?.turns), perso = persoOf(body?.perso), doc = perso ? null : cleanDoc(body?.doc);
  if (!turns.length) return json({ error: "EMPTY" }, 400);
  const [{ data: account }, { data: settings }, { data: ajouts }] = await Promise.all([db.from("tmk_accounts").select("adult_at").eq("user_id", user.id).maybeSingle(), db.from("tmk_settings").select("key, value"), perso ? db.from("tmk_vues").select("perso, vue, niveau, texte, demande").eq("perso", perso).order("created_at", { ascending: false }) : { data: null }]);
  const setting = (k: string) => settings?.find((s) => s.key === k)?.value as string | undefined;
  if (!account?.adult_at) return json({ error: "ADULT" }, 403);

  const p_ip = await ipHash(req), p_device = await ipHash(req, true);
  const { data: kind, error } = await db.rpc("tmk_take", { p_user: user.id, p_anon: !!user.is_anonymous, p_ip, p_device, p_day_cap_micros: FREE_DAY_CAP });
  if (error) return json({ error: "DATABASE" }, 500);
  if (kind !== "free" && kind !== "paid") return json({ error: String(kind).toUpperCase() }, 402);
  const giveBack = () => db.rpc("tmk_give_back", { p_user: user.id, p_kind: kind, p_ip, p_device });

  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${key}` };
  const voulue = perso ? demandes(turns) : null, vues = dejaVues(turns, body?.vues), creer = !!perso && !estMineur(turns) && setting("photos_jour") !== "0";
  // Questions qui restent après celle-ci : à l'approche de la fin, le personnage offre une photo ; à la dernière, il finit en beauté.
  let restent = -1;
  if (perso && !estMineur(turns)) {
    if (kind === "paid") restent = (await db.from("tmk_accounts").select("paid").eq("user_id", user.id).maybeSingle()).data?.paid ?? -1;
    if (restent < 1) { const { data } = await db.rpc("tmk_free_left", { p_user: user.id, p_anon: !!user.is_anonymous, p_ip, p_device }); restent = data ? data[0] + data[1] : -1; }
  }
  const cadeau = !voulue?.la && restent === (kind === "paid" ? 3 : 1), combien = turns.filter((x) => x.role === "user").length;
  const reste = !perso || !voulue ? [] : cadeau ? resteDe(perso, vues, combien, 2) : resteDe(perso, vues, combien, voulue.n, ajouts ?? [], voulue.chaud), deja = perso && creer ? creees(perso, vues, ajouts ?? []) : [];
  const avecNote = (l: typeof turns) => !perso ? l : voulue?.la ? (reste.length ? rappelPhoto(l, perso, reste, creer, voulue.chaud) : rappelVide(l, creer, voulue.chaud)) : cadeau ? rappelCadeau(l, perso, reste) : restent === 0 ? rappelFin(l) : l;
  const messages = toMessages(withDoc(turns, doc)), dits = perso ? toMessages(avecNote(rappelLangue(turns, perso))) : messages;
  const call = (payload: Record<string, unknown>, signal: AbortSignal) => fetch(API, { method: "POST", signal, headers, body: JSON.stringify({ ...payload, venice_parameters: { include_venice_system_prompt: false, strip_thinking_response: true, disable_thinking: true, enable_web_search: "off" } }) });

  // Contrôle avant réponse. S'il ne répond pas clairement, la question est rendue.
  let spent = 0;
  const control = async (rules: string): Promise<Verdict | null> => {
    for (let n = 0; n < 2; n++) {
      try {
        const res = await call({ model: MODELS.plus.id, temperature: 0, max_completion_tokens: 20, messages: [{ role: "system", content: rules }, ...messages, { role: "user", content: "Classe la demande précédente. Un seul mot." }] }, AbortSignal.timeout(10_000));
        if (!res.ok) { await res.body?.cancel(); console.error("tmk control", res.status); continue; }
        const d = await res.json(); spent += cost("plus", d.usage?.prompt_tokens ?? 0, d.usage?.completion_tokens ?? 0);
        const v = readVerdict(String(d.choices?.[0]?.message?.content ?? "")); if (v) return v;
      } catch { console.error("tmk control timeout"); }
    }
    return null;
  };
  // Le verrou contrôle chaque question, en même temps que les textes du panneau.
  // Document ou photo : un contrôle de plus, contre les faux.
  const papier = !perso && (doc || turns[turns.length - 1].images.length);
  const [main, lock, faux] = await Promise.all([control(judge(setting("criteres"), setting("socle"), setting("rappel"))), control(LOCK), papier ? control(FAUX) : "ok" as Verdict]);
  const verdict = strictest(strictest(main, faux), lock);
  if (!verdict) { await giveBack(); if (spent) await db.rpc("tmk_spend", { p_user: user.id, p_asked: 0, p_refused: 0, p_cost: spent, p_free: kind === "free" }); return json({ error: "BUSY" }, 503); }

  const enc = new TextEncoder();
  const upstream = new AbortController();
  const stream = new ReadableStream<Uint8Array>({
    async start(c) {
      let said = "";
      const note = async () => {
        if (body?.avis !== 1) return; const q = turns[turns.length - 1];
        const { error } = await db.rpc("tmk_log_add", { p_question: mask(q.text), p_answer: mask(sansBloc(said)), p_verdict: verdict, p_paid: kind === "paid", p_photos: q.images.length });
        if (error) console.error("tmk log", error.code);
      };
      const send = (e: { t: string; v?: string; [k: string]: unknown }) => { if (e.t === "text") said += e.v ?? ""; try { c.enqueue(enc.encode(`data: ${JSON.stringify(e)}\n\n`)); } catch { /* parti */ } };
      let chars = 0, failed = false;
      const balises = perso ? trieBalises(perso, reste, deja) : null, ecrit = (v: string) => { const x = balises ? balises.pousse(v) : v; if (x) send({ t: "text", v: x }); };
      try {
        if (verdict !== "ok") {
          // Refus et message d'aide : jamais facturés.
          await giveBack(); if (verdict !== "aide" && verdict !== "faux") await db.rpc("tmk_refused", { p_user: user.id, p_ip }); send({ t: "text", v: refusal(verdict, setting(`refus_${verdict}`)) }); send({ t: "done", free: true });
          await db.rpc("tmk_spend", { p_user: user.id, p_asked: 0, p_refused: 1, p_cost: spent, p_free: kind === "free" }); await note(); c.close(); return;
        }
        const today = new Intl.DateTimeFormat("fr-FR", { dateStyle: "full", timeZone: "Europe/Paris" }).format(new Date());
        const system = { role: "system", content: perso ? persoPrompt(today, perso, vues, combien, setting("seduction"), setting(`seduction_${perso}`), ajouts ?? [], cadeau || voulue?.chaud ? 2 : voulue?.n ?? 0, creer) : systemPrompt(today, setting("prompt"), setting("regles"), setting("fixe")) + `\n\n${PAPIERS}${doc ? `\n${DOC_RULES}` : ""}` };
        // Écrit la réponse d'un modèle. « guard » : le début est retenu, et rien n'est montré si un relais est préférable.
        const answer = async (m: Model, guard: boolean) => {
          const s = { input: 0, output: 0, error: false }; const one = new AbortController(); const stop = () => one.abort();
          upstream.signal.addEventListener("abort", stop); if (upstream.signal.aborted) stop();
          const slow = guard ? setTimeout(stop, FIRST_WORDS) : 0;
          let held = "", open = !guard, got = 0, relay = false;
          const release = () => { open = true; chars += held.length; ecrit(held); held = ""; };
          const take = (l: string) => {
            const v = readLine(l, s); if (!v || relay) return;
            clearTimeout(slow); got += v.length;
            if (open) { chars += v.length; ecrit(v); return; }
            held += v; if (held.trim().length < 120) return;
            if (overcautious(held)) { relay = true; stop(); } else release();
          };
          try {
            const res = await call({ model: MODELS[m].id, stream: true, stream_options: { include_usage: true }, max_completion_tokens: doc ? 16_000 : MODELS[m].max, messages: [system, ...dits] }, one.signal);
            if (!res.ok || !res.body) { await res.body?.cancel(); console.error("tmk venice", m, res.status); s.error = true; }
            else {
              const reader = res.body.pipeThrough(new TextDecoderStream()).getReader(); let buf = "";
              while (!relay) { const { value, done } = await reader.read(); if (done) break; buf += value; const lines = buf.split("\n"); buf = lines.pop() ?? ""; lines.forEach(take); }
              take(buf);
            }
          } catch { if (!upstream.signal.aborted && !relay) s.error = true; }
          clearTimeout(slow); upstream.signal.removeEventListener("abort", stop);
          if (!open && !relay && held) { if (overcautious(held)) relay = true; else release(); }
          if (got || s.input) spent += cost(m, s.input || Math.ceil(JSON.stringify(messages.map((x) => typeof x.content === "string" ? x.content : "")).length / 3), s.output || Math.ceil(got / 3));
          failed = s.error; return held;
        };
        const kept = await answer("plus", true);
        // Rien de montré : Libre prend le relais. S'il échoue aussi, la réponse retenue vaut mieux que rien.
        if (!chars && !upstream.signal.aborted) { await answer("libre", false); if (!chars && kept) { chars = kept.length; failed = false; ecrit(kept); } }
      } catch { failed = true; }
      if (balises && chars) { const x = balises.fin((cadeau || !!voulue?.insiste) && !failed); if (x) send({ t: "text", v: x }); const s = creer && !failed && balises.scene(); if (s) send({ t: "creer", v: s }); }
      if (!chars && !upstream.signal.aborted) { await giveBack(); send({ t: "error", code: "BUSY" }); } else send({ t: "done", cut: failed });
      await db.rpc("tmk_spend", { p_user: user.id, p_asked: chars ? 1 : 0, p_refused: 0, p_cost: spent, p_free: kind === "free" });
      if (chars) await note();
      try { c.close(); } catch { /* parti */ }
    },
    cancel() { upstream.abort(); },
  });
  return new Response(stream, { headers: { ...cors, "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform" } });
});
