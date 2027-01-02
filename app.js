import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.1/+esm';
import { marked } from 'https://cdn.jsdelivr.net/npm/marked@15.0.7/+esm';
import DOMPurify from 'https://cdn.jsdelivr.net/npm/dompurify@3.2.4/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { Install, paintApp, Push, seen, setup, tour } from './bienvenue.js?v=1.36';
import { avecPhotos, charge, envoyees, etiquette, persoDe, profils, PROFILS, sansGestes, sansPhotos, inedite } from './seduction.js?v=1.36';
import { changements, coupe, Docs, sansDoc } from './docs.js?v=1.36';
import { Lire } from './lire.js?v=1.36';
import { dictee } from './voix.js?v=1.36';
import { Hist } from './historique.js?v=1.36';

// Version : à augmenter à chaque mise en ligne, avec une ligne ci-dessous (8 au plus) ET `?v=` dans index.html, admin/index.html et les imports de bienvenue.js, voix.js et historique.js.
const VERSION = '1.36';
const VERSIONS = [
  ['1.36', '02/01/2027 01:20', 'Séduction : nouveau niveau Glamour pour les 7 filles'],
  ['1.35', '02/01/2027 00:45', 'Séduction : jamais deux fois la même photo dans une discussion'],
  ['1.34', '01/01/2027 23:10', 'Séduction : demande la photo que tu veux, elle est créée pour toi'],
  ['1.33', '01/01/2027 22:40', 'Séduction : deux photos de plus pour chaque fille, en robe de dentelle'],
  ['1.32', '01/01/2027 22:30', 'Séduction : une photo demandée est envoyée tout de suite'],
  ['1.31', '01/01/2027 19:35', 'Mode séduction : Victoria arrive'],
  ['1.30', '01/01/2027 19:25', 'Mode séduction : Yasmine arrive'],
  ['1.29', '01/01/2027 19:20', 'Écouter : une vraie voix. Discussions à renommer, avec la photo du personnage'],
];
const sb = createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = (id) => document.getElementById(id);
const ADMIN = 'baziventillateur@gmail.com';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const md = (t) => DOMPurify.sanitize(marked.parse(t, { breaks: true }), { FORBID_TAGS: ['img', 'style', 'form', 'input', 'button', 'textarea', 'select', 'iframe', 'video', 'audio'], FORBID_ATTR: ['style', 'id', 'name', 'class'], ALLOW_DATA_ATTR: false });
DOMPurify.addHook('afterSanitizeAttributes', (n) => { if (n.tagName === 'A') { n.target = '_blank'; n.rel = 'noopener noreferrer'; } });
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('tmk.' + k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('tmk.' + k, JSON.stringify(v)); return true; } catch { return false; } } };

let chats = store.get('chats', []), id = null, shots = [], piece = null, busy = null, account = { free_used: 0, paid: 0, adult_at: null }, FREE = store.get('gratuites', 3), user = null, waiting = null;
chats.forEach((c, i) => { c.at ??= Date.now() - (i + 1) * 60_000; });
const chat = () => chats.find((c) => c.id === id);
const nus = () => chats.map((c) => ({ ...c, turns: c.turns.map(({ images, ...t }) => (images?.length ? { ...t, photos: images.length } : t)) }));
const save = () => { chats = chats.slice(0, 200); const plain = nus(); while (!store.set('chats', plain) && plain.length > 1) plain.pop(); };
const toast = (t) => { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => $('toast').classList.remove('on'), 3200); };
const known = () => user && !user.is_anonymous && user.email;
// Gratuites : chiffre du serveur, qui reconnaît aussi une fenêtre privée. null = pas encore répondu.
let free = null, freeAfter = 0;
const remaining = () => account.paid || (free ?? 1);
async function freeLeft() { if (!user) return; const r = await call('tmk-chat', { etat: true }).catch(() => null), d = r?.ok ? await r.json().catch(() => null) : null; if (d && Number.isInteger(d.libres)) { free = d.libres; freeAfter = d.ensuite; } }

// Provenance (« ?de=snap ») : gardée 30 jours sur l'appareil, puis notée une seule fois au premier passage.
{ const q = new URLSearchParams(location.search), d = (q.get('de') || q.get('utm_source') || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40); if (d && !store.get('source', null)) store.set('source', { d, le: Date.now() }); if (q.has('de')) { q.delete('de'); history.replaceState(null, '', location.pathname + (q.size ? '?' + q : '')); } }
async function origine() { const o = store.get('source', null); if (!o || !user || o.pour === user.id) return; if (Date.now() - o.le > 30 * 864e5) return store.set('source', null); const { error } = await sb.rpc('tmk_visit', { p_source: o.d }); if (!error) store.set('source', { ...o, pour: user.id }); }

// Venu d'une pub ou d'un mail : pas de présentation, le tchat tout de suite et des questions qui partent en un appui (les 18 ans sont demandés à l'envoi).
const DIRECT = !!store.get('source', null) && !seen() && !chats.length;
const PRETES = ['🔥 Clashe mon pote toujours en retard', '💔 Pourquoi mon ex revient toujours ?', '😶 Dis-moi une vérité que personne n’ose dire', '💸 Riche avant 30 ans : possible ou du vent ?'];
const accueilDirect = () => `<div class="hello"><div class="hero"><h2>Demande-lui ce que les autres IA esquivent.</h2><p>Touche une question, ou écris la tienne.</p></div><div class="ideas">${PRETES.map((q) => `<button data-prete="${esc(q.replace(/^\S+ /, ''))}">${q}</button>`).join('')}</div><div class="puces">${etiquette()}<button class="modsed" data-joindre>📄 Modifier un document</button></div></div>`;

