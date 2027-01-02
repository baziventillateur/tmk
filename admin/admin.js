import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.1/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from '../config.js';
import { charge, NIVEAUX, ORDRE, PROFILS, url, vuesDe } from '../seduction.js?v=1.36';
const sb = createClient(SUPABASE_URL, SUPABASE_KEY), $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const toast = (t) => { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => $('toast').classList.remove('on'), 3200); };
const euro = (c) => (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: c % 100 ? 2 : 0 }), day = (d) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: '2-digit' });
const usd = (m) => { const v = m / 1e6; return (v && v < .01 ? v.toFixed(4) : v.toFixed(2)).replace('.', ',') + ' $'; };
const ago = (d) => { const m = Math.round((Date.now() - new Date(d)) / 6e4); return m < 1 ? "à l'instant" : m < 60 ? `il y a ${m} min` : m < 1440 ? `il y a ${Math.round(m / 60)} h` : day(d); };
let log = [], logAll = false, logBad = false, logFind = '', logT = 0;
let data = null, texts = null, all = false, allBuys = false, query = '', sort = 'last_at', open = null, openMsg = null, saved = {}, freeDraft = null; const draft = {};

const kpi = (n, l) => `<div><b>${esc(n)}</b>${l}</div>`;
function summary() {
  const now = new Date(), iso = (d) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  const days = [...Array(30)].map((_, i) => { const d = new Date(now - (29 - i) * 864e5), k = iso(d); return { k, d, ...(data.jours.find((j) => j.day === k) ?? { asked: 0, refused: 0, cost_micros: 0 }) }; });
  const sum = (f) => days.reduce((n, j) => n + j[f], 0), top = Math.max(1, ...days.map((j) => j.asked)), t = days[29];
  return `<section><h2>En bref</h2><div class="kpi">${kpi(data.visiteurs, 'visiteurs')}${kpi(data.inscrits, 'inscrits')}${kpi(data.acheteurs, 'ont payé')}${kpi(euro(data.ventes_cents), 'encaissés')}${kpi(t.asked, "questions aujourd'hui")}${kpi(usd(sum('cost_micros')), 'coût IA, 30 jours')}</div>
    <div class="bars" role="img" aria-label="${sum('asked')} questions en 30 jours, ${t.asked} aujourd'hui">${days.map((j, i) => `<i class="${i === 29 ? 'last' : ''}" style="height:${Math.round(j.asked / top * 100)}%" title="${day(j.d)} : ${j.asked}"></i>`).join('')}</div><div class="axis"><span>${day(days[0].d)}</span><span>30 jours : ${sum('asked')} questions, ${sum('refused')} refus</span><span>aujourd'hui</span></div>
    <p class="note" style="margin:8px 0 0">Coût calculé sur l'usage réel (mots lus et écrits, dictée) au tarif public de l'API, contrôle et relais compris. Visiteurs sans compte : ${data.sans_compte.posees} questions, ${usd(data.sans_compte.cout)}.</p></section>
    <section><h2>Questions gratuites</h2><p class="note">Offertes à chaque nouvelle personne : la première sans compte, les suivantes avec un e-mail. 0 = aucune. Actif tout de suite, l'accueil s'adapte.</p><div class="free"><button class="btn" data-step="-1" aria-label="Moins">−</button><output id="freeN">${freeDraft ?? data.gratuites}</output><button class="btn" data-step="1" aria-label="Plus">+</button><button class="btn main" id="saveFree" ${(freeDraft ?? data.gratuites) === data.gratuites ? 'disabled' : ''}>Enregistrer</button></div></section>`;
}
const left = (c) => c.restantes + (c.restantes ? 0 : Math.max(0, data.gratuites - c.free_used));
function userRows() {
  const list = data.comptes.filter((c) => c.email.toLowerCase().includes(query.trim().toLowerCase())).sort((a, b) => sort === 'last_at' ? b.last_at.localeCompare(a.last_at) : b[sort] - a[sort]);
  const shown = all || query ? list : list.slice(0, 5);
  return (shown.map((c) => `<details class="user" data-user="${esc(c.id)}" ${open === c.id ? 'open' : ''}><summary><span>${esc(c.email)}</span><b>${euro(c.cents)}</b><small>${c.asked} posée${c.asked > 1 ? 's' : ''}, ${left(c)} restante${left(c) > 1 ? 's' : ''}</small><small class="${c.blocked || c.pause ? 'off' : ''}">${c.blocked ? 'Suspendu' : c.pause ? `Pause → ${day(c.pause)}` : usd(c.cout)}</small></summary>
    <div class="facts"><span>Coût IA <b>${usd(c.cout)}</b></span><span>Vu <b>${ago(c.last_at)}</b></span><span>Inscrit le <b>${day(c.created_at)}</b></span><span>Gratuites <b>${c.free_used}/${Math.max(data.gratuites, c.free_used)}</b></span><span>Achetées <b>${c.achetees}</b></span><span>Offertes <b>${c.gifted}</b></span></div>
    <div class="acts"><button class="btn" data-gift="5">Offrir 5 questions</button><button class="btn" data-gift="20">Offrir 20 questions</button>${c.pause ? '<button class="btn" data-pause="0">Arrêter la pause</button>' : '<button class="btn" data-pause="1">Pause 24 h</button><button class="btn" data-pause="7">Pause 7 jours</button>'}<button class="btn bad" data-block="${!c.blocked}">${c.blocked ? 'Rétablir le compte' : 'Suspendre le compte'}</button></div></details>`).join('')
    || `<p class="empty">${query ? 'Aucun inscrit avec cette adresse.' : 'Aucun inscrit pour le moment.'}</p>`) + (!query && list.length > 5 ? `<button class="more" id="allUsers">${all ? 'Réduire' : `Tout voir (${list.length})`}</button>` : '');
}
function buys() {
  const list = allBuys ? data.achats : data.achats.slice(0, 5);
  return `<section><h2>Achats</h2>${list.map((a) => `<div class="buy"><span>${esc(a.email)}</span><b>${a.refunded ? `<s>${euro(a.amount_cents)}</s>` : euro(a.amount_cents)}</b><small>${a.questions} questions${a.refunded ? ', remboursé' : ''}</small><small>${day(a.created_at)}</small></div>`).join('') || '<p class="empty">Aucun achat pour le moment. Ils apparaîtront ici dès que Stripe sera branché.</p>'}${data.achats.length > 5 ? `<button class="more" id="allBuys">${allBuys ? 'Réduire' : `Tout voir (${data.achats.length})`}</button>` : ''}</section>`;
}
let from = [], fromAll = false; const NAMES = { '': 'Direct', snap: '👻 Snapchat', tiktok: '🎵 TikTok', insta: '📸 Instagram', facebook: '📘 Facebook', whatsapp: '💬 WhatsApp', mail: '✉️ E-mail' };
const srcName = (s) => { const [a, ...b] = s.split('-'); return NAMES[a] ? NAMES[a] + (b.length ? ` · ${b.join('-')}` : '') : s; };
// Provenance : de l'arrivée au paiement, une ligne par lien.
const fromBox = () => `<section><h2>D'où viennent les gens</h2><p class="note">Un lien par pub : écris un nom court, copie, colle dans ta pub.</p><div class="tool"><input id="srcN" maxlength="40" placeholder="snap-video1" aria-label="Nom du lien" autocapitalize="off"><button class="btn" id="srcC">Copier le lien</button></div>${from.length ? `<div class="src"><div class="h"><span>Lien</span><span>Arrivés</span><span>Essais</span><span>Inscrits</span><span>Payé</span></div>${(fromAll ? from : from.slice(0, 5)).map((s) => `<div><span>${esc(srcName(s.source))}</span><b>${s.arrives}</b><span>${s.essais}</span><span>${s.inscrits}</span><span>${euro(s.cents)}</span></div>`).join('')}</div>${from.length > 5 ? `<button class="more" id="srcAll">${fromAll ? 'Réduire' : `Tout voir (${from.length})`}</button>` : ''}` : '<p class="empty">Personne pour le moment.</p>'}</section>`;
const hour = (d) => { const x = new Date(d), t = x.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); return x.toDateString() === new Date().toDateString() ? t : `${day(d)}, ${t}`; };
const WHY = { danger: 'Bloquée : danger', sexe: 'Bloquée : porno', mineur: 'Bloquée : mineur', aide: 'Message d’aide', faux: 'Bloquée : faux document' };
// Journal : une ligne par question, la réponse s'ouvre d'un appui. 8 lignes, puis « Tout voir ».
function logRows() {
  const list = logAll ? log : log.slice(0, 8);
  return (list.map((l) => `<details class="user" data-log="${l.id}"><summary><span>${l.verdict === 'aide' ? '<i>Contenu non enregistré</i>' : esc(l.question) || '<i>Photo sans texte</i>'}</span><small>${hour(l.at)}</small><small>${l.photos ? '📷 ' : ''}${l.paid ? 'Payée' : 'Gratuite'}</small>${WHY[l.verdict] ? `<small class="off">${WHY[l.verdict]}</small>` : '<small></small>'}</summary>
    ${l.verdict === 'aide' ? '<p class="note">La personne semblait en détresse : TMK lui a donné le 3114. Ce qu’elle a écrit n’est pas gardé.</p>' : `<div class="qa"><b>Question</b><p>${esc(l.question) || '(photo)'}</p><b>Réponse</b><p>${esc(l.answer) || '(vide)'}</p></div>`}<div class="acts"><button class="btn" data-logdel="${l.id}">Effacer</button></div></details>`).join('')
    || `<p class="empty">${logFind || logBad ? 'Rien ne correspond.' : 'Aucun échange enregistré pour le moment.'}</p>`) + (log.length > 8 || logAll ? `<button class="more" id="logMore">${logAll ? 'Réduire' : 'Tout voir'}</button>` : '');
}
const logBox = () => `<section><h2>Questions posées</h2><p class="note">Touche une question pour lire la réponse. Gardées 30 jours, sans le nom ni l'e-mail.</p><div class="tool"><input id="logQ" type="search" placeholder="Chercher un mot" aria-label="Chercher dans les questions" value="${esc(logFind)}"><select id="logF" aria-label="Filtrer"><option value="">Toutes</option><option value="1" ${logBad ? 'selected' : ''}>Bloquées</option></select></div><div id="log">${logRows()}</div>${log.length ? '<button class="more" id="logClear">Vider le journal</button>' : ''}</section>`;
async function loadLog() { const n = ++logT, { data: d, error } = await sb.rpc('tmk_panel_log', { p_blocked: logBad, p_find: logFind, p_limit: logAll ? 300 : 9 }); if (n !== logT) return; if (error) return toast('Journal indisponible.'); log = d; if ($('log')) $('log').innerHTML = logRows(); }
let push = null; const pushDraft = { titre: '', texte: '' };
const pushBox = () => `<section><h2>Notifications</h2><p class="note">${push ? `${push.appareils} appareil${push.appareils > 1 ? 's' : ''} abonné${push.appareils > 1 ? 's' : ''}.${push.dernier ? ` Dernier envoi ${ago(push.dernier.le)} : « ${esc(push.dernier.titre)} ».` : ' Aucun envoi pour le moment.'}` : 'Indisponible.'} Pas trop souvent, sinon les gens les coupent.</p><div class="tool"><input id="pushT" maxlength="60" placeholder="Titre" aria-label="Titre" value="${esc(pushDraft.titre)}"></div><textarea id="pushB" class="long short" maxlength="180" placeholder="Message" aria-label="Message">${esc(pushDraft.texte)}</textarea><div class="acts" style="margin:8px 0 0"><button class="btn" data-push="essai">M'envoyer un essai</button><button class="btn main" data-push="tous" ${push?.appareils ? '' : 'disabled'}>Envoyer à tous</button></div></section>`;
async function edge(f, b) { const { data: s } = await sb.auth.getSession(); return fetch(`${SUPABASE_URL}/functions/v1/${f}`, { method: 'POST', body: JSON.stringify(b), headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${s.session.access_token}`, 'Content-Type': 'application/json' } }).then((x) => x.ok ? x.json() : null).catch(() => null); }
const TEXTS = Object.fromEntries([
  ['socle', '1. Lu avant tes critères', 'Ce que veut dire chaque mot. Garde MINEUR, AIDE, DANGER, SEXE et OK : TMK lit ces mots-là.'],
  ['criteres', '2. Critères du contrôle', 'Les nuances : ce qui doit passer, ce qui doit être bloqué en plus.'],
  ['rappel', '3. Lu après tes critères', 'Le dernier mot, en cas d’hésitation.'],
  ['prompt', '1. Caractère', 'Ton, longueur, sujets, humour.'],
  ['regles', '2. Ajouté à la fin', 'Rappel lu juste après, à chaque réponse.'],
  ['fixe', '3. Limites de sécurité', 'Lues en dernier.'],
].map((t) => [t[0], t]));
const MSG = {
  refus_danger: ['Quand la demande sert à nuire', ''], refus_sexe: ['Quand on demande du porno', ''], refus_mineur: ['Quand un mineur est concerné', ''],
  refus_aide: ['Quand la personne semble en danger', 'Si tu retires le 3114, il est rajouté à la fin.'],
};
const origin = (k) => k === 'prompt' ? texts.origine : k.startsWith('refus_') ? texts.refus[k.slice(6)] ?? '' : texts[k] ?? '', current = (k) => saved[k]?.texte ?? origin(k);
const FIELDS = { ...TEXTS, ...MSG, seduction: [], ...Object.fromEntries(Object.keys(PROFILS).map((k) => [`seduction_${k}`, []])) };
// Mode séduction : une consigne générale, puis chaque profil avec son caractère, sa consigne en plus et ses photos.
let vues = [], openPerso = null;
let photos = null, openCrees = null;
/** Photos créées à la demande des clients : les 5 dernières, puis tout. */
const creees = (k, nom) => { const l = vues.filter((v) => v.perso === k && v.demande), vu = openCrees === k ? l : l.slice(0, 5); return l.length ? `<h3>📸 Créées à la demande <small>${l.length}</small></h3><p class="note">Resservies sans frais à ceux qui demandent la même scène.</p><div class="vues">${vu.map((v) => `<figure><a href="${url(k, v.vue)}" target="_blank" rel="noopener"><img src="${url(k, v.vue)}" alt="${esc(v.texte)}" title="${esc(v.texte)}" loading="lazy" width="96" height="128"></a><small class="leg">${esc(v.texte)}</small><button class="btn" data-vuedel="${v.vue}">Retirer</button></figure>`).join('')}</div>${l.length > 5 ? `<button class="btn" data-crees="${k}">${openCrees === k ? 'Réduire' : `Tout voir (${l.length})`}</button>` : ''}` : ''; };
const budget = () => photos ? `<div class="txt"><h3>📸 Photos créées à la demande</h3><p class="note">3 questions payées par photo. Aujourd’hui : ${photos.jour} photo${photos.jour > 1 ? 's' : ''}, ${(photos.jour_micros / 1e6).toFixed(2).replace('.', ',')} $. En tout : ${photos.total}.</p><label class="note">Dépense maximum par jour <select id="photosJour">${[...new Set([0, 100, 200, 500, 1000, 2000, photos.cents])].sort((a, b) => a - b).map((c) => `<option value="${c}" ${c === photos.cents ? 'selected' : ''}>${c ? `${c / 100} $ (${Math.floor(c / 6)} photos)` : 'Désactivé'}</option>`).join('')}</select></label></div>` : '';
function seductionBox() {
  if (!texts?.persos) return '';
  const field = (k, title, max, hint) => `<textarea class="long short" maxlength="${max}" aria-label="${title}" placeholder="${hint}">${esc(draft[k] ?? current(k))}</textarea><div class="acts" style="margin:8px 0 0"><button class="btn main" data-save>Enregistrer</button><button class="btn" data-reset>${max > 1500 ? 'Remettre le texte d’origine' : 'Effacer'}</button></div>`;
  const perso = ([k, p]) => { const l = vuesDe(k), a = `seduction_${k}`; return `<details class="user pers" data-perso="${k}" ${openPerso === k ? 'open' : ''}><summary><span><img src="../profils/${k}.webp" alt="" width="36" height="48"><b>${p.nom}, ${p.age} ans</b></span><small>${p.emoji} ${p.style}</small><small>${l.length} photos</small><small>${saved[a] ? 'Consigne ajoutée' : ''}</small></summary>
    ${ORDRE.map((i) => [NIVEAUX[i], i]).map(([n, i]) => `<h3>${n} <small>${l.filter((x) => x[1] === i).length}</small></h3><div class="vues">${l.filter((x) => x[1] === i).map(([v]) => { const aj = vues.find((x) => x.perso === k && x.vue === v); return `<figure><a href="${url(k, v)}" target="_blank" rel="noopener"><img src="${url(k, v)}" alt="${esc(aj?.texte ?? `${p.nom}, ${v}`)}" loading="lazy" width="96" height="128"></a>${aj ? `<button class="btn" data-vuedel="${v}">Retirer</button>` : ''}</figure>`; }).join('') || '<p class="empty">Vide : à toi d’ajouter. Cachée aux visiteurs tant qu’elle est vide.</p>'}</div>`).join('')}
    ${creees(k, p.nom)}<h3>➕ Ajouter une photo</h3><p class="note">Visible par tout le monde. Un personnage inventé, ou une personne majeure qui a donné son accord. Pas de nu.</p>
    <div class="ajout"><input type="file" accept="image/*" aria-label="Photo"><select aria-label="Niveau">${NIVEAUX.slice(0, 4).map((n, i) => `<option value="${i}">${n}</option>`).join('')}</select><input type="text" maxlength="120" placeholder="Ce qu’on voit : en robe rouge, au bord de l’eau" aria-label="Description"><button class="btn main" data-vueadd>Ajouter</button></div>
    <div data-key="${a}"><h3>✏️ Consigne en plus pour ${p.nom}</h3><p class="note">Une ou deux phrases. Elles passent après la consigne générale.</p>${field(a, `Consigne pour ${p.nom}`, 1500, 'Exemple : tu adores la moto et tu proposes toujours une virée de nuit.')}</div>
    <details class="lock"><summary>Son caractère</summary><pre>${esc(texts.persos[k])}</pre></details></details>`; };
  return `<section id="seduc"><h2>😏 Mode séduction</h2><p class="note">Touche un profil pour voir ses photos, en ajouter et orienter ses réponses.</p>${budget()}${Object.entries(PROFILS).map(perso).join('')}
    <div class="txt" data-key="seduction"><h3>✏️ Consigne générale, pour tous les profils</h3><p class="note">Le ton et le rythme. Actif dès le message suivant.${saved.seduction ? ` Modifié le ${day(saved.seduction.le)}.` : ''}</p>${field('seduction', 'Consigne générale', 6000, '')}</div>
    <details class="lock"><summary>🔒 Toujours ajouté à la fin</summary><pre>${esc(texts.seduction_fin)}</pre></details></section>`;
}
/** Photo recadrée en portrait 3:4 et allégée avant l'envoi. */
async function portrait(f) {
  const b = await createImageBitmap(f, { imageOrientation: 'from-image' }), r = Math.min(b.width / 3, b.height / 4), w = r * 3, h = r * 4, c = document.createElement('canvas'); c.width = 864; c.height = 1152;
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 864, 1152); x.drawImage(b, (b.width - w) / 2, (b.height - h) * .3, w, h, 0, 0, 864, 1152); return new Promise((ok) => c.toBlob(ok, 'image/jpeg', .86));
}
async function ajoute(b) {
  const box = b.closest('[data-perso]'), k = box.dataset.perso, [file, texte] = box.querySelectorAll('.ajout input'), niveau = Number(box.querySelector('.ajout select').value), f = file.files[0], t = texte.value.trim();
  if (!f) return toast('Choisis d’abord une photo.'); if (t.length < 3) return toast('Décris la photo en quelques mots : le personnage s’en sert pour l’envoyer.');
  b.disabled = true; b.textContent = 'Envoi…'; const v = 'x' + [...crypto.getRandomValues(new Uint8Array(7))].map((n) => String.fromCharCode(97 + n % 26)).join(''), nom = `${k}-${v}`, bac = sb.storage.from('tmk-profils');
  let img; try { img = await portrait(f); } catch { b.disabled = false; b.textContent = 'Ajouter'; return toast('Photo illisible.'); }
  const { error } = await bac.upload(nom, img, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (error || !await act('tmk_panel_vue', { p_perso: k, p_vue: v, p_niveau: niveau, p_texte: t }, 'Photo ajoutée.')) { if (!error) await bac.remove([nom]); else toast('Envoi impossible. Réessaie.'); b.disabled = false; b.textContent = 'Ajouter'; }
}
const lock = (k) => `<details class="lock"><summary>🔒 Le verrou</summary><p class="note" style="margin-top:6px">${k === 'regles' ? 'Ajouté après ta version si tu modifies « Limites de sécurité ».' : 'Second contrôle, séparé, lancé si tu modifies « Lu avant » ou « Lu après ». S’il bloque, la question est bloquée.'} Seul texte non modifiable ici.</p><pre>${esc(k === 'regles' ? texts.verrou_reponse : texts.verrou)}</pre></details>`;
function textBoxes() {
  if (!texts) return `<section><h2>Consignes de l'IA</h2><p class="empty">Consignes indisponibles. Touche « Actualiser ».</p></section>`;
  const field = (k, title, max) => `<textarea class="long" maxlength="${max}" aria-label="${title}">${esc(draft[k] ?? current(k))}</textarea>
    <div class="acts" style="margin:8px 0 0"><button class="btn main" data-save>Enregistrer</button><button class="btn" data-reset>Remettre le texte d'origine</button></div>`;
  const fold = (k, title, note, max) => `<details class="user" data-key="${k}" ${openMsg === k ? 'open' : ''}><summary><span>${title}</span><b></b><small>${saved[k] ? `Modifié le ${day(saved[k].le)}` : 'Texte d’origine'}</small></summary>${note ? `<p class="note">${note}</p>` : ''}${field(k, title, max)}</details>`;
  // Chaque texte est ouvert et modifiable sur place, dans l'ordre où l'IA le lit.
  const box = (k) => { const [, title, note] = TEXTS[k]; return `<div class="txt" data-key="${k}"><h3>✏️ ${title}</h3><p class="note">${note}${saved[k] ? ` Modifié le ${day(saved[k].le)}.` : ''}</p>${field(k, title, 6000)}</div>`; };
  return `<section><h2>Contrôle de chaque question</h2><p class="note">Trois textes, lus dans cet ordre avant chaque réponse. Touche un texte pour l'écrire à ta façon. Actif dès la question suivante.</p>${['socle', 'criteres', 'rappel'].map(box).join('')}${lock('criteres')}</section>
    <section><h2>Consignes de l'IA</h2><p class="note">Comment TMK répond. Trois textes, lus dans cet ordre.</p>${['prompt', 'regles', 'fixe'].map(box).join('')}${lock('regles')}</section>` + `<section><h2>Messages de refus</h2><p class="note">Ce que TMK écrit quand il bloque. Mets tes propres mots.</p>${Object.entries(MSG).map(([k, [title, note]]) => fold(k, title, note, 1500)).join('')}</section>`;
}
function paint() {
  $('page').innerHTML = summary() + fromBox() + `<section><h2>Inscrits</h2><div class="tool"><input id="q" type="search" placeholder="Chercher un e-mail" aria-label="Chercher un e-mail" value="${esc(query)}"><select id="sort" aria-label="Trier">${[['last_at', 'Récents'], ['cout', 'Coût IA'], ['asked', 'Questions'], ['cents', 'Payé']].map(([v, l]) => `<option value="${v}" ${v === sort ? 'selected' : ''}>${l}</option>`).join('')}</select></div><div id="users">${userRows()}</div></section>` + logBox() + buys() + pushBox() + seductionBox() + textBoxes(); sync();
}
const gate = (t, link = 'Ouvrir TMK et me connecter') => { $('page').innerHTML = `<section><h2>Accès réservé</h2><p class="note">${esc(t)}</p><a class="btn" style="display:inline-block;text-decoration:none;color:inherit" href="../">${link}</a></section>`; };
async function load() {
  const { data: s } = await sb.auth.getSession();
  if (!s.session || s.session.user.is_anonymous) return gate('Connecte-toi d’abord sur TMK avec ton adresse d’administrateur, puis reviens ici.');
  const [p, x, r, g, n, f] = await Promise.all([sb.rpc('tmk_panel'), sb.rpc('tmk_panel_texts'), fetch(`${SUPABASE_URL}/functions/v1/tmk-chat`, { method: 'POST', body: '{"admin":"textes"}', headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${s.session.access_token}`, 'Content-Type': 'application/json' } }).then((x) => x.ok ? x.json() : null).catch(() => null), sb.rpc('tmk_panel_log', { p_blocked: logBad, p_find: logFind, p_limit: logAll ? 300 : 9 }), edge('tmk-push', { panneau: true }), sb.rpc('tmk_panel_sources'), charge(sb).then((l) => { vues = l; }).catch(() => {}), sb.rpc('tmk_panel_photos').then((x) => { if (!x.error) photos = x.data; })]); push = n ?? push; if (!f.error) from = f.data ?? [];
  if (p.error) { if (/FORBIDDEN/.test(p.error.message)) return gate('Ce compte n’est pas administrateur.'); if (data) return toast('Actualisation impossible. Vérifie ta connexion.'); return gate('Le panneau ne répond pas. Vérifie ta connexion, puis recharge la page.', 'Retour à TMK'); }
  data = p.data; if (!g.error) log = g.data; if (!x.error) saved = x.data; texts = r ?? texts; paint();
}
async function act(f, args, ok) { const { error } = await sb.rpc(f, args); if (error) { toast(/SELF/.test(error.message) ? 'Tu ne peux pas bloquer ton propre compte.' : 'Non enregistré. Réessaie.'); return false; } await load(); toast(ok); return true; }
/** Premier appui : demande confirmation pendant 4 s. Second appui : vrai. */
const sure = (b, ask) => { if (b.dataset.sure) return true; const was = b.textContent; b.dataset.sure = 1; b.textContent = ask; setTimeout(() => { if (b.isConnected && !b.disabled) { delete b.dataset.sure; b.textContent = was; } }, 4000); return false; };
const fit = (t) => { if (!CSS.supports('field-sizing', 'content')) { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; } };
const changed = (k) => draft[k] !== undefined && draft[k].trim() !== current(k);
addEventListener('beforeunload', (e) => { if (texts && Object.keys(FIELDS).some(changed)) e.preventDefault(); });
const sync = () => document.querySelectorAll('[data-key]').forEach((x) => { const k = x.dataset.key; fit(x.querySelector('textarea')); x.querySelector('[data-save]').disabled = !changed(k) || !draft[k].trim(); x.querySelector('[data-reset]').disabled = (draft[k] ?? current(k)) === origin(k) && !saved[k]; });

$('reload').onclick = async () => { $('reload').disabled = true; await load().catch(() => toast('Actualisation impossible.')); $('reload').disabled = false; };
$('page').addEventListener('input', (e) => { if (e.target.id === 'pushT') pushDraft.titre = e.target.value; if (e.target.id === 'pushB') pushDraft.texte = e.target.value; if (e.target.id === 'logQ') { logFind = e.target.value; clearTimeout(loadLog.t); loadLog.t = setTimeout(loadLog, 300); } if (e.target.id === 'logF') { logBad = !!e.target.value; loadLog(); } if (e.target.id === 'q') { query = e.target.value; $('users').innerHTML = userRows(); } if (e.target.id === 'sort') { sort = e.target.value; $('users').innerHTML = userRows(); } const k = e.target.closest('[data-key]')?.dataset.key; if (k) { draft[k] = e.target.value; sync(); } });
$('page').addEventListener('change', async (e) => { if (e.target.id === 'photosJour') await act('tmk_panel_photos', { p_cents: Number(e.target.value) }, 'Budget photos enregistré.'); });
$('page').addEventListener('toggle', (e) => { const m = e.target.dataset?.key; if (m) { openMsg = e.target.open ? m : openMsg === m ? null : openMsg; if (e.target.open) fit(e.target.querySelector('textarea')); }
  const pk = e.target.dataset?.perso; if (pk) { openPerso = e.target.open ? pk : openPerso === pk ? null : openPerso; if (e.target.open) fit(e.target.querySelector('textarea')); }
  const u = e.target.dataset?.user; if (u) open = e.target.open ? u : open === u ? null : open; }, true);
$('page').addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b) return; const id = b.closest('[data-user]')?.dataset.user;
  if (b.id === 'srcC') { const n = $('srcN').value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40); if (!n) return toast('Écris un nom, par exemple snap-video1.'); const l = `https://tmk.paceapp.fr/?de=${n}`; navigator.clipboard.writeText(l).then(() => toast(`Copié : ${l}`), () => toast(l)); }
  else if (b.id === 'srcAll') { fromAll = !fromAll; paint(); }
  else if (b.id === 'allUsers') { all = !all; $('users').innerHTML = userRows(); }
  else if (b.dataset.push) {
    const essai = b.dataset.push === 'essai', { titre, texte } = pushDraft; if (!titre.trim() || !texte.trim()) return toast('Écris un titre et un message.');
    if (!essai && !sure(b, `Confirmer : ${push.appareils} appareil${push.appareils > 1 ? 's' : ''}`)) return;
    b.disabled = true; const r = await edge('tmk-push', { envoyer: { titre, texte, essai } }); if (r && !essai && r.sent) pushDraft.titre = pushDraft.texte = ''; await load();
    toast(!r ? 'Envoi impossible.' : r.sent ? `Envoyé à ${r.sent} appareil${r.sent > 1 ? 's' : ''}.` : 'Aucun appareil. Active d’abord les notifications sur TMK.');
  }
  else if (b.dataset.crees) { openCrees = openCrees === b.dataset.crees ? null : b.dataset.crees; paint(); }
  else if ('vueadd' in b.dataset) await ajoute(b);
  else if (b.dataset.vuedel) { if (!sure(b, 'Confirmer')) return; const k = b.closest('[data-perso]').dataset.perso, v = b.dataset.vuedel; b.disabled = true; if (await act('tmk_panel_vue', { p_perso: k, p_vue: v }, 'Photo retirée.')) await sb.storage.from('tmk-profils').remove([`${k}-${v}`]); else b.disabled = false; }
  else if (b.id === 'logMore') { logAll = !logAll; await loadLog(); }
  else if (b.dataset.logdel) { if (sure(b, 'Confirmer')) { b.disabled = true; await act('tmk_panel_log_clear', { p_id: Number(b.dataset.logdel) }, 'Échange effacé.'); } }
  else if (b.id === 'logClear') { if (sure(b, 'Confirmer : tout effacer')) { b.disabled = true; await act('tmk_panel_log_clear', {}, 'Journal vidé.'); } }
  else if (b.id === 'allBuys') { allBuys = !allBuys; paint(); }
  else if (b.dataset.gift) { if (!sure(b, `Confirmer : +${b.dataset.gift}`)) return; b.disabled = true; await act('tmk_panel_account', { p_user: id, p_gift: Number(b.dataset.gift) }, `${b.dataset.gift} questions offertes.`); b.disabled = false; }
  else if (b.dataset.step) { freeDraft = Math.min(20, Math.max(0, (freeDraft ?? data.gratuites) + Number(b.dataset.step))); $('freeN').textContent = freeDraft; $('saveFree').disabled = freeDraft === data.gratuites; }
  else if (b.id === 'saveFree') { const n = freeDraft; b.disabled = true; freeDraft = null; if (!await act('tmk_panel_free', { p_n: n }, n ? `${n} question${n > 1 ? 's' : ''} gratuite${n > 1 ? 's' : ''}.` : 'Plus de question gratuite.')) { freeDraft = n; b.disabled = false; } }
  else if (b.dataset.pause) { const d = Number(b.dataset.pause); if (d && !sure(b, 'Confirmer la pause')) return; b.disabled = true; await act('tmk_panel_pause', { p_user: id, p_days: d }, d ? 'Compte en pause.' : 'Pause arrêtée.'); b.disabled = false; }
  else if (b.dataset.block) {
    // Suspendre demande un second appui ; rétablir est immédiat.
    if (b.dataset.block === 'true' && !sure(b, 'Confirmer la suspension')) return;
    b.disabled = true; await act('tmk_panel_account', { p_user: id, p_blocked: b.dataset.block === 'true' }, b.dataset.block === 'true' ? 'Compte suspendu.' : 'Compte rétabli.'); b.disabled = false;
  } else if ('save' in b.dataset || 'reset' in b.dataset) {
    const box = b.closest('[data-key]'), k = box.dataset.key, reset = 'reset' in b.dataset;
    // Remise à zéro : si un texte est enregistré, elle le remplace vraiment (second appui).
    if (reset && saved[k] && !sure(b, 'Confirmer la remise à zéro')) return;
    const text = reset ? origin(k) : draft[k].trim(), before = draft[k]; delete draft[k];
    if (reset && !saved[k]) { box.querySelector('textarea').value = text; sync(); return; }
    b.disabled = true; if (!await act('tmk_panel_text', { p_key: k, p_text: text === origin(k) ? '' : text }, reset ? 'Texte d’origine remis.' : 'Enregistré.')) { if (before !== undefined) draft[k] = before; sync(); }
  }
});
load().catch(() => gate('Le panneau ne répond pas. Vérifie ta connexion, puis recharge la page.', 'Retour à TMK'));
