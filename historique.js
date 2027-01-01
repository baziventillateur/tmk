// Historique du compte : les discussions et leurs photos suivent la personne d'un appareil à l'autre. Sans compte, tout reste sur l'appareil.
// Sur une discussion : at = dernier message, rev = numéro connu en ligne, neuf = changements pas encore envoyés.
const BAC = 'tmk-photos', MIN = 60_000;
let app, sb, store, encours = null, relance = false, dernier = 0, delai = 0;
const texteDe = (t) => `${t.role}|${t.text}`;
const debutDe = (court, long) => court.length <= long.length && court.every((t, i) => texteDe(t) === texteDe(long[i]));
const propre = (t) => ({ role: t.role === 'user' ? 'user' : 'assistant', text: String(t.text ?? ''), ...(t.cut ? { cut: true } : {}), ...(t.creer ? { creer: String(t.creer).slice(0, 200) } : {}), ...(t.pics?.length ? { pics: t.pics } : {}), ...(t.images?.length || t.photos ? { photos: t.images?.length || Number(t.photos) || 0 } : {}) });
const photosDe = (turns) => turns.flatMap((t) => t.pics ?? []);
const rpc = async (nom, args) => { const { data, error } = await sb.rpc(nom, args); if (error) throw error; return data; };
const jeter = async (chemins) => { for (let i = 0; i < chemins.length; i += 100) await sb.storage.from(BAC).remove(chemins.slice(i, i + 100)); };