// ── Affichage ──
/** Discussion avec un personnage : sa photo remplace l'émoji du titre d'origine. */
const visage = (c) => { const k = persoDe(c); return k ? `<img class="av" src="profils/${k}.webp" alt="" width="24" height="24">` : ''; };
const titre = (c) => { const p = PROFILS[persoDe(c)]; return p && c.title === `${p.emoji} ${p.nom}` ? p.nom : c.title; };
function paintSide() {
  $('list').innerHTML = chats.map((c) => `<div class="it ${c.id === id ? 'on' : ''}"><button data-open="${esc(c.id)}">${visage(c)}<span>${esc(titre(c))}</span></button><button class="ic" data-gerer="${esc(c.id)}" aria-label="Renommer ou supprimer ${esc(titre(c))}">⋯</button></div>`).join('');
  $('hint').textContent = `${known() && !Hist.coupe ? 'Ton historique te suit sur tous tes appareils.' : 'Ton historique reste sur cet appareil.'} L’équipe peut lire les échanges, sans ton nom.`; $('me').textContent = known() ? user.email : 'Se connecter'; $('admin').hidden = !known() || user.email.toLowerCase() !== ADMIN;
  const pill = $('left'), was = pill.textContent;
  // Sans compte, on annonce le total offert : la première tout de suite, les autres avec l'e-mail.
  const n = account.paid || remaining() + (known() ? 0 : freeAfter); pill.hidden = !account.paid && free === null; $('left').textContent = account.paid ? `${n} question${n > 1 ? 's' : ''}` : n ? `${n} gratuite${n > 1 ? 's' : ''}` : 'Débloquer';
  pill.classList.toggle('hot', !n); if (was && was !== pill.textContent) { pill.classList.remove('hit'); void pill.offsetWidth; pill.classList.add('hit'); }
  const ici = chat(); $('title').innerHTML = ici ? `<button data-gerer="${esc(ici.id)}" aria-label="Renommer ou supprimer cette discussion">${visage(ici)}<span>${esc(titre(ici))}</span></button>` : 'TMK, l’IA débridée';
}
const toolsHtml = (t, i, last) => `<button data-copy="${i}">Copier</button><button data-say="${i}">Écouter</button>${last ? '<button data-again>Refaire</button>' : ''}${t.cut ? '<span>Réponse coupée</span>' : ''}`;
/** Photo qui n'existe pas encore : créée seulement si la personne touche le bouton, qui dit le prix. */
const crea = (t, i) => t.creer ? `<button class="crea" data-creer="${i}"${creant === t ? ' disabled' : ''}><span class="di">📸</span><span><b>${creant === t ? 'Photo en cours…' : 'Créer cette photo'}</b><small>${creant === t ? 'Environ 30 secondes' : `« ${esc(t.creer)} »`}</small></span>${creant === t ? '<i class="spin"></i>' : '<em>3 questions</em>'}</button>` : '';
let creant = null;
const carte = (t, i) => crea(t, i) + carteDoc(t, i);
const carteDoc = (t, i) => { const n = t.role === 'assistant' ? changements(t.text).length : 0; return n ? `<div class="dcar"><span class="di">📄</span><span><b>${coupe(t.text) ? 'Document en partie modifié' : 'Ton document est prêt'}</b><small>${n} changement${n > 1 ? 's' : ''} · pour ton usage privé</small></span><button class="go" data-doc="${i}">Télécharger</button></div>` : ''; };
/** Texte montré : sans le bloc d'un document et, avec un personnage, sans gestes racontés. */
const clair = (c, s, fini) => persoDe(c) ? sansGestes(sansDoc(s), fini) : sansDoc(s);
function turnHtml(t, i, last) {
  if (t.role === 'user') return `<div class="u">${(t.images ?? []).map((s) => `<img src="${esc(s)}" alt="Photo envoyée">`).join('')}${!t.images && t.pics?.length ? t.pics.map((p) => `<img data-pic="${esc(p)}" alt="Photo envoyée">`).join('') : !t.images && t.photos ? `<small>📷 ${+t.photos} photo${t.photos > 1 ? 's' : ''}</small>` : ''}${t.text ? `<div class="b">${esc(t.text)}</div>` : ''}</div>`;
  return `<div><div class="a">${avecPhotos(md(clair(chat(), t.text)))}</div>${carte(t, i)}<div class="tools">${toolsHtml(t, i, last)}</div></div>`;
}
function paint() {
  paintSide(); const c = chat(), pk = persoDe(c); $('feed').classList.toggle('duo', !!pk); $('feed').style.setProperty('--av', pk ? `url(${new URL(`profils/${pk}.webp`, location.href).href})` : 'none'); $('text').placeholder = pk ? `Écris à ${PROFILS[pk].nom}…` : 'Demande ce que tu veux…';
  $('feed').innerHTML = !c?.turns.length ? DIRECT && !chats.length ? accueilDirect() : `<div class="hello"><div class="hero"><h2>L’IA débridée.</h2><p>Dis-le comme tu le penses, elle répond sans morale. À la voix ou avec une photo.</p></div><div class="ideas">${[['🔥 Clashe mon pote toujours en retard', 'Clashe mon pote qui arrive toujours en retard, en deux phrases'], ['💡 Démolis mon idée de business', 'Je vais te donner mon idée de business. Dis-moi franchement ce qui ne va pas. Mon idée : '], ['💔 Je reste ou je pars ?', 'Aide-moi à décider si je dois quitter la personne avec qui je suis, et prends position. Voici la situation : ']].map(([c, t]) => `<button data-idea="${esc(t)}">${c}</button>`).join('')}</div><div class="puces">${etiquette()}<button class="modsed" data-joindre>📄 Modifier un document</button></div></div>`
    : c.turns.map((t, i) => turnHtml(t, i, i && i === c.turns.length - 1)).join('');
  $('feed').scrollTop = c?.turns.length ? $('feed').scrollHeight : 0; Hist.montre($('feed'));
}
const problem = (text, label, act) => { const d = document.createElement('div'); d.className = 'err'; d.setAttribute('role', 'alert'); d.textContent = text + ' '; if (label) { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { d.remove(); act(); }; d.append(b); } $('feed').append(d); $('feed').scrollTop = $('feed').scrollHeight; };

