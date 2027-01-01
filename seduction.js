// Mode Séduction : sept personnages inventés, tous adultes. Le caractère est écrit côté serveur (PERSOS dans persos.ts), les photos sont prêtes d'avance.
const BASE = 'https://noqtcanisopyayehyjax.supabase.co/storage/v1/object/public/tmk-profils/';
const VUES = { 1: 'Portrait', cafe: 'Au café', soiree: 'En soirée', plage: 'À la plage' };
/** Photos gardées pour plus tard : envoyées au fil de la discussion (mêmes noms que SECRETES dans persos.ts). */
export const SECRETES = { lucie: ['ascenseur', 'jazz', 'taxi', 'opera'], ines: ['bougie', 'echelle', 'train', 'bal'], jade: ['boite', 'moto', 'karaoke', 'toit'], romy: ['pluie', 'manege', 'basse', 'pigeon'], carla: ['cabriolet', 'cave', 'piano', 'gala'], maxime: ['ski', 'voilier', 'cheminee', 'costume'], theo: ['loge', 'fleurs', 'piste', 'cabaret'] };
export const PROFILS = {
  lucie: { nom: 'Lucie', age: 29, metier: 'Assistante de direction', style: 'Séductrice', emoji: '😏', mot: 'Moi, j’adore séduire. Et je gagne souvent.', aime: ['Les regards appuyés', 'La répartie', 'Les dîners tard'], fuit: 'Les « wesh, ça va ? »', salut: 'Tiens, tu as choisi mon profil. Bon goût. 😏\n\nMoi c’est Lucie, 29 ans, assistante de direction : le jour je gère un patron, le soir je choisis avec qui je parle. Tu as trois messages pour me donner envie de rester. Commence par ton prénom. Et dis-moi : je peux t’appeler bébé ?' },
  ines: { nom: 'Inès', age: 27, metier: 'Libraire', style: 'Réservée', emoji: '🙈', mot: 'Je rougis vite. Mais je réponds toujours.', aime: ['Les lettres', 'Les silences', 'Les gens patients'], fuit: 'Ceux qui foncent', salut: 'Euh… bonjour. 🙈\n\nJe suis Inès, 27 ans, je tiens une petite librairie. Je suis un peu timide au début, alors vas-y doucement. Qu’est-ce qui t’a donné envie de m’écrire ? Et… tu t’appelles comment ?' },
  jade: { nom: 'Jade', age: 31, metier: 'Infirmière de nuit', style: 'Dévergondée', emoji: '🔥', mot: 'Je dis tout haut ce que tu penses tout bas.', aime: ['Le culot', 'Danser jusqu’à 5 h', 'Qu’on soit direct'], fuit: 'Les timides qui tournent autour du pot', salut: 'Enfin quelqu’un. 🔥\n\nJade, 31 ans, infirmière de nuit, zéro filtre. Je te préviens : je drague comme je conduis, trop vite. Alors, tu as du répondant ou je m’ennuie dans deux minutes ? Ton prénom, bébé. Maintenant.' },
  romy: { nom: 'Romy', age: 28, metier: 'Tatoueuse', style: 'Folle', emoji: '🤪', mot: 'J’ai adopté un pigeon. Il s’appelle Gérard.', aime: ['Les idées idiotes', 'Partir sans valise', 'Les défis'], fuit: 'Les plannings', salut: 'STOP. Avant de dire bonjour : raclette en plein été, oui ou non ? C’est éliminatoire. 🤪\n\nRomy, 28 ans, tatoueuse. J’ai un pigeon, trois ex qui me saluent encore et aucun plan pour ce soir. Ton prénom ? Sinon je t’appelle « mon ravioli ».' },
  carla: { nom: 'Carla', age: 43, metier: 'Directrice d’agence immobilière', style: 'MILF assumée', emoji: '🍷', mot: 'Je sais ce que je veux. Et toi ?', aime: ['Les hommes qui assument', 'Le bon vin', 'Prendre son temps'], fuit: 'Les jeux d’ados', salut: 'Bonsoir. 🍷\n\nCarla, 43 ans, divorcée, une agence à diriger et plus aucune envie de perdre mon temps. Je me sers un verre, tu m’expliques ce que tu fais sur mon profil. Ton prénom, d’abord. « Bébé », ce sera pour quand tu l’auras mérité.' },
  maxime: { nom: 'Maxime', age: 34, metier: 'Guide de haute montagne', style: 'Beau gosse', emoji: '🏔️', mot: 'Je te réchauffe ou tu me tiens tête ?', aime: ['Le grand air', 'Les rires francs', 'Qu’on me tienne tête'], fuit: 'Les chichis', salut: 'Salut toi. 🏔️\n\nMoi c’est Maxime, 34 ans, guide à Chamonix. Je rentre de là-haut, j’ai allumé un feu, et il reste une place. Comment tu t’appelles ?' },
  theo: { nom: 'Théo', age: 29, metier: 'Maquilleur de cabaret', style: 'Diva', emoji: '💅', mot: 'Je ne fais pas d’entrée. Je fais une apparition.', aime: ['Les potins', 'Les paillettes', 'Les gens qui osent'], fuit: 'Les chaussures moches', salut: 'Ah ! Enfin quelqu’un de goût. 💅\n\nThéo, 29 ans, maquilleur de cabaret, mon chou. Assieds-toi dans la lumière, que je te regarde. Ton prénom d’abord, et après tu me racontes tout.' },
};
const url = (p, v) => `${BASE}${p}-${v}?v=2`, mini = (p) => `profils/${p}.webp`;
const TAG = /\[photo:([a-z]+)-([a-z1]+)\]/g;
/** Personnage d'une discussion : reconnu à son premier message, qui suit l'historique synchronisé. */
export const persoDe = (c) => { const t = c?.turns?.[0], m = t?.role === 'assistant' && /^\[photo:([a-z]+)-1\]/.exec(t.text); return m && PROFILS[m[1]] ? m[1] : null; };
/** Un personnage parle, il ne se raconte pas : les gestes entre astérisques sont retirés, un simple mot appuyé reste. « fini » faux : réponse en cours d'écriture. */
export function sansGestes(s, fini = true) {
  const t = s.replace(/\*{2,}/g, '*').replace(/(^|[\s(])_([^_\n]+)_(?=[\s.,;:!?)…]|$)/gm, '$1*$2*');
  const debut = (i) => /(^|[\n.!?…»\p{Extended_Pictographic}\uFE0F])[ \t]*$/u.test(t.slice(0, i));
  let r = t.replace(/\*([^*\n]+)\*/g, (x, g, i) => g.trim().split(/\s+/).length > 2 || (debut(i) && !/^\s*[,;:]/.test(t.slice(i + x.length))) ? '' : g);
  if (!fini) r = r.replace(/\*[^*\n]*$/, '');
  r = r.replace(/\*/g, '').replace(/[ \t]{2,}/g, ' ').replace(/^[ \t]+/gm, '').replace(/\n{3,}/g, '\n\n').trim();
  return r || !fini ? r : s.replace(/[*_]/g, '').trim();
}
export const sansPhotos = (s) => s.replace(TAG, '').trim();
/** Après mise en forme : la balise devient une photo ; une balise encore incomplète est cachée. */
export const avecPhotos = (h) => h.replace(TAG, (x, p, v) => PROFILS[p] && (VUES[v] || SECRETES[p].includes(v)) ? `<img class="ph" src="${url(p, v)}" alt="Photo de ${PROFILS[p].nom}" width="224" height="300">` : '').replace(/\[pho?t?o?(:[a-z1-]*)?(?=<|$)/g, '');
export const etiquette = () => '<button class="modsed" data-seduction>😏 Mode séduction</button>';
/** Choix du profil, ouvert par l'étiquette. */
export const profils = (o) => { o.open(`<button class="ic x" data-close aria-label="Fermer">✕</button><h2>😏 Mode séduction</h2><p class="met">Choisis avec qui tu parles.</p><div class="pros">${Object.entries(PROFILS).map(([k, p]) => `<button data-profil="${k}"><img src="${mini(k)}" alt="" width="96" height="128"><b>${p.nom}, ${p.age}</b><small>${p.style}</small></button>`).join('')}</div><p class="tiny">Personnages inventés, joués par une IA.</p>`, 'fiche'); document.querySelectorAll('#dlg [data-profil]').forEach((b) => { b.onclick = () => fiche(b.dataset.profil, o); }); };
export function fiche(k, { open, parler, discussions }) {
  // Nettes : les deux premières, puis celles qu'elle a déjà envoyées dans une discussion.
  const vues = [...Object.keys(VUES), ...SECRETES[k]], recues = new Set(discussions().filter((c) => persoDe(c) === k).flatMap((c) => c.turns).flatMap((t) => t.role === 'assistant' ? [...t.text.matchAll(TAG)].map((m) => m[2]) : []));
  const p = PROFILS[k], l = Object.keys(PROFILS), autre = l[(l.indexOf(k) + 1) % l.length];
  open(`<button class="ic x" data-close aria-label="Fermer">✕</button><div class="gal">${vues.map((v, i) => { const net = i < 2 || recues.has(v), im = `<img src="${url(k, v)}" alt="${net ? `Photo de ${p.nom}` : ''}" width="224" height="300" ${i > 1 ? 'loading="lazy"' : ''}>`; return net ? im : `<button class="flou" data-flou>${im}<span>🔒<b>Parle-lui pour la voir</b></span></button>`; }).join('')}</div>
    <h2>${p.nom}, ${p.age} ans <span class="sty">${p.emoji} ${p.style}</span></h2><p class="met">${p.metier}</p><p class="mot">« ${p.mot} »</p>
    <ul class="crit">${p.aime.map((a) => `<li>💚 ${a}</li>`).join('')}<li>🚫 ${p.fuit}</li></ul>
    <button class="go" id="parler">Parler à ${p.nom}</button><div class="suite"><button class="alt" id="tous">Tous les profils</button><button class="alt" id="autre">${PROFILS[autre].nom} ›</button></div><p class="tiny">Personnage inventé, joué par une IA. Photos créées par IA.</p>`, 'fiche');
  document.getElementById('dlg').scrollTop = 0;
  document.getElementById('tous').onclick = () => profils({ open, parler, discussions });
  document.getElementById('parler').onclick = () => parler(k); document.getElementById('autre').onclick = () => fiche(autre, { open, parler, discussions });
  document.querySelectorAll('[data-flou]').forEach((b) => { b.onclick = () => parler(k); });
}
