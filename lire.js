// Lecture à voix haute : la réponse est découpée en morceaux, lus l'un après l'autre. Si la voix ne répond pas, celle du téléphone prend le relais.
const VIDE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
/** Morceaux de 400 caractères environ, coupés aux fins de phrase. */
export function morceaux(t, max = 400) {
  const out = []; for (const p of t.replace(/\s+/g, ' ').trim().split(/(?<=[.!?…:;])\s+/)) { let r = p; while (r.length > max) { const i = r.lastIndexOf(' ', max), k = i > 0 ? i : max; out.push(r.slice(0, k)); r = r.slice(k).trim(); } const d = out[out.length - 1]; if (d && d.length + r.length < (out.length > 1 ? max : 180)) out[out.length - 1] = d + ' ' + r; else if (r) out.push(r); }
  return out;
}
/** Ce qui se dit : ni mise en forme, ni émojis, ni liens, ni code. */
export const parole = (t) => t.replace(/```[\s\S]*?(```|$)/g, ' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/https?:\/\/\S+/g, ' ').replace(/^\s*(#+|[-*•]|>)\s+/gm, '').replace(/[*_`#|>]/g, '').replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '').replace(/\n+/g, '. ').replace(/([.!?…:])\s*\./g, '$1').replace(/\s+/g, ' ').trim();
const garde = new Map(); let cours = null;
export const Lire = {
  actif: () => !!cours,
  stop() { const c = cours; cours = null; if (!c) return; c.a.pause(); c.fin?.(); speechSynthesis?.cancel(); c.quand(''); },
  /** demande(texte) → réponse audio. quand(état) : 'charge', 'lit' ou ''. À lancer depuis un appui : l'iPhone n'accepte le son qu'ainsi. */
  async joue(texte, demande, quand, cle = '') {
    this.stop(); const l = morceaux(parole(texte)); if (!l.length) return;
    const a = new Audio(VIDE), c = cours = { a, quand, fin: null }; a.play().catch(() => {}); quand('charge');
    const son = (i) => { const k = cle + '|' + l[i]; if (!l[i]) return null; if (!garde.has(k)) { garde.set(k, demande(l[i]).then(async (r) => { if (!r.ok) throw new Error(r.status); return URL.createObjectURL(await r.blob()); })); garde.get(k).catch(() => garde.delete(k)); if (garde.size > 40) { const v = garde.keys().next().value; garde.get(v).then(URL.revokeObjectURL, () => {}); garde.delete(v); } } return garde.get(k); };
    for (let i = 0; i < l.length; i++) {
      try {
        const u = await son(i); if (cours !== c) return; son(i + 1)?.catch?.(() => {}); // le suivant se prépare pendant la lecture
        a.src = u; await a.play(); quand('lit'); await new Promise((ok, non) => { c.fin = ok; a.onended = ok; a.onerror = non; });
      } catch { if (cours !== c) return; if (!('speechSynthesis' in window)) break; quand('lit'); await new Promise((ok) => { c.fin = ok; const u = new SpeechSynthesisUtterance(l.slice(i).join(' ')); u.lang = 'fr-FR'; u.onend = u.onerror = ok; speechSynthesis.speak(u); }); break; }
      if (cours !== c) return;
    }
    cours = null; quand('');
  },
};