export const Hist = {
  coupe: false, etat: '',
  init(a) { app = a; ({ sb, store } = a); document.addEventListener('visibilitychange', () => (document.hidden ? this.vite() : this.sync())); addEventListener('focus', () => this.sync()); addEventListener('online', () => this.sync(true)); setInterval(() => !document.hidden && this.sync(), MIN); },
  /** À appeler à chaque changement d'une discussion. */
  touche(c) { c.at = Date.now(); c.neuf = (c.neuf || 0) + 1; app.save(); clearTimeout(delai); delai = setTimeout(() => this.sync(true), 700); },
  vite() { if (app.chats().some((c) => c.neuf)) { clearTimeout(delai); this.sync(true); } },
  supprime(c) { if (c.rev || app.known()) { store.set('aSuppr', [...store.get('aSuppr', []), { id: c.id, u: app.user()?.id, pics: photosDe(c.turns) }]); this.sync(true); } },
  /** Les discussions d'un autre compte sont mises de côté : elles ne partent jamais dans celui-ci. */
  proprietaire() {
    const moi = app.user().id, avant = store.get('proprio', null); if (avant === moi) return;
    if (avant) { store.set('chats.' + avant, app.nus()); app.remplace([]); }
    const cote = store.get('chats.' + moi, []); if (cote.length) { app.remplace([...app.chats(), ...cote.filter((c) => !app.chats().some((x) => x.id === c.id))]); store.set('chats.' + moi, []); }
    store.set('proprio', moi); app.save(); app.paint();
  },
  sync(force = false) {
    if (!app?.known()) return Promise.resolve(false); if (encours) { relance ||= force; return encours; }
    if (!force && Date.now() - dernier < 15_000) return Promise.resolve(true); dernier = Date.now();
    encours = this.tour().then(() => { this.etat = 'ok'; return true; }, () => { this.etat = 'panne'; return false; }).finally(() => { encours = null; if (relance) { relance = false; setTimeout(() => this.sync(true), 300); } }); return encours;
  },
  async tour() {
    this.proprietaire(); const moi = app.user().id, stop = () => app.user()?.id !== moi;
    for (const s of store.get('aSuppr', [])) { if (s.u && s.u !== moi) continue; await rpc('tmk_chat_del', { p_id: s.id }); if (s.pics?.length) await jeter(s.pics).catch(() => {}); store.set('aSuppr', store.get('aSuppr', []).filter((x) => x.id !== s.id)); }
    const l = await rpc('tmk_chats_list'); if (stop() || !l) return; this.coupe = !!l.off;
    if (l.off) { for (const c of app.chats()) delete c.rev; app.save(); return; }
    const enLigne = new Map(l.chats.map((c) => [c.id, c.rev])), partis = new Set(store.get('aSuppr', []).map((s) => s.id)); let bouge = false;
    // Supprimée sur un autre appareil : retirée ici aussi, sauf si on y a écrit depuis.
    for (const c of app.chats()) if (!enLigne.has(c.id) && c.rev) { if (c.neuf || app.occupe(c.id)) { delete c.rev; c.neuf ||= 1; } else { app.retire(c.id); bouge = true; } }
    const voulus = [...enLigne].filter(([id, rev]) => { const c = app.chats().find((x) => x.id === id); return !partis.has(id) && (!c || (c.rev !== rev && !c.neuf)); }).map(([id]) => id);
    for (let i = 0; i < voulus.length; i += 20) for (const d of await rpc('tmk_chats_get', { p_ids: voulus.slice(i, i + 20) })) { if (stop()) return; const c = app.chats().find((x) => x.id === d.id); if (c && (c.neuf || app.occupe(c.id))) continue; this.pose(c, d); bouge = true; }
    if (bouge) { app.trie(); app.save(); app.paint(voulus); }
    // Envoi : jamais synchronisées, ou changées ici. Les plus anciennes d'abord.
    for (const c of [...app.chats()].reverse()) if ((c.neuf || !c.rev) && !c.trop && c.turns.length) { if (stop()) return; await this.envoie(c, moi); }
  },
  pose(c, d) {
    const turns = d.turns.map(propre), x = { title: String(d.title), turns, at: Date.parse(d.at), rev: d.rev };
    if (!c) return app.ajoute({ id: d.id, ...x });
    turns.forEach((t, i) => { const o = c.turns[i]; if (o?.images && texteDe(o) === texteDe(t)) t.images = o.images; }); Object.assign(c, x); delete c.neuf;
  },
  async envoie(c, moi) {
    const n = c.neuf;
    for (const t of c.turns) if (t.images?.length && !t.pics) {
      const pics = []; for (const s of t.images) { const chemin = `${moi}/${crypto.randomUUID()}.jpg`, { error } = await sb.storage.from(BAC).upload(chemin, await (await fetch(s)).blob(), { contentType: 'image/jpeg', cacheControl: '31536000' }); if (error) { if (/fetch|network/i.test(error.message ?? '')) throw error; break; } pics.push(chemin); }
      if (pics.length) t.pics = pics; else t.pics = []; // place prise : la photo reste sur l'appareil
    }
    const r = await rpc('tmk_chat_push', { p_id: c.id, p_title: c.title, p_turns: c.turns.map(propre), p_at: new Date(c.at || Date.now()).toISOString(), p_rev: c.rev ?? 0 });
    if (r?.off) { this.coupe = true; return; } if (r?.trop) { c.trop = true; app.save(); return; }
    if (r?.conflit) {
      const d = r.conflit, ici = c.turns, la = d.turns.map(propre);
      if (debutDe(la, ici)) { c.rev = d.rev; return this.envoie(c, moi); } // seulement ajouté ici
      if (app.occupe(c.id)) return;
      // Deux suites différentes : on garde les deux.
      if (!debutDe(ici, la)) app.ajoute({ id: crypto.randomUUID(), title: c.title, turns: ici.map((t) => ({ ...t })), at: c.at, neuf: 1 }), relance = true;
      this.pose(c, d); app.trie(); app.save(); app.paint([c.id]); return;
    }
    c.rev = r.rev; if (c.neuf === n) delete c.neuf; app.save(); if (r.photos?.length) jeter(r.photos).catch(() => {});
  },
  /** Photos d'un ancien message : lien privé valable une heure. */
  async montre(racine) {
    const l = [...racine.querySelectorAll('img[data-pic]:not([src])')]; if (!l.length) return; const { data } = await sb.storage.from(BAC).createSignedUrls(l.map((i) => i.dataset.pic), 3600).catch(() => ({}));
    l.forEach((i, k) => { const u = data?.[k]?.signedUrl, vide = () => { const s = document.createElement('small'); s.textContent = '📷 Photo indisponible'; i.replaceWith(s); }; if (!u) return vide(); i.onerror = vide; i.src = u; });
  },
  /** Pour « Refaire » ou « Réessayer » après un rechargement : la photo est relue depuis le compte. */
  async relit(t) {
    if (t.images?.length || !t.pics?.length) return; const im = [];
    for (const p of t.pics) { const { data } = await sb.storage.from(BAC).download(p); if (data) im.push(await new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(String(f.result).replace(/^data:[^;]*/, 'data:image/jpeg')); f.readAsDataURL(data); })); }
    if (im.length) t.images = im;
  },
  async regle(on) {
    if (encours) await encours; await rpc('tmk_sync', { p_on: on }); this.coupe = !on;
    if (!on) { const moi = app.user().id; for (;;) { const { data } = await sb.storage.from(BAC).list(moi, { limit: 100 }); if (!data?.length) break; const { error } = await sb.storage.from(BAC).remove(data.map((f) => `${moi}/${f.name}`)); if (error) break; } }
    for (const c of app.chats()) { delete c.rev; delete c.trop; c.turns.forEach((t) => { delete t.pics; }); } app.save(); if (on) await this.sync(true);
  },
  /** Déconnexion : l'appareil est vidé. Ce qui n'a pas pu partir est gardé de côté pour la prochaine connexion de ce compte. */
  async sortie() {
    if (!app.known()) return; const ok = await Promise.race([this.sync(true).then(() => this.sync(true)), new Promise((r) => setTimeout(() => r(false), 6000))]);
    const moi = app.user().id, reste = app.nus().filter((c) => !ok || this.coupe || c.neuf || !c.rev); store.set('chats.' + moi, reste); store.set('proprio', null); app.remplace([]); app.save();
  },
};