// ── Compte ──
async function session() {
  const { data } = await sb.auth.getSession();
  if (data.session) user = data.session.user;
  else { const r = await sb.auth.signInAnonymously(); if (r.error) throw r.error; user = r.data.user; }
}
/** Offre du moment, réglée dans le panneau admin. */
async function offer() { const { data } = await sb.rpc('tmk_free'); if (Number.isInteger(data) && data !== FREE) { FREE = data; store.set('gratuites', FREE); chat()?.turns.length ? paintSide() : paint(); } }
async function refresh() { if (!user) return; const { data } = await sb.from('tmk_accounts').select('free_used, paid, adult_at').eq('user_id', user.id).maybeSingle(); account = data ?? { free_used: 0, paid: 0, adult_at: null }; if (!account.paid) await freeLeft(); paintSide(); }
async function call(fn, body, init = {}) {
  const { data } = await sb.auth.getSession();
  return fetch(`${SUPABASE_URL}/functions/v1/${fn}`, { method: 'POST', body: body instanceof Blob ? body : JSON.stringify(body), signal: init.signal, headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${data.session?.access_token ?? ''}`, 'Content-Type': body instanceof Blob ? body.type || 'audio/webm' : 'application/json' } });
}

// ── Fenêtres ──
const dlg = $('dlg'); dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
function open(html, look = '') { dlg.className = look; dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); dlg.querySelector('[data-close]')?.addEventListener('click', () => dlg.close()); }
function askAdult() {
  open(`<h2>Tu as 18 ans ou plus ?</h2><p>TMK parle de sujets d'adultes sans filtre moral. L'équipe peut lire les échanges, sans ton nom, pour améliorer TMK. En continuant, tu acceptes les <a href="conditions.html" target="_blank">conditions</a>.</p><button class="go" id="yes">J'ai 18 ans ou plus</button><button class="alt" data-close>Non, je quitte</button>`);
  $('yes').onclick = async () => { $('yes').disabled = true; try { await session(); const { error } = await sb.rpc('tmk_adult'); if (error) throw error; await refresh(); dlg.close(); const go = waiting; waiting = null; go?.(); } catch { toast('Pas de connexion. Réessaie.'); $('yes').disabled = false; } };
}
function login(why = 'Reçois un code par e-mail, sans mot de passe.') {
  open(`<h2>Connecte-toi</h2><p>${esc(why)}</p><form id="f"><input id="mail" type="email" required autocomplete="email" placeholder="ton@email.fr" aria-label="E-mail"><button class="go">Recevoir mon code</button></form><button class="alt" data-close>Plus tard</button>`);
  $('f').onsubmit = async (e) => {
    e.preventDefault(); const email = $('mail').value.trim(); const b = e.submitter; b.disabled = true;
    // Visiteur : on rattache l'adresse à sa session. Adresse déjà connue : connexion normale.
    let type = 'email_change', r = user?.is_anonymous ? await sb.auth.updateUser({ email }) : { error: true };
    if (r.error) { type = 'email'; r = await sb.auth.signInWithOtp({ email }); }
    if (r.error) { toast('Code non envoyé. Attends une minute et réessaie.'); b.disabled = false; return; }
    open(`<h2>Ton code</h2><p>Envoyé à ${esc(email)}. Regarde aussi les indésirables.</p><form id="f"><input id="code" class="code" inputmode="numeric" autocomplete="one-time-code" maxlength="8" pattern="[0-9]{6,8}" required aria-label="Code reçu par e-mail"><button class="go">Valider</button></form><button class="alt" id="back">Changer d'adresse</button>`);
    $('code').focus(); $('back').onclick = () => login();
    // Provisoire : Supabase envoie encore 8 chiffres. Une fois « Email OTP length » à 6, remettre maxlength 6 et l'envoi dès le 6e chiffre.
    $('code').oninput = () => { if (/^\d{8}$/.test($('code').value)) $('f').requestSubmit(); };
    $('f').onsubmit = async (ev) => {
      ev.preventDefault(); if ($('f').dataset.on) return; $('f').dataset.on = 1;
      const v = await sb.auth.verifyOtp({ email, token: $('code').value.trim(), type });
      if (v.error) { delete $('f').dataset.on; toast('Code incorrect ou expiré.'); $('code').select(); return; }
      user = v.data.user ?? (await sb.auth.getUser()).data.user; await refresh();
      if (!account.adult_at) { await sb.rpc('tmk_adult'); await refresh(); }
      dlg.close(); origine().catch(() => {}); Hist.sync(true); if (!remaining()) pay(); else toast('Tu es connecté.');
    };
  };
}
const draw = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const LOCK = draw('<rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>');
const BRAND = '<div class="brandline"><img src="icon.svg" alt="" width="30" height="30"><span><b>TMK</b><small>by PaceApp</small></span></div>';
const payShell = (left, right) => `<button class="ic x" data-close aria-label="Fermer">✕</button><div class="payl">${BRAND}${left}</div><div class="payr">${right}</div>`;
// Offres : mêmes valeurs que PACKS dans core.ts, seul le serveur fixe le prix payé.
const PACKS = { p10: { questions: 10, cents: 200 }, p30: { questions: 30, cents: 500, tag: 'Populaire' }, p200: { questions: 200, cents: 2000, tag: 'Économique' } };
let paying = null, pack = 'p30';
const euros = (id) => `${PACKS[id].cents / 100} €`, each = (id) => `${Math.round(PACKS[id].cents / PACKS[id].questions)} c / question`;
const payLabel = () => `Payer ${euros(pack)} · ${PACKS[pack].questions} questions`;
const packCard = (id) => `<label class="pack"><input type="radio" name="pack" value="${id}" ${id === pack ? 'checked' : ''}><span class="pk">${PACKS[id].tag ? `<em>${PACKS[id].tag}</em>` : ''}<strong>${PACKS[id].questions}</strong><span class="q">questions</span><b>${euros(id)}</b><small>${each(id)}</small></span></label>`;
function pay() {
  if (!known()) return login(freeAfter ? `Il te reste ${freeAfter} question${freeAfter > 1 ? 's' : ''} gratuite${freeAfter > 1 ? 's' : ''} : donne ton e-mail pour ${freeAfter > 1 ? 'les' : 'la'} débloquer.` : FREE ? 'Tes questions gratuites sont utilisées. Connecte-toi pour continuer.' : 'Connecte-toi pour poser tes questions.');
  const pk = persoDe(chat()), nom = PROFILS[pk]?.nom, proof = (d, t, u) => `<li><i>${draw(d)}</i><span><b>${t}</b><small>${u}</small></span></li>`;
  open(payShell(`<fieldset class="packs"><legend>Choisis ton nombre de questions</legend>${Object.keys(PACKS).map(packCard).join('')}</fieldset><p class="once">Une seule fois, sans abonnement</p>`,
    `${pk ? `<div class="avec"><img src="profils/${pk}.webp" alt="" width="60" height="80"><h2 id="payT" tabindex="-1">Continue avec ${nom}</h2></div>` : '<h2 id="payT" tabindex="-1">Continue avec TMK</h2>'}
    <ul class="proofs">${proof('<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>', 'Disponibles tout de suite', 'Tu reprends ta discussion là où tu en étais.')}${proof('<path d="M4 9h10a5 5 0 0 1 0 10H9M4 9l4-4M4 9l4 4"/>', 'Remboursables 14 jours', 'Les questions non utilisées, sur demande.')}${proof('<path d="M5 12.5 10 17 19 7"/>', 'Comptées seulement si TMK répond', 'Une question refusée ne coûte rien.')}</ul>
    <div id="payErr" role="alert"></div><button class="go" id="buy">${LOCK}<span>${payLabel()}</span></button>
    <p class="safe" id="paySt">Paiement sur la page sécurisée de Stripe. TMK ne voit jamais ta carte.</p>
    <p class="law">Les questions sont disponibles tout de suite ; tu renonces au délai de rétractation pour celles déjà utilisées. <a href="conditions.html" target="_blank">Conditions</a></p>
    <div class="payf"><span>${esc(user.email)}</span><button data-close>Plus tard</button></div>`), 'pay');
  dlg.setAttribute('aria-labelledby', 'payT'); $('payT').focus(); dlg.querySelectorAll('[data-close]').forEach((b) => { b.onclick = () => dlg.close(); });
  const safe = $('paySt').textContent, radios = dlg.querySelectorAll('[name=pack]');
  radios.forEach((r) => { r.onchange = () => { pack = r.value; $('payErr').innerHTML = ''; $('buy').lastElementChild.textContent = payLabel(); }; });
  $('buy').onclick = async () => {
    const b = $('buy'), ctl = paying = new AbortController(); $('payErr').innerHTML = ''; b.disabled = true; radios.forEach((r) => { r.disabled = true; }); b.setAttribute('aria-busy', 'true'); b.innerHTML = '<i class="spin"></i><span>Ouverture de Stripe…</span>';
    const slow = setTimeout(() => { $('paySt').textContent = 'C’est un peu long, ne ferme pas la page.'; }, 6000), stop = setTimeout(() => ctl.abort('lent'), 20_000);
    const r = await call('tmk-pay', { pack }, { signal: ctl.signal }).catch(() => null), d = await r?.json().catch(() => null); clearTimeout(slow); clearTimeout(stop);
    if (paying !== ctl) return; // fenêtre fermée entre-temps : on ne part pas chez Stripe
    if (d?.url?.startsWith('https://checkout.stripe.com/')) { store.set('achat', { paid: account.paid, id, pack }); try { sessionStorage.setItem('tmk.texte', $('text').value); } catch { /* facultatif */ } location.href = d.url; return; }
    paying = null; $('paySt').textContent = safe; radios.forEach((r) => { r.disabled = false; }); b.disabled = false; b.removeAttribute('aria-busy'); b.innerHTML = `${LOCK}<span>${d?.error === 'NOT_READY' ? payLabel() : 'Réessayer'}</span>`;
    $('payErr').innerHTML = `<p>${d?.error === 'NOT_READY' ? 'Le paiement n’est pas encore ouvert. Reviens bientôt.' : 'La page de paiement ne s’ouvre pas.'} Rien n’a été débité. <button type="button" id="payHelp">Contacter le support</button></p>`; $('payHelp').onclick = () => { dlg.close(); Support.open(); };
  };
}
dlg.addEventListener('close', () => { paying = null; });
addEventListener('pageshow', (e) => { if (e.persisted && dlg.open && dlg.classList.contains('pay')) pay(); });
/** Retour de Stripe : seul le solde en base prouve le paiement. */
async function paid() {
  const before = store.get('achat', { paid: 0, id: null }); if (before.id && chats.some((c) => c.id === before.id)) go(before.id);
  const bought = PACKS[before.pack] ? before.pack : 'p30';
  const show = (icon, t, p, btn) => { open(payShell(`<div class="offer"><p class="sum"><b>${euros(bought)}</b><span><b>${PACKS[bought].questions} questions</b>Paiement unique</span></p></div>`, `<div class="state">${icon}<h2 id="payT" tabindex="-1">${t}</h2><p role="status">${p}</p></div>${btn}`), 'pay'); $('payT').focus(); };
  const verify = async () => {
    show('<i class="spin big"></i>', 'On vérifie ton paiement…', 'Ça prend quelques secondes.', '');
    for (let i = 0; i < 9; i++) { await refresh().catch(() => {}); if (account.paid > before.paid) { store.set('achat', null); show('<svg class="done" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="24"/><path d="M15 27l8 8 15-17"/></svg>', 'C’est bon, tes questions sont là', `${account.paid} questions disponibles.`, `<button class="go" id="resume">${persoDe(chat()) ? `Reprendre avec ${PROFILS[persoDe(chat())].nom}` : 'Reprendre ma discussion'}</button>`); retour(chat()); $('resume').onclick = () => { dlg.close(); if (!persoDe(chat())) $('text').focus(); }; return; } await new Promise((r) => setTimeout(r, 1400)); if (!dlg.open) return; }
    show('<i class="wait2"></i>', 'Confirmation en attente', 'Stripe n’a pas encore confirmé. Tes questions s’ajouteront toutes seules, inutile de repayer.', '<button class="go" id="again">Vérifier</button>'); $('again').onclick = verify;
  };
  await verify();
}
async function me() {
  if (!known()) return login();
  open(`<h2>Mon compte</h2><p>${esc(user.email)}<br>${account.paid ? `${account.paid} questions disponibles` : 'Aucune question payée'}</p><button class="go" id="more">Ajouter des questions</button>${user.email.toLowerCase() === ADMIN ? '<a class="alt" id="adm" href="admin/">Panneau admin</a>' : ''}<button class="alt" id="sync">${Hist.coupe ? 'Synchroniser mon historique' : 'Historique synchronisé ✓'}</button><button class="alt" id="out">Se déconnecter</button><button class="alt" data-close>Fermer</button>`);
  $('more').onclick = pay; $('out').onclick = async () => { $('out').disabled = true; $('out').textContent = 'Déconnexion…'; await Hist.sortie().catch(() => {}); await Docs.vide(); await sb.auth.signOut(); location.reload(); };
  $('sync').onclick = () => {
    const on = Hist.coupe; open(on ? `<h2>Synchroniser l’historique ?</h2><p>Tes discussions et tes photos seront gardées dans ton compte et visibles sur tous tes appareils.</p><button class="go" id="ok">Synchroniser</button><button class="alt" data-close>Annuler</button>` : `<h2>Historique synchronisé</h2><p>Tes discussions et tes photos sont gardées dans ton compte. Si tu arrêtes, elles y sont effacées. Tes discussions restent sur les appareils où elles s’affichent déjà.</p><button class="go calm" data-close>Garder la synchronisation</button><button class="alt" id="ok">Arrêter et effacer du compte</button>`);
    $('ok').onclick = async () => { $('ok').disabled = true; try { await Hist.regle(on); dlg.close(); paint(); toast(on ? 'Historique synchronisé.' : 'Historique effacé du compte.'); } catch { $('ok').disabled = false; toast('Pas de connexion. Réessaie.'); } };
  };
}

// ── Séduction ──
function parler(k) {
  if (!account.adult_at) { waiting = () => parler(k); return askAdult(); }
  const deja = chats.find((c) => persoDe(c) === k); if (deja) { dlg.close(); return go(deja.id); } // on reprend là où on en était
  const p = PROFILS[k], c = { id: crypto.randomUUID(), title: `${p.emoji} ${p.nom}`, turns: [{ role: 'assistant', text: `[photo:${k}-1]\n\n${p.salut}` }] };
  if (busy) busy.abort(); dlg.close(); chats.unshift(c); Hist.touche(c); go(c.id);
  if (matchMedia('(hover:hover)').matches) $('text').focus(); // téléphone : le clavier cacherait la photo
}

/** Après un achat : le personnage reprend la discussion avec une photo encore jamais envoyée. */
function retour(c) {
  const k = persoDe(c); if (!k || busy) return; if (c.turns[c.turns.length - 1].role === 'user') return void ask();
  c.turns.push({ role: 'assistant', text: `Te revoilà. 😊 On en était où ? Tiens, celle-là, je te l’avais gardée.${inedite(c, k)}` }); Hist.touche(c); paint();
}
async function creePhoto(c, i) {
  const t = c?.turns[i], k = persoDe(c); if (!t?.creer || !k || creant) return;
  if (account.paid < 3) { toast(known() && account.paid ? 'Il te faut 3 questions pour cette photo.' : 'Les photos sur mesure sont réservées aux questions achetées.'); return pay(); }
  const montre = () => { if (id === c.id && !busy) { const h = $('feed').scrollTop; paint(); $('feed').scrollTop = h; } };
  creant = t; montre(); const r = await call('tmk-photo', { perso: k, scene: t.creer }).catch(() => null), d = await r?.json().catch(() => null); creant = null;
  if (d?.vue) { t.text += `\n\n[photo:${k}-${d.vue}]`; delete t.creer; Hist.touche(c); save(); if (id === c.id && !busy) paint(); if (d.offerte) toast('Cette photo existait déjà : rien n’a été compté.'); else if (id !== c.id) toast(`La photo de ${PROFILS[k].nom} est prête.`); }
  else { if (d?.error === 'NON') delete t.creer; montre(); if (d?.error === 'PAY') pay(); toast({ NON: 'Cette photo-là, non. Demande-lui une autre scène.', FULL: 'Plus de nouvelles photos pour aujourd’hui. Reviens demain.', SLOW: 'Une photo est déjà en cours. Attends un peu.', PAY: 'Il te faut 3 questions pour cette photo.', BLOCKED: 'Ce compte est suspendu.' }[d?.error] ?? 'La photo n’est pas venue. Rien n’a été compté, réessaie.'); }
  await refresh().catch(() => {});
}

// ── Question ──
const ARROW = '<svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg>', STOP = '<svg viewBox="0 0 24 24"><rect x="7" y="7" width="10" height="10" fill="currentColor"/></svg>';
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
/** Texte encore partiel : ni titre fantôme, ni étoiles de gras visibles. */
const tidy = (s) => { s = s.replace(/\n[ \t]*([-=*+#>]+|\d+[.)])[ \t]*$/, ''); return s.split('```').length % 2 && s.split('**').length % 2 === 0 ? s.trimEnd() + '**' : s; };
/** Chaque mot apparaît en fondu ; son heure de naissance évite tout clignotement quand le texte est redessiné. */
function fade(el, born, now) {
  const w = document.createTreeWalker(el, 4), nodes = []; while (w.nextNode()) nodes.push(w.currentNode); let k = 0;
  for (const n of nodes) {
    const f = document.createDocumentFragment(); let hit = false;
    for (const p of n.data.split(/(\s+)/)) { if (!p) continue; const age = p.trim() ? now - (born[k++] ??= now) : 999; if (age < 180) { const s = document.createElement('span'); s.className = 'w'; s.style.animationDelay = -age + 'ms'; s.textContent = p; f.append(s); hit = true; } else f.append(p); }
    if (hit) n.replaceWith(f);
  }
}
// Le fil suit la réponse tant que la personne n'a pas remonté elle-même.
let follow = true, touching = false;
const down = () => $('down').classList.toggle('on', !follow && !!busy);
function trail() { const f = $('feed'), gap = f.scrollHeight - f.clientHeight - f.scrollTop; if (follow && gap > 0) f.scrollTop += calm() ? gap : Math.ceil(gap * .25); down(); }

async function ask() {
  const c = chat(); if (!c || busy) return;
  const ctl = busy = new AbortController(); ctl.chat = c.id; $('send').innerHTML = STOP; $('send').setAttribute('aria-label', 'Arrêter'); $('send').disabled = false;
  $('feed').querySelectorAll('[data-again]').forEach((b) => b.remove());
  const row = document.createElement('div'); row.innerHTML = '<div class="a"><span class="wait"><i></i><i></i><i></i><span></span></span></div><div class="tools off"><button>Copier</button></div>';
  const el = row.firstChild, words = () => clair(c, text, net).match(/\S+\s*/g) ?? []; $('feed').append(row); follow = true; $('feed').scrollTop = 1e9; $('live').textContent = 'TMK prépare sa réponse';
  let text = '', code = '', cut = false, net = false, creer = ''; const on = () => id === c.id;
  // Attente : on ne dit que ce qui se passe vraiment.
  const say = (t) => { const s = row.querySelector('.wait>span'); if (s && s.textContent !== t) { s.textContent = t; s.className = ''; void s.offsetWidth; s.className = 'say'; } };
  const photo = c.turns[c.turns.length - 1].photos || c.turns[c.turns.length - 1].images?.length; const timers = [[800, persoDe(c) ? `${PROFILS[persoDe(c)].nom} écrit…` : photo ? 'Je regarde ta photo…' : 'Je lis ta question…'], [8000, 'C’est plus long que d’habitude…'], [20000, 'Toujours en cours. Tu peux arrêter.']].map(([ms, t]) => setTimeout(() => say(t), ms));

  // Affichage, séparé du réseau : mot par mot, plus vite s'il y a du retard.
  const born = []; let shown = 0, acc = 0, prev = performance.now(), changed = 0, lag = 0;
  const draw = (t, now) => { el.innerHTML = avecPhotos(md(t)); if (!calm()) fade(el, born, now); };
  const display = new Promise((done) => {
    const tick = () => {
      const now = performance.now(), dt = Math.min(.1, (now - prev) / 1000), list = words(), max = net ? list.length : Math.max(0, list.length - 1), before = shown; prev = now;
      if (ctl.signal.aborted || !row.isConnected) return done();
      if (document.hidden || calm()) shown = max;
      else { if (net) lag ||= Math.max(1, max - shown); acc += Math.max(24, (max - shown) / .8, lag) * dt; const n = Math.floor(acc); acc -= n; shown = Math.min(max, shown + n); }
      if (shown !== before) changed = now;
      const sel = getSelection(), held = sel && !sel.isCollapsed && el.contains(sel.anchorNode);
      if (shown && !held && now - changed < 220) draw(tidy(list.slice(0, shown).join('')), now);
      trail(); if (net && shown >= list.length) return done();
      setTimeout(tick, calm() ? 250 : text.length > 8000 ? 60 : 33);
    }; tick();
  });
  try {
    await Hist.relit(c.turns[c.turns.length - 1]).catch(() => {});
    const doc = persoDe(c) ? null : await Docs.pour(c); if (doc?.perdu && !c.sansDoc) { code = 'DOC'; throw 0; }
    const r = await call('tmk-chat', { avis: 1, perso: persoDe(c) ?? undefined, vues: persoDe(c) ? envoyees(c) : undefined, doc: doc && !doc.perdu ? doc : undefined, turns: c.turns.map((t) => ({ role: t.role, text: t.role === 'assistant' && changements(t.text).length ? sansDoc(t.text) + '\n[document modifié et rendu]' : t.role === 'assistant' ? clair(c, t.text) : t.text, images: t.images })) }, { signal: ctl.signal });
    if (!r.ok || !r.body) code = (await r.json().catch(() => null))?.error ?? 'BUSY';
    else {
      if (!persoDe(c)) say('Je prépare ma réponse…');
      const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
      for (;;) { const { value, done } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); const p = buf.split('\n\n'); buf = p.pop(); for (const x of p) { let e; try { e = JSON.parse(x.slice(6)); } catch { continue; } if (e.t === 'text') { text += e.v; if (!row.querySelector('.dprep') && text.includes('<<<DOC')) row.lastChild.insertAdjacentHTML('beforebegin', '<p class="dprep">📄 Je prépare ton fichier…</p>'); } else if (e.t === 'creer') creer = String(e.v).slice(0, 200); else if (e.t === 'error') code = e.code; else if (e.t === 'done') cut = !!e.cut; } }
    }
  } catch { if (!ctl.signal.aborted) code ||= 'NET'; }
  cut ||= coupe(text); net = ctl.received = true; timers.forEach(clearTimeout); const turn = { role: 'assistant', text, ...(creer ? { creer } : {}), ...(cut || code === 'NET' ? { cut: true } : {}) };
  if (text) { c.turns.push(turn); Hist.touche(c); } // gardé dès la fin du réseau, même si l'animation continue
  await display;
  busy = null; $('send').innerHTML = ARROW; $('send').setAttribute('aria-label', 'Envoyer'); state(); down();
  if (on() && row.isConnected) {
    if (text) { row.querySelector('.dprep')?.remove(); draw(clair(c, text), performance.now()); el.insertAdjacentHTML('afterend', carte(turn, c.turns.length - 1)); const t = row.lastChild; t.innerHTML = toolsHtml(turn, c.turns.length - 1, true); t.className = 'tools in'; $('live').textContent = text.length < 500 ? el.textContent : 'Réponse prête'; if (follow) $('feed').scrollTop = 1e9; }
    else { row.remove(); $('live').textContent = ''; }
  }
  await refresh().catch(() => {});
  if (!on()) return;
  if (!code && text && !persoDe(c)) Install.nudge();
  if (!code) { if (!text && ctl.signal.aborted) problem('Réponse arrêtée.', 'Réessayer', ask); return; }
  if (code === 'LOGIN' || code === 'PAY') { problem(code === 'LOGIN' ? (freeAfter ? 'Connecte-toi pour tes questions gratuites suivantes.' : FREE ? 'Tes questions gratuites sont utilisées.' : 'Connecte-toi pour continuer.') : 'Tu n’as plus de question.', code === 'LOGIN' ? 'Me connecter' : 'Choisir mon offre', pay); pay(); }
  else if (code === 'ADULT') { waiting = ask; askAdult(); }
  else if (code === 'DOC') problem('Le document n’est plus sur cet appareil. Joins-le à nouveau, ou continue sans lui.', 'Continuer sans', () => { c.sansDoc = true; ask(); });
  else if (!text) problem({ SLOW: 'Un peu trop vite.', FULL: 'Les questions gratuites sont épuisées pour aujourd’hui.', BLOCKED: 'Ce compte est suspendu.', PAUSED: 'Ton compte est en pause. Réessaie dans quelques jours.', STOP: 'Trop de demandes sans réponse aujourd’hui. Reviens demain. En cas de détresse, appelle le 3114, jour et nuit.', NOT_READY: 'TMK n’est pas encore ouvert.', NET: 'Pas de connexion.' }[code] ?? 'TMK est surchargé. Ta question n’a pas été comptée.', ['BLOCKED', 'PAUSED', 'STOP'].includes(code) ? '' : code === 'FULL' ? 'Débloquer' : 'Réessayer', code === 'FULL' ? pay : ask);
}
let part = false, lecture = false;
async function send() {
  if (rec) return finVoix(true); if (part) return; if (lecture) return toast('Je lis encore ton document…');
  part = true; try { await envoie(); } finally { part = false; }
}
async function envoie() {
  const mots = $('text').value.trim() || (piece ? 'Relis ce document et corrige les fautes.' : ''), text = piece ? `📎 ${piece.nom}\n${mots}` : mots;
  if (busy) { const next = busy.received && (text || shots.length); busy.abort(); if (!next) return; while (busy) await new Promise((r) => setTimeout(r, 20)); } // réponse déjà reçue : on l'affiche en entier et la nouvelle question part
  if (!text && !shots.length) return;
  if (!account.adult_at) { waiting = send; return askAdult(); }
  if (!remaining()) return pay();
  if (!chat()) { id = crypto.randomUUID(); chats.unshift({ id, title: (mots || 'Photo').replace(/\s+/g, ' ').slice(0, 48), turns: [] }); }
  const c = chat(); chats = [c, ...chats.filter((x) => x !== c)];
  if (piece) { try { await Docs.joint(c, c.turns.length, piece); } catch { toast('Cet appareil refuse de garder le document (navigation privée ?).'); return; } piece = null; delete c.sansDoc; }
  c.turns.push({ role: 'user', text, ...(shots.length ? { images: shots } : {}) }); shots = []; paintShots(); $('text').value = ''; grow(); Hist.touche(c); paint(); $('feed').lastElementChild.classList.add('in'); ask();
}
const state = () => { $('send').disabled = !busy && !rec && !$('text').value.trim() && !shots.length && !piece; };
const grow = () => { const t = $('text'); t.style.height = 'auto'; t.style.height = Math.min(180, t.scrollHeight) + 'px'; state(); };

// ── Photos ──
const paintShots = () => { $('shots').innerHTML = (piece ? `<span class="pj">📄 ${esc(piece.nom)}<button data-pj aria-label="Retirer le document">✕</button></span>` : '') + shots.map((s, i) => `<span><img src="${s}" alt=""><button data-shot="${i}" aria-label="Retirer la photo">✕</button></span>`).join(''); $('toast').style.bottom = piece || shots.length ? '190px' : ''; state(); };
async function addPhotos(files) {
  const f0 = [...files].find((x) => !x.type.startsWith('image/')); if (f0) { if (persoDe(chat())) return toast('Les documents se joignent dans une discussion normale.'); if (!Docs.accepte(f0)) return toast('Je lis les Word, les PDF et les textes.'); if (lecture) return; toast('Je lis ton document…'); const ou = id; lecture = true; try { const d = await Docs.lit(f0); if (id !== ou) return; piece = d; toast('Document prêt. Dis-moi ce que je change.'); $('text').placeholder = 'Que veux-tu changer ?'; } catch (e) { toast(e.message); } finally { lecture = false; } paintShots(); }
  for (const f of [...files].filter((x) => x.type.startsWith('image/')).slice(0, 3 - shots.length)) {
    try { const b = await createImageBitmap(f, { imageOrientation: 'from-image' }), k = Math.min(1, 1280 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.max(64, b.width * k); c.height = Math.max(64, b.height * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height); shots.push(c.toDataURL('image/jpeg', .82)); } catch { toast('Photo illisible.'); }
  } paintShots();
}

// ── Voix : les mots s'affichent pendant qu'on parle, puis la transcription les corrige (voix.js) ──
let rec = null, corr = 0; const barres = Array(90).fill(0);
const voix = async (corps) => { const r = await call('tmk-voice', corps).catch(() => null); const d = r?.ok ? await r.json().catch(() => null) : null; return d?.text?.trim() || null; };
const onde = (v, ms) => {
  barres.push(v); barres.shift(); const c = $('onde'), k = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * k)) { c.width = Math.round(w * k); c.height = Math.round(h * k); }
  const x = c.getContext('2d'), n = Math.min(90, Math.floor(w / 5)); x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, w, h); x.fillStyle = getComputedStyle($('mic')).backgroundColor;
  for (let i = 0; i < n; i++) { const b = Math.max(3, (barres[90 - n + i] * .92 + .05 * Math.sin(ms / 160 + i * .7) + .05) * h); x.globalAlpha = .3 + .7 * i / n; x.beginPath(); x.roundRect(w - (n - i) * 5, (h - b) / 2, 3, b, 1.5); x.fill(); }
  $('duree').textContent = `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
};
const micro = (on) => { $('box').classList.toggle('rec', on); $('mic').classList.toggle('on', on); $('mic').setAttribute('aria-label', on ? 'Terminer la dictée' : 'Parler'); $('text').readOnly = on; $('text').placeholder = on ? 'Parle, je t’écoute…' : 'Demande ce que tu veux…'; if (!on) barres.fill(0); state(); };
async function voice() {
  if (rec) return finVoix();
  if (busy) return; if (!account.adult_at) { waiting = voice; return askAdult(); }
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return toast('La dictée ne marche pas sur ce navigateur.');
  const before = $('text').value.trim(), join = (t) => { $('text').value = [before, t].filter(Boolean).join(' '); grow(); $('text').scrollTop = 1e6; };
  const d = dictee({ texte: (t, plus) => { if (rec?.d === d) join(plus ? `${t} …`.trim() : t); }, niveau: (v, ms) => rec?.d === d && onde(v, ms), fin: (r) => { if (rec?.d !== d) return; if (r === 'micro') { annule(); toast('Micro refusé. Autorise-le dans ton navigateur.'); } else finVoix(); } }, voix);
  rec = { d, join, before }; corr++; micro(true); navigator.vibrate?.(12); onde(0, 0);
  try { await d.demarrer(); } catch { if (rec?.d === d) { annule(); toast('Micro refusé. Autorise-le dans ton navigateur.'); } }
}
const annule = () => { const r = rec; if (!r) return; rec = null; r.d.annuler(); r.join(''); micro(false); };
/** Fin : le texte reste affiché tout de suite, la correction le remplace si personne n'y a touché. « vite » : on envoie sans attendre la correction. */
async function finVoix(vite = false) {
  const r = rec, n = corr; if (!r || r.stop) return; r.stop = true; navigator.vibrate?.(12); $('mic').disabled = true;
  const f = await r.d.terminer(); let t = f.texte; if (rec !== r) { $('mic').disabled = false; return; }
  if (!t || f.mode === 'serveur') { if (vite || !f.son) t = await f.suite(); }
  rec = null; micro(false); $('mic').disabled = false; r.join(t); if (vite) { if (t) return send(); return toast('Je n’ai rien entendu. Réessaie.'); }
  const vu = $('text').value; $('box').classList.add('corrige'); if (!t) $('text').placeholder = 'J’écris ce que tu as dit…';
  const mieux = f.son?.size > 1500 ? await voix(f.son) : t.split(' ').length > 3 ? await voix({ texte: t }) : null;
  const final = mieux || t || await f.suite(); if (corr !== n) return; $('box').classList.remove('corrige'); $('text').placeholder = 'Demande ce que tu veux…';
  if (!final) return toast('Je n’ai rien entendu. Réessaie.'); if ($('text').value === vu) r.join(final); if (matchMedia('(pointer:fine)').matches) $('text').focus();
}

// ── Mises à jour (même principe que Malino) : vérification discrète, bandeau, bouton « Vérifier » ──
const Maj = {
  ready: null, last: 0,
  newer: (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); return (x[0] - y[0] || x[1] - y[1]) > 0; },
  async online() { const r = await fetch('./?v=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw new Error(); const m = (await r.text()).match(/app\.js\?v=(\d+\.\d+)/); if (!m) throw new Error(); return m[1]; },
  async check() { if (this.ready || document.hidden || Date.now() - this.last < 60_000) return; this.last = Date.now(); try { const v = await this.online(); if (this.newer(v, VERSION)) { this.ready = v; $('maj').hidden = false; } } catch { /* hors ligne : au prochain retour */ } },
  // Le texte en cours d'écriture est gardé pendant le rechargement.
  go() { save(); try { sessionStorage.setItem('tmk.texte', $('text').value); } catch { /* facultatif */ } store.set('majDe', VERSION); location.replace(location.pathname + '?maj=' + Date.now()); },
  open() {
    open(`<h2>TMK v${VERSION}</h2><p id="majSt" role="status">${this.ready ? `La version ${this.ready} est disponible.` : 'Les dernières nouveautés :'}</p><div class="vlist">${VERSIONS.map(([v, d, t]) => `<div><b>v${v}</b><small>${d}</small><span>${t}</span></div>`).join('')}</div><button class="go calm" id="majGo">${this.ready ? 'Mettre à jour' : 'Vérifier les mises à jour'}</button><button class="alt" data-close>Fermer</button>`);
    $('majGo').onclick = async (e) => {
      if (this.ready) return this.go(); const b = e.currentTarget; b.disabled = true; b.textContent = 'Vérification…';
      try { const v = await this.online(); if (this.newer(v, VERSION)) { $('majSt').textContent = `Mise à jour vers la version ${v}…`; this.ready = v; return setTimeout(() => this.go(), 500); } $('majSt').textContent = `Tu es à jour ✅ (version ${VERSION})`; } catch { $('majSt').textContent = 'Vérification impossible. Es-tu connecté à internet ?'; }
      if (b.isConnected) { b.disabled = false; b.textContent = 'Vérifier les mises à jour'; }
    };
  },
  init() {
    const q = new URLSearchParams(location.search); if (q.has('maj')) { q.delete('maj'); history.replaceState(null, '', location.pathname + (q.size ? '?' + q : '')); }
    try { const t = sessionStorage.getItem('tmk.texte'); if (t) { $('text').value = t; sessionStorage.removeItem('tmk.texte'); grow(); } } catch { /* facultatif */ }
    const from = store.get('majDe', null); if (from) { store.set('majDe', null); if (from !== VERSION) setTimeout(() => toast(`TMK est à jour : v${VERSION} ✅`), 800); }
    $('ver').textContent = `TMK v${VERSION}`; $('ver').onclick = () => { side(false); this.open(); }; $('majNow').onclick = () => this.go();
    document.addEventListener('visibilitychange', () => this.check()); addEventListener('focus', () => this.check()); setInterval(() => this.check(), 5 * 60_000); setTimeout(() => this.check(), 4000);
  },
};

// ── Gestes ──
const side = (on) => document.body.classList.toggle('open', on);
$('burger').onclick = () => side(true); $('closeSide').onclick = $('scrim').onclick = () => side(false);
const go = (next) => { busy?.abort(); Lire.stop(); id = next; if (piece) { piece = null; paintShots(); } side(false); paint(); };
$('newChat').onclick = () => { go(null); $('text').focus(); };
$('feed').addEventListener('error', (e) => { if (e.target.matches?.('img.ph')) e.target.remove(); }, true); // photo retirée depuis par l'administrateur
/** Renommer ou supprimer une discussion : depuis le menu, ou en touchant son titre. */
function gerer(qui) {
  const c = chats.find((x) => x.id === qui); if (!c) return; const p = PROFILS[persoDe(c)];
  open(`<h2>Renommer</h2><form id="ren"><input id="nom" maxlength="60" value="${esc(titre(c))}" aria-label="Nom de la discussion" autocomplete="off"><button class="go">Enregistrer</button></form><button class="alt sup" id="sup">🗑️ Supprimer la discussion</button><button class="alt" data-close>Annuler</button>`);
  if (matchMedia('(hover:hover)').matches) $('nom').select();
  $('ren').onsubmit = (e) => { e.preventDefault(); const t = $('nom').value.trim().replace(/\s+/g, ' '); dlg.close(); if (!t || t === titre(c)) return; c.title = p && t === p.nom ? `${p.emoji} ${p.nom}` : t; c.neuf = (c.neuf || 0) + 1; save(); paintSide(); Hist.vite(); }; // la date ne bouge pas : la discussion garde sa place
  $('sup').onclick = () => { if (!$('sup').dataset.sur) { $('sup').dataset.sur = 1; $('sup').textContent = 'Toucher encore pour supprimer'; return; } dlg.close(); supprime(c.id); };
}
function supprime(qui) { const parti = chats.find((c) => c.id === qui); if (busy && id === qui) busy.abort(); chats = chats.filter((c) => c !== parti); save(); if (parti) { Hist.supprime(parti); Docs.oublie(parti.id); } if (id === qui) go(null); else paintSide(); }
$('list').onclick = (e) => { const o = e.target.closest('[data-open]'), g = e.target.closest('[data-gerer]'); if (o) go(o.dataset.open); if (g) gerer(g.dataset.gerer); };
$('title').onclick = (e) => { const g = e.target.closest('[data-gerer]'); if (g) gerer(g.dataset.gerer); };
$('feed').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; const c = chat();
  if (b.dataset.creer) return void creePhoto(c, +b.dataset.creer);
  if (b.dataset.doc) { b.disabled = true; Docs.rend(c, +b.dataset.doc).catch(() => null).then((d) => { b.disabled = false; if (!d) return toast('Le document n’est plus sur cet appareil : joins-le à nouveau.'); const a = document.createElement('a'); a.href = URL.createObjectURL(d.blob); a.download = d.nom; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60_000); }); return; }
  if ('joindre' in b.dataset) return $('pick').click();
  if ('seduction' in b.dataset) return profils({ open, parler, discussions: () => chats, charge: () => charge(sb) });
  if (b.dataset.prete) { $('text').value = b.dataset.prete; grow(); return send(); }
  if (b.dataset.idea) { $('text').value = b.dataset.idea; grow(); $('text').focus(); }
  if (b.dataset.copy) navigator.clipboard.writeText(sansPhotos(clair(c, c.turns[b.dataset.copy].text))).then(() => toast('Copié'), () => toast('Copie refusée'));
  if (b.dataset.say) { if (b.dataset.lit) return Lire.stop(); const k = persoDe(c); Lire.joue(sansPhotos(clair(c, c.turns[b.dataset.say].text)), (lire) => call('tmk-voice', { lire, perso: k ?? undefined }), (etat) => { b.textContent = { charge: 'Préparation…', lit: '⏹ Arrêter' }[etat] ?? 'Écouter'; if (etat) b.dataset.lit = 1; else delete b.dataset.lit; }, k ?? ''); }
  if ('again' in b.dataset && !busy) { if (!remaining()) return pay(); c.turns.pop(); Hist.touche(c); paint(); ask(); } };
$('send').onclick = send; $('mic').onclick = () => voice(); $('micX').onclick = annule; $('me').onclick = me; $('left').onclick = () => (remaining() ? me() : pay());
$('photo').onclick = () => $('pick').click(); $('pick').onchange = (e) => { addPhotos(e.target.files); e.target.value = ''; };
$('shots').onclick = (e) => { if (e.target.closest('[data-pj]')) { piece = null; return paintShots(); } const b = e.target.closest('[data-shot]'); if (b) { shots.splice(b.dataset.shot, 1); paintShots(); } };
$('text').oninput = grow; $('text').onpaste = (e) => { if (e.clipboardData.files.length) { e.preventDefault(); addPhotos(e.clipboardData.files); } };
$('text').onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer:fine)').matches) { e.preventDefault(); if (!busy || busy.received) send(); } };

{ const f = $('feed'), away = () => { if (busy) { follow = false; down(); } };
  f.addEventListener('touchstart', () => { touching = true; }, { passive: true }); f.addEventListener('touchmove', away, { passive: true }); for (const t of ['touchend', 'touchcancel']) f.addEventListener(t, () => { touching = false; });
  f.addEventListener('wheel', (e) => { if (e.deltaY < 0) away(); }, { passive: true }); f.addEventListener('pointerdown', (e) => { if (e.target === f && e.offsetX > f.clientWidth) away(); });
  document.addEventListener('keydown', (e) => { if (['PageUp', 'Home'].includes(e.key) && e.target !== $('text')) away(); });
  f.addEventListener('scroll', () => { if (!touching && !follow && f.scrollHeight - f.clientHeight - f.scrollTop < 8) { follow = true; down(); } }, { passive: true });
  $('down').onclick = () => { follow = true; f.scrollTop = 1e9; down(); }; }
// ── Support : le tchat Tidio de PaceApp, chargé seulement quand on le demande (aucun traceur avant). ──
const TIDIO = 'https://code.tidio.co/jub5k7agyx478c0qfw044g3bepaackg7.js';
const Support = {
  loading: false, opened: false,
  open() {
    const t = window.tidioChatApi, b = $('support'); b.classList.remove('new');
    if (t && this.ready) { this.opened = true; t.show(); t.open(); return; }
    if (this.loading) return; this.tag?.remove(); this.loading = true; b.setAttribute('aria-busy', 'true'); $('supT').textContent = 'Ouverture…';
    const s = document.createElement('script'), end = (ok) => { clearTimeout(slow); if (!this.loading) return; this.loading = false; b.removeAttribute('aria-busy'); $('supT').textContent = 'Support'; if (ok) { this.ready = true; this.open(); } else { toast('Le support ne s’ouvre pas. Un bloqueur de publicité peut l’empêcher.'); } };
    const slow = setTimeout(() => end(false), 15000);
    // Étiquette « tmk » et e-mail : Samy sait qui écrit et depuis quel site.
    if (known()) document.tidioIdentify = { distinct_id: user.id, email: user.email };
    document.addEventListener('tidioChat-ready', () => {
      const api = window.tidioChatApi; try { api.addVisitorTags?.(['tmk']); } catch { /* facultatif */ }
      // Fermée, la bulle couvrirait « Envoyer » : on la range, et le bouton signale une réponse.
      api.on?.('close', () => { this.opened = false; api.hide(); }); api.on?.('messageFromOperator', () => { if (!this.opened) { b.classList.add('new'); toast('Le support t’a répondu.'); } });
      if (this.loading) end(true); else { this.ready = true; api.hide(); } // prêt trop tard : au prochain appui
    }, { once: true });
    this.tag = s; s.src = TIDIO; s.async = true; s.onerror = () => end(false); document.body.append(s);
  },
};
$('support').onclick = () => Support.open();
setup({ toast, open, call, session, side, free: () => FREE, adult: () => !!account.adult_at, agree: async () => { await session(); const { error } = await sb.rpc('tmk_adult'); if (error) throw error; await refresh(); } });
Hist.init({ sb, store, save, nus, known, user: () => user, chats: () => chats, occupe: (x) => !!busy && busy.chat === x,
  ajoute: (c) => { chats.push(c); }, retire: (x) => { chats = chats.filter((c) => c.id !== x); if (id === x) id = null; }, remplace: (l) => { chats = l; if (!chat()) id = null; }, trie: () => { chats.sort((a, b) => (b.at || 0) - (a.at || 0)); },
  // Le fil n'est redessiné que si la discussion ouverte a changé et qu'aucune réponse ne s'écrit.
  paint: (ids) => { if (busy || (ids && id && !ids.includes(id)) || (ids && !id && $('feed').querySelector('.hello'))) paintSide(); else paint(); } });
paintApp();
paint(); state(); Maj.init(); offer().catch(() => {});
session().then(() => { origine().catch(() => {}); }).then(refresh).then(async () => {
  const q = new URLSearchParams(location.search);
  if (q.has('annule')) { history.replaceState(null, '', '/'); const o = store.get('achat', null); if (o?.id && chats.some((c) => c.id === o.id)) go(o.id); store.set('achat', null); toast('Paiement annulé. Rien n’a été débité.'); }
  if (q.has('appli')) history.replaceState(null, '', '/');
  if (q.has('paye')) { history.replaceState(null, '', '/'); await paid(); }
  else if (!DIRECT && !seen() && !chats.length && !account.adult_at && !dlg.open) tour();
  Hist.sync(true); Push.sync(user.id).catch(() => {});
}).catch(() => problem('TMK ne se connecte pas.', 'Réessayer', () => location.reload()));
