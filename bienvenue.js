// Installation de l'appli, notifications et présentation de la première visite.
const get = (k) => { try { return JSON.parse(localStorage.getItem('tmk.' + k)); } catch { return null; } }, set = (k, v) => { try { localStorage.setItem('tmk.' + k, JSON.stringify(v)); } catch { /* facultatif */ } };
const UA = navigator.userAgent, $ = (id) => document.getElementById(id);
const IOS = /iphone|ipad|ipod/i.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), INSIDE = /FBAN|FBAV|FB_IAB|FBIOS|Instagram|TikTok|musical_ly|Snapchat|LinkedInApp/i.test(UA);
let app; export const setup = (x) => { app = x; };
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); window.__bip = e; paintApp(); });
addEventListener('appinstalled', () => { window.__bip = null; set('installe', 1); $('inst')?.remove(); paintApp(); });

export const Install = {
  done: () => ['standalone', 'fullscreen', 'minimal-ui'].some((m) => matchMedia(`(display-mode: ${m})`).matches) || navigator.standalone === true,
  async go() {
    const e = window.__bip; if (!e) { this.help(); return false; }
    window.__bip = null; e.prompt(); const r = await e.userChoice.catch(() => null); const ok = r?.outcome === 'accepted';
    if (ok) { set('installe', 1); app.toast('TMK s’installe sur ton écran d’accueil ✅'); } paintApp(); return ok;
  },
  steps() {
    if (INSIDE) return ['Touche <b>⋯</b> en haut ou en bas de l’écran', `Choisis <b>« Ouvrir dans ${IOS ? 'Safari' : 'le navigateur'} »</b>`, 'Reviens ici et touche <b>Installer</b>'];
    if (IOS) return ['Touche <b>Partager</b> <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4M6 11H5v10h14V11h-1"/></svg> en bas de l’écran', 'Choisis <b>« Sur l’écran d’accueil »</b>', 'Touche <b>Ajouter</b>'];
    if (/android/i.test(UA)) return ['Touche le menu <b>⋮</b> du navigateur', 'Choisis <b>« Installer l’application »</b>', 'Confirme avec <b>Installer</b>'];
    return ['Dans Chrome ou Edge, clique sur l’icône <b>Installer</b> à droite de l’adresse', 'Confirme avec <b>Installer</b>', 'Sur Mac avec Safari : <b>Fichier › Ajouter au Dock</b>'];
  },
  list() { return `<ol class="steps">${this.steps().map((s) => `<li>${s}</li>`).join('')}</ol>`; },
  help() { app.open(`<h2>Installer TMK</h2><p>Comme une vraie appli, en plein écran.</p>${this.list()}<button class="go calm" data-close>J’ai compris</button>`); },
  /** Proposée après la première réponse, puis au plus tous les 5 jours. */
  nudge() {
    if (this.done() || get('installe') || $('inst') || Date.now() < (get('instPlusTard') ?? 0)) return;
    const d = document.createElement('div'); d.id = 'inst'; d.innerHTML = '<img src="icon-192.png" alt="" width="34" height="34"><span><b>Installe TMK</b>Sur ton écran d’accueil</span><button class="go">Installer</button><button class="ic" aria-label="Plus tard">✕</button>';
    const [yes, no] = d.querySelectorAll('button'), later = () => { set('instPlusTard', Date.now() + 5 * 864e5); d.remove(); }; yes.onclick = () => { later(); this.go(); }; no.onclick = later; document.querySelector('.dock').prepend(d);
  },
};
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
export const Push = {
  can: () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window,
  async on() { if (!this.can() || Notification.permission !== 'granted') return false; const r = await navigator.serviceWorker.getRegistration(); return !!(await r?.pushManager.getSubscription()); },
  async post(b) { const r = await app.call('tmk-push', b); if (!r.ok) throw new Error(); return r.json(); },
  async enable() {
    if (!this.can()) { if (IOS && !Install.done()) app.open(`<h2>Installe d’abord TMK</h2><p>Sur iPhone, les notifications marchent seulement avec l’appli installée.</p>${Install.list()}<button class="go calm" data-close>J’ai compris</button>`); else app.toast('Ce navigateur ne gère pas les notifications.'); return false; }
    try {
      if (await Notification.requestPermission() !== 'granted') { app.toast('Notifications refusées. Tu peux les autoriser dans les réglages du navigateur.'); return false; }
      await app.session(); const reg = await navigator.serviceWorker.ready, { cle } = await this.post({ cle: true });
      const s = await reg.pushManager.getSubscription() ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(cle) });
      await this.post({ abonner: s.toJSON() }); app.toast('Notifications activées 🔔'); paintApp(); return true;
    } catch { app.toast('Activation impossible. Réessaie plus tard.'); return false; }
  },
  async disable() { const s = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription(); if (s) { await this.post({ desabonner: s.endpoint }).catch(() => {}); await s.unsubscribe(); } app.toast('Notifications coupées.'); paintApp(); },
  /** Même appareil, compte changé : l'abonnement suit la personne connectée. */
  async sync(id) { if (get('pushPour') === id || !await this.on()) return; const s = await (await navigator.serviceWorker.getRegistration()).pushManager.getSubscription(); await this.post({ abonner: s.toJSON() }); set('pushPour', id); },
};
/** Petits boutons du menu. */
export async function paintApp() {
  const box = $('apps'); if (!box) return; const on = await Push.on().catch(() => false);
  box.innerHTML = `${Install.done() ? '' : '<button data-app="inst">📲 Installer</button>'}<button data-app="push" aria-pressed="${on}">${on ? '🔔 Activées' : '🔕 Notifications'}</button><button data-app="tour">✨ C’est quoi TMK ?</button>`;
  box.onclick = async (e) => { const a = e.target.closest('[data-app]')?.dataset.app; if (!a) return; app.side(false); if (a === 'inst') Install.go(); else if (a === 'push') { if (on) Push.disable(); else Push.enable(); } else tour(true); };
}

