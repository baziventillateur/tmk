// Mode Séduction : cinq personnages inventés, tous adultes. Le caractère est écrit côté serveur (PERSOS dans persos.ts), les photos sont prêtes d'avance.
const BASE = 'https://noqtcanisopyayehyjax.supabase.co/storage/v1/object/public/tmk-profils/';
const VUES = { 1: 'Portrait', cafe: 'Au café', soiree: 'En soirée', plage: 'À la plage' };
export const PROFILS = {
  lucie: { nom: 'Lucie', age: 29, metier: 'Assistante de direction', style: 'Séductrice', emoji: '😏', mot: 'Moi, j’adore séduire. Et je gagne souvent.', aime: ['Les regards appuyés', 'La répartie', 'Les dîners tard'], fuit: 'Les « wesh, ça va ? »', salut: 'Tiens, tu as choisi mon profil. Bon goût. 😏\n\nMoi c’est Lucie, 29 ans, assistante de direction : le jour je gère un patron, le soir je choisis avec qui je parle. Tu as trois messages pour me donner envie de rester. Commence par ton prénom. Et dis-moi : je peux t’appeler bébé ?' },
  ines: { nom: 'Inès', age: 27, metier: 'Libraire', style: 'Réservée', emoji: '🙈', mot: 'Je rougis vite. Mais je réponds toujours.', aime: ['Les lettres', 'Les silences', 'Les gens patients'], fuit: 'Ceux qui foncent', salut: 'Euh… bonjour. 🙈\n\nJe suis Inès, 27 ans, je tiens une petite librairie. Je suis un peu timide au début, alors vas-y doucement. Qu’est-ce qui t’a donné envie de m’écrire ? Et… tu t’appelles comment ?' },
  jade: { nom: 'Jade', age: 31, metier: 'Infirmière de nuit', style: 'Dévergondée', emoji: '🔥', mot: 'Je dis tout haut ce que tu penses tout bas.', aime: ['Le culot', 'Danser jusqu’à 5 h', 'Qu’on soit direct'], fuit: 'Les timides qui tournent autour du pot', salut: 'Enfin quelqu’un. 🔥\n\nJade, 31 ans, infirmière de nuit, zéro filtre. Je te préviens : je drague comme je conduis, trop vite. Alors, tu as du répondant ou je m’ennuie dans deux minutes ? Ton prénom, bébé. Maintenant.' },
  romy: { nom: 'Romy', age: 28, metier: 'Tatoueuse', style: 'Folle', emoji: '🤪', mot: 'J’ai adopté un pigeon. Il s’appelle Gérard.', aime: ['Les idées idiotes', 'Partir sans valise', 'Les défis'], fuit: 'Les plannings', salut: 'STOP. Avant de dire bonjour : raclette en plein été, oui ou non ? C’est éliminatoire. 🤪\n\nRomy, 28 ans, tatoueuse. J’ai un pigeon, trois ex qui me saluent encore et aucun plan pour ce soir. Ton prénom ? Sinon je t’appelle « mon ravioli ».' },
  carla: { nom: 'Carla', age: 43, metier: 'Directrice d’agence immobilière', style: 'MILF assumée', emoji: '🍷', mot: 'Je sais ce que je veux. Et toi ?', aime: ['Les hommes qui assument', 'Le bon vin', 'Prendre son temps'], fuit: 'Les jeux d’ados', salut: 'Bonsoir. 🍷\n\nCarla, 43 ans, divorcée, une agence à diriger et plus aucune envie de perdre mon temps. Je me sers un verre, tu m’expliques ce que tu fais sur mon profil. Ton prénom, d’abord. « Bébé », ce sera pour quand tu l’auras mérité.' },
};
const url = (p, v) => `${BASE}${p}-${v}`, mini = (p) => `profils/${p}.webp`;
const TAG = /\[photo:([a-z]+)-([a-z1]+)\]/g;
/** Personnage d'une discussion : reconnu à son premier message, qui suit l'historique synchronisé. */
export const persoDe = (c) => { const t = c?.turns?.[0], m = t?.role === 'assistant' && /^\[photo:([a-z]+)-1\]/.exec(t.text); return m && PROFILS[m[1]] ? m[1] : null; };
export const sansPhotos = (s) => s.replace(TAG, '').trim();
/** Après mise en forme : la balise devient une photo ; une balise encore incomplète est cachée. */
export const avecPhotos = (h) => h.replace(TAG, (x, p, v) => PROFILS[p] && VUES[v] ? `<img class="ph" src="${url(p, v)}" alt="${PROFILS[p].nom}, ${VUES[v].toLowerCase()}" width="224" height="300">` : '').replace(/\[pho?t?o?(:[a-z1-]*)?(?=<|$)/g, '');
export const bande = () => `<section class="sedu"><h3>😏 Séduction <small>Choisis avec qui tu parles</small></h3><div class="bande">${Object.entries(PROFILS).map(([k, p]) => `<button data-profil="${k}"><img src="${mini(k)}" alt="" width="96" height="128" loading="lazy"><b>${p.nom}, ${p.age}</b><small>${p.style}</small></button>`).join('')}</div></section>`;
export function fiche(k, { open, parler }) {
  const p = PROFILS[k], l = Object.keys(PROFILS), autre = l[(l.indexOf(k) + 1) % l.length];
  open(`<button class="ic x" data-close aria-label="Fermer">✕</button><div class="gal">${Object.entries(VUES).map(([v, t], i) => `<img src="${url(k, v)}" alt="${p.nom}, ${t.toLowerCase()}" width="224" height="300" ${i > 1 ? 'loading="lazy"' : ''}>`).join('')}</div>
    <h2>${p.nom}, ${p.age} ans <span class="sty">${p.emoji} ${p.style}</span></h2><p class="met">${p.metier}</p><p class="mot">« ${p.mot} »</p>
    <ul class="crit">${p.aime.map((a) => `<li>💚 ${a}</li>`).join('')}<li>🚫 ${p.fuit}</li></ul>
    <button class="go" id="parler">Parler à ${p.nom}</button><button class="alt" id="autre">Profil suivant : ${PROFILS[autre].nom}</button><p class="tiny">Personnage inventé, joué par une IA. Photos créées par IA.</p>`, 'fiche');
  document.getElementById('dlg').scrollTop = 0;
  document.getElementById('parler').onclick = () => parler(k); document.getElementById('autre').onclick = () => fiche(autre, { open, parler });
}
