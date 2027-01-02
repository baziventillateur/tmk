// Mode Séduction : neuf personnages inventés, tous adultes. Le caractère est écrit côté serveur (PERSOS dans persos.ts), les photos sont prêtes d'avance.
const BASE = 'https://noqtcanisopyayehyjax.supabase.co/storage/v1/object/public/tmk-profils/';
const VUES = { 1: 0, cafe: 0, plage: 0, soiree: 1 };
export const NIVEAUX = ['🙂 Complice', '😏 Charme', '🔥 Intense', '🌶️ Coquin', '💋 Glamour'];
/** Ordre d'affichage : Glamour suit Intense. */
export const ORDRE = [0, 1, 2, 4, 3]; // le dernier ne contient que des photos ajoutées dans /admin/
/** Photos gardées pour plus tard, par niveau : envoyées au fil de la discussion, dans cet ordre (même ordre que SECRETES dans persos.ts). */
export const RANGS = {
  lucie: ['cuisine marche', 'ascenseur jazz bureau bar opera tango dentelle guipure', 'taxi orage regard'],
  ines: ['tarte velo echelle musee', 'train concert bal valse dentelle guipure', 'bougie fenetre regard'],
  jade: ['garde kebab karaoke concert', 'boite billard flipper toit dentelle guipure', 'moto voiture regard'],
  romy: ['atelier crepe bowling pigeon', 'manege rollers basse velours dentelle guipure', 'pluie orage regard'],
  carla: ['marche cuisine', 'cabriolet bureau piano hotel gala terrasse dentelle guipure', 'cave nuit regard'],
  maxime: ['cafetiere chien ski bois', 'voilier guitare costume smoking', 'cheminee tempete regard'],
  theo: ['brunch friperie fleurs loge', 'piste cabaret velours piano', 'tapis pluie regard'],
  yasmine: ['the amphi marche moto', 'mariage rooftop hotel danse dentelle guipure', 'bougie pluie regard'],
  victoria: ['pizza pyjama chien casting', 'defile coulisses opera cannes dentelle guipure', 'ascenseur pluie regard'],
};
for (const k of ['lucie', 'ines', 'jade', 'romy', 'carla', 'yasmine', 'victoria']) RANGS[k][4] = 'dosnu satin cuir';
export const SECRETES = Object.fromEntries(Object.entries(RANGS).map(([k, l]) => [k, l.filter(Boolean).join(' ').split(' ')]));
export const PROFILS = {
  lucie: { nom: 'Lucie', age: 29, metier: 'Assistante de direction', style: 'Séductrice', emoji: '😏', mot: 'Moi, j’adore séduire. Et je gagne souvent.', aime: ['Les regards appuyés', 'La répartie', 'Les dîners tard'], fuit: 'Les « wesh, ça va ? »', salut: 'Tiens, tu as choisi mon profil. Bon goût. 😏\n\nMoi c’est Lucie, 29 ans, assistante de direction : le jour je gère un patron, le soir je choisis avec qui je parle. Tu as trois messages pour me donner envie de rester. Commence par ton prénom. Et dis-moi : je peux t’appeler bébé ?' },
  ines: { nom: 'Inès', age: 27, metier: 'Libraire', style: 'Réservée', emoji: '🙈', mot: 'Je rougis vite. Mais je réponds toujours.', aime: ['Les lettres', 'Les silences', 'Les gens patients'], fuit: 'Ceux qui foncent', salut: 'Euh… bonjour. 🙈\n\nJe suis Inès, 27 ans, je tiens une petite librairie. Je suis un peu timide au début, alors vas-y doucement. Qu’est-ce qui t’a donné envie de m’écrire ? Et… tu t’appelles comment ?' },
  jade: { nom: 'Jade', age: 31, metier: 'Infirmière de nuit', style: 'Dévergondée', emoji: '🔥', mot: 'Je dis tout haut ce que tu penses tout bas.', aime: ['Le culot', 'Danser jusqu’à 5 h', 'Qu’on soit direct'], fuit: 'Les timides qui tournent autour du pot', salut: 'Enfin quelqu’un. 🔥\n\nJade, 31 ans, infirmière de nuit, zéro filtre. Je te préviens : je drague comme je conduis, trop vite. Alors, tu as du répondant ou je m’ennuie dans deux minutes ? Ton prénom, bébé. Maintenant.' },
  romy: { nom: 'Romy', age: 28, metier: 'Tatoueuse', style: 'Folle', emoji: '🤪', mot: 'J’ai adopté un pigeon. Il s’appelle Gérard.', aime: ['Les idées idiotes', 'Partir sans valise', 'Les défis'], fuit: 'Les plannings', salut: 'STOP. Avant de dire bonjour : raclette en plein été, oui ou non ? C’est éliminatoire. 🤪\n\nRomy, 28 ans, tatoueuse. J’ai un pigeon, trois ex qui me saluent encore et aucun plan pour ce soir. Ton prénom ? Sinon je t’appelle « mon ravioli ».' },
  yasmine: { nom: 'Yasmine', age: 25, metier: 'Étudiante en master de droit', style: 'Piquante', emoji: '🌹', mot: 'Convaincs-moi. Tu as trois phrases.', aime: ['Qu’on me fasse rire', 'Le thé à la menthe', 'Qu’on me tienne tête'], fuit: 'Les dragueurs lourds', salut: 'Ah, te voilà. 🌹\n\nMoi c’est Yasmine, 25 ans, étudiante en droit, marocaine d’origine. Je te préviens : je gagne toujours mes procès. Alors plaide ta cause, bébé : pourquoi je resterais te parler ce soir ? Et ton prénom, d’abord.' },
  victoria: { nom: 'Victoria', age: 23, metier: 'Mannequin', style: 'Top modèle', emoji: '👠', mot: 'Regarde-moi. Pas l’appareil.', aime: ['Les fous rires', 'La pizza à minuit', 'Les dimanches sans maquillage'], fuit: 'Ceux qui ne voient que mon physique', salut: 'Coucou toi. 👠\n\nMoi c’est Victoria, 23 ans, mannequin. Je sors d’un défilé, j’ai mal aux pieds et j’ai très envie d’une pizza. Tu as l’air plus drôle que tous les gens que j’ai croisés aujourd’hui. C’est quoi ton prénom, bébé ?' },
  carla: { nom: 'Carla', age: 43, metier: 'Directrice d’agence immobilière', style: 'MILF assumée', emoji: '🍷', mot: 'Je sais ce que je veux. Et toi ?', aime: ['Les hommes qui assument', 'Le bon vin', 'Prendre son temps'], fuit: 'Les jeux d’ados', salut: 'Bonsoir. 🍷\n\nCarla, 43 ans, divorcée, une agence à diriger et plus aucune envie de perdre mon temps. Je me sers un verre, tu m’expliques ce que tu fais sur mon profil. Ton prénom, d’abord. « Bébé », ce sera pour quand tu l’auras mérité.' },
  maxime: { nom: 'Maxime', age: 34, metier: 'Guide de haute montagne', style: 'Beau gosse', emoji: '🏔️', mot: 'Je te réchauffe ou tu me tiens tête ?', aime: ['Le grand air', 'Les rires francs', 'Qu’on me tienne tête'], fuit: 'Les chichis', salut: 'Salut toi. 🏔️\n\nMoi c’est Maxime, 34 ans, guide à Chamonix. Je rentre de là-haut, j’ai allumé un feu, et il reste une place. Comment tu t’appelles ?' },
  theo: { nom: 'Théo', age: 29, metier: 'Maquilleur de cabaret', style: 'Diva', emoji: '💅', mot: 'Je ne fais pas d’entrée. Je fais une apparition.', aime: ['Les potins', 'Les paillettes', 'Les gens qui osent'], fuit: 'Les chaussures moches', salut: 'Ah ! Enfin quelqu’un de goût. 💅\n\nThéo, 29 ans, maquilleur de cabaret, mon chou. Assieds-toi dans la lumière, que je te regarde. Ton prénom d’abord, et après tu me racontes tout.' },
};
/** Photos ajoutées dans /admin/ (table tmk_vues) : nom « x » et sept lettres. Dans chaque niveau, elles passent d'abord. */
let ajouts = [];
export const charge = async (sb) => { const { data } = await sb.from('tmk_vues').select('perso, vue, niveau, texte, demande').order('created_at', { ascending: false }); if (data) ajouts = data.filter((v) => !v.demande); return data ?? ajouts; };
/** Toutes les photos déjà envoyées dans cette discussion, même très haut. */
export const envoyees = (c) => [...new Set(c.turns.flatMap((t) => t.role === 'assistant' ? [...t.text.matchAll(TAG)].map((m) => m[2]).filter((v) => v !== '1') : []))];
/** Une photo pas encore envoyée dans cette discussion, pour l'accueillir à son retour. */
export const inedite = (c, k) => { const vues = new Set(c.turns.flatMap((t) => [...t.text.matchAll(TAG)].map((m) => m[2]))), l = RANGS[k].slice(1).filter(Boolean).join(' ').split(' ').filter((v) => !vues.has(v)); return l.length ? `\n\n[photo:${k}-${l[Math.floor(Math.random() * l.length)]}]` : ''; };
/** Toutes les photos d'un profil : [nom, niveau], de la plus sage à la plus intense. */
export const vuesDe = (k) => ORDRE.flatMap((n) => [...Object.keys(VUES).filter((v) => VUES[v] === n), ...ajouts.filter((a) => a.perso === k && a.niveau === n).map((a) => a.vue), ...(RANGS[k][n]?.split(' ') ?? [])].map((v) => [v, n]));
export const url = (p, v) => `${BASE}${p}-${v}?v=3`, mini = (p) => `profils/${p}.webp`;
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
export const avecPhotos = (h) => h.replace(TAG, (x, p, v) => PROFILS[p] && (v in VUES || SECRETES[p].includes(v) || /^x[a-z]{7}$/.test(v)) ? `<img class="ph" src="${url(p, v)}" alt="Photo de ${PROFILS[p].nom}" width="224" height="300">` : '').replace(/\[pho?t?o?(:[a-z1-]*)?(?=<|$)/g, '');
export const etiquette = () => '<button class="modsed" data-seduction>😏 Mode séduction</button>';
/** Choix du profil, ouvert par l'étiquette. */
export const profils = (o) => { o.charge?.().catch(() => {}); o.open(`<button class="ic x" data-close aria-label="Fermer">✕</button><h2>😏 Mode séduction</h2><p class="met">Choisis avec qui tu parles.</p><div class="pros">${Object.entries(PROFILS).map(([k, p]) => `<button data-profil="${k}"><img src="${mini(k)}" alt="" width="96" height="128"><b>${p.nom}, ${p.age}</b><small>${p.style}</small></button>`).join('')}</div><p class="tiny">Personnages inventés, joués par une IA.</p>`, 'fiche'); document.querySelectorAll('#dlg [data-profil]').forEach((b) => { b.onclick = () => fiche(b.dataset.profil, o); }); };
export function fiche(k, { open, parler, discussions }) {
  // Nettes : les deux premières, puis celles qu'elle a déjà envoyées dans une discussion.
  const l0 = vuesDe(k), vues = l0.map(([v]) => v), niveau = (v) => l0.find((x) => x[0] === v)[1], recues = new Set(discussions().filter((c) => persoDe(c) === k).flatMap((c) => c.turns).flatMap((t) => t.role === 'assistant' ? [...t.text.matchAll(TAG)].map((m) => m[2]) : []));
  const p = PROFILS[k], l = Object.keys(PROFILS), autre = l[(l.indexOf(k) + 1) % l.length];
  open(`<button class="ic x" data-close aria-label="Fermer">✕</button><div class="niv">${ORDRE.map((i) => [NIVEAUX[i], i]).map(([n, i]) => vues.some((v) => niveau(v) === i) ? `<button data-niv="${i}"${i ? '' : ' class="on"'}>${n}</button>` : '').join('')}</div><div class="gal">${vues.map((v, i) => { const n = niveau(v), un = i === vues.findIndex((x) => niveau(x) === n) ? ` data-n="${n}"` : '', net = i < 2 || recues.has(v), im = `<img src="${url(k, v)}" alt="${net ? `Photo de ${p.nom}` : ''}" width="224" height="300" ${i > 1 ? 'loading="lazy"' : ''}${net ? un : ''}>`; return net ? im : `<button class="flou" data-flou${un}>${im}<span>🔒<b>Parle-lui pour la voir</b></span></button>`; }).join('')}</div>
    <h2>${p.nom}, ${p.age} ans <span class="sty">${p.emoji} ${p.style}</span></h2><p class="met">${p.metier}</p><p class="mot">« ${p.mot} »</p>
    <ul class="crit">${p.aime.map((a) => `<li>💚 ${a}</li>`).join('')}<li>🚫 ${p.fuit}</li></ul>
    <button class="go" id="parler">Parler à ${p.nom}</button><div class="suite"><button class="alt" id="tous">Tous les profils</button><button class="alt" id="autre">${PROFILS[autre].nom} ›</button></div><p class="tiny">Personnage inventé, joué par une IA. Photos créées par IA.</p>`, 'fiche');
  document.getElementById('dlg').scrollTop = 0;
  const gal = document.querySelector('#dlg .gal'), bs = [...document.querySelectorAll('#dlg [data-niv]')], ou = (i) => gal.querySelector(`[data-n="${i}"]`).offsetLeft - gal.firstElementChild.offsetLeft;
  bs.forEach((b) => { b.onclick = () => gal.scrollTo({ left: ou(b.dataset.niv), behavior: 'smooth' }); }); gal.onscroll = () => { const fin = gal.scrollLeft >= gal.scrollWidth - gal.clientWidth - 4, a = fin ? bs.at(-1) : bs.findLast((b) => gal.scrollLeft >= ou(b.dataset.niv) - 20) ?? bs[0]; if (a.classList.contains('on')) return; bs.forEach((b) => b.classList.toggle('on', b === a)); const r = a.parentNode; r.scrollTo({ left: a.offsetLeft - r.offsetLeft - 60, behavior: 'smooth' }); };
  document.getElementById('tous').onclick = () => profils({ open, parler, discussions });
  document.getElementById('parler').onclick = () => parler(k); document.getElementById('autre').onclick = () => fiche(autre, { open, parler, discussions });
  document.querySelectorAll('[data-flou]').forEach((b) => { b.onclick = () => parler(k); });
}