// ── Présentation ──
const EX = [
  ['💡', 'Mon idée', 'J’ouvre un bar à céréales. Bonne idée ?', 'C’est un projet intéressant ! Tout dépendra de votre motivation et de votre étude de marché.', 'Non. Les gens y vont une fois, pour la photo. Teste d’abord sur un marché, un samedi. Si personne ne revient, tu as ta réponse.'],
  ['🔥', 'Un clash', 'Clashe mon pote qui arrive toujours en retard.', 'Je préfère rester bienveillant. Voici un message respectueux pour lui en parler.', 'Thomas, même le RER B s’excuse quand il est en retard. Toi, tu demandes ce qu’il reste à manger.'],
  ['💔', 'Mon couple', 'Il répond à mes messages 3 jours après. Je reste ?', 'Chaque relation est unique. La communication est essentielle, prenez le temps d’échanger.', 'Il a son téléphone en main toute la journée. Il te répond quand il s’ennuie. Dis-lui une fois, et s’il ne change pas, pars.'],
  ['🌿', 'Un tabou', 'Le cannabis, ça fait quoi, sans leçon de morale ?', 'Je vous rappelle que cette substance est illégale. Je vous invite à consulter un professionnel.', 'Détente, rires, grosse faim. Aussi : mémoire en vrac, et parfois angoisse, surtout si c’est fort. Au volant, c’est non.'],
];
export const seen = () => !!get('vu');
export function tour(again = false) {
  const d = document.createElement('dialog'); d.id = 'tour'; d.setAttribute('aria-label', 'Présentation de TMK'); let i = 0, ex = 0, auto = 0, last = again ? 2 : 3;
  const free = app.free(), adult = app.adult();
  const cmp = () => { const [, , q, a, b] = EX[ex]; return `<div class="q">${q}</div><div class="cold"><small>Une IA classique</small>${a}</div><div class="warm"><small><img src="icon.svg" alt="" width="16" height="16"> TMK</small>${b}</div>`; };
  const S = [
    () => `<div class="scene" aria-hidden="true"><i class="orb a"></i><i class="orb b"></i><div class="st"><span class="c1">Sois franc avec moi.</span><img src="icon.svg" alt="" width="112" height="112"><span class="c2">Promis. Ça va piquer. 😏</span></div></div><h2>L’IA qui ne te ménage pas.</h2><p>TMK prend position, clashe et parle de tout, sans te faire la morale.</p>`,
    () => `<h2>Même question, autre réponse.</h2><div class="chips" role="group" aria-label="Exemples">${EX.map((x, n) => `<button data-ex="${n}" aria-pressed="${n === ex}">${x[0]} ${x[1]}</button>`).join('')}</div><div class="cmp" aria-live="polite">${cmp()}</div><p class="tiny">Exemples écrits pour montrer le style. Chaque réponse est différente.</p>`,
    () => `<h2>Simple à utiliser.</h2><ul class="how"><li><b>🎙️ Parle ou écris</b>À la voix, au clavier ou avec une photo.</li><li><b>🎁 ${free ? `${free} question${free > 1 ? 's' : ''} gratuite${free > 1 ? 's' : ''}` : 'Dès 2 €'}</b>${free > 1 ? 'La première tout de suite, les autres avec ton e-mail.' : free ? 'Tout de suite, sans compte.' : 'Une seule fois, sans abonnement.'}</li><li><b>🛑 Quelques limites</b>Rien sur les mineurs, pas de porno, rien pour nuire à quelqu’un.</li></ul><p class="tiny">TMK peut se tromper. L’équipe peut lire les échanges, sans ton nom, pour l’améliorer. <a href="conditions.html" target="_blank">Conditions</a></p>`,
    () => `<div class="scene s2" aria-hidden="true"><i class="orb a"></i><div class="phone"><img src="icon.svg" alt="" width="58" height="58"><b>TMK</b><span>🔔</span></div></div><h2>Garde TMK sous la main.</h2><div class="opts">${Install.done() ? '' : '<button data-do="inst"><i>📲</i><span><b>Installer l’appli</b>Sur ton écran d’accueil</span></button>'}<button data-do="push"><i>🔔</i><span><b>Activer les notifications</b>Nouveautés et offres, rarement</span></button></div><div id="iosHelp"></div>`,
  ];
  const label = () => i === 2 ? (again || adult ? (again ? 'C’est parti' : 'Continuer') : 'J’ai 18 ans ou plus') : i === 3 ? 'Poser ma première question' : 'Suivant';
  const paint = () => {
    clearInterval(auto); d.innerHTML = `<div class="obt">${i ? '<button class="ic" data-back aria-label="Retour"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>' : '<span></span>'}<span class="dots" aria-hidden="true">${S.slice(0, last + 1).map((_, n) => `<i class="${n === i ? 'on' : ''}"></i>`).join('')}</span>${i < 2 ? '<button data-skip>Passer</button>' : again ? '<button data-end>Fermer</button>' : '<span></span>'}</div><div class="ob s${i}">${S[i]()}</div><button class="go" data-next>${label()}</button>${i === 2 && !again && !adult ? '<button class="alt" data-leave>J’ai moins de 18 ans</button>' : ''}`;
    d.querySelector('h2').tabIndex = -1; d.querySelector('h2').focus({ preventScroll: true });
    // Les exemples défilent seuls jusqu'au premier appui.
    if (i === 1 && !d.dataset.hand && !matchMedia('(prefers-reduced-motion:reduce)').matches) auto = setInterval(() => show((ex + 1) % EX.length), 6500);
  };
  const show = (n) => { ex = n; d.querySelectorAll('[data-ex]').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.ex === n)); d.querySelector('.cmp').innerHTML = cmp(); };
  const end = () => { clearInterval(auto); set('vu', 1); d.close(); d.remove(); $('text').focus(); };
  const next = async (b) => {
    if (i === 2 && again) return end(); if (i === last) return end();
    if (i === 2 && !adult) { b.disabled = true; try { await app.agree(); } catch { b.disabled = false; app.toast('Pas de connexion. Réessaie.'); return; } set('vu', 1); }
    i++; paint();
  };
  d.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.ex) { d.dataset.hand = 1; clearInterval(auto); show(+b.dataset.ex); } else if ('next' in b.dataset) next(b); else if ('back' in b.dataset) { i--; paint(); } else if ('skip' in b.dataset) { i = 2; paint(); } else if ('end' in b.dataset) end();
    else if ('leave' in b.dataset) { clearInterval(auto); d.innerHTML = '<div class="ob bye"><h2>TMK est réservé aux adultes.</h2><p>Reviens quand tu auras 18 ans.</p></div>'; }
    else if (b.dataset.do === 'inst') { if (window.__bip) { if (await Install.go()) b.classList.add('ok'); } else $('iosHelp').innerHTML = Install.list(); }
    else if (b.dataset.do === 'push') { if (IOS && !Push.can()) $('iosHelp').innerHTML = `<p class="tiny">Sur iPhone, installe d’abord TMK, puis active-les depuis l’appli.</p>${Install.list()}`; else if (await Push.enable()) b.classList.add('ok'); }
  };
  d.addEventListener('cancel', (e) => { e.preventDefault(); if (again) end(); });
  // Relief : la scène suit doucement le doigt ou la souris.
  d.onpointermove = (e) => { const s = d.querySelector('.scene'); if (s) { s.style.setProperty('--x', (e.clientX / innerWidth - .5).toFixed(3)); s.style.setProperty('--y', (e.clientY / innerHeight - .5).toFixed(3)); } };
  document.body.append(d); d.showModal(); paint();
}
