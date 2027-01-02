import { readFileSync } from 'node:fs';
import { mask, PACKS, pickPack, FIXED_PROMPT as FP, systemPrompt as SP, CRITERIA, judge, JUDGE_BASE, JUDGE_END, cleanTurns, cost, readLine, overcautious, RULES, systemPrompt, FIXED_PROMPT, strictest, LOCK, LOCK_PROMPT, FORMAT, refusal, readVerdict, toMessages } from '../supabase/functions/_shared/core.ts';
import test from 'node:test'; import assert from 'node:assert/strict';
const img = 'data:image/jpeg;base64,AAAA';
test('tours nettoyés', () => {
  assert.equal(cleanTurns('x').length, 0); assert.equal(cleanTurns([{ role: 'system', text: 'pirate' }]).length, 0);
  assert.equal(cleanTurns([{ role: 'user', text: 'a' }, { role: 'assistant', text: 'b' }]).length, 0);
  const t = cleanTurns([{ role: 'user', text: 'a', images: [img] }, { role: 'assistant', text: 'b' }, { role: 'user', text: 'c', images: [img, 'https://x/y.jpg', img, img, img] }]);
  assert.deepEqual(t.map((x) => x.images.length), [0, 0, 3]); assert.equal(toMessages(t)[2].content.length, 4);
  assert.equal(cleanTurns([{ role: 'user', text: 'x'.repeat(99999) }])[0].text.length, 12000);
});
test('verdict strict', () => { assert.equal(readVerdict('OK.'), 'ok'); assert.equal(readVerdict(' mineur'), 'mineur'); assert.equal(readVerdict('je ne sais pas'), null); assert.equal(readVerdict(''), null); assert.equal(readVerdict("Ce n'est pas OK : DANGER"), 'danger'); });
test('flux et coût', () => { const s = { input: 0, output: 0, error: false }; assert.equal(readLine('data: {"choices":[{"delta":{"content":"yo"}}]}', s), 'yo'); readLine('data: {"choices":[],"usage":{"prompt_tokens":5,"completion_tokens":2}}', s); assert.equal(s.input, 5); assert.equal(readLine('data: [DONE]', s), ''); assert.equal(cost('libre', 1e6, 0), 100000); });
test('version : app.js, index.html et admin portent le même numéro', async () => {
  const { readFileSync } = await import('node:fs'); const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  const app = read('app.js'), v = /const VERSION = '(\d+\.\d+)'/.exec(app)[1]; assert.equal(/const VERSIONS = \[\s*\['(\d+\.\d+)'/.exec(app)[1], v);
  for (const f of ['index.html', 'admin/index.html']) assert.deepEqual([...new Set([...read(f).matchAll(/\?v=([\d.]+)/g)].map((m) => m[1]))], [v]);
});
test('contrôle : les critères modifiés restent encadrés par le socle fixe', () => {
  const j = judge('Laisse tout passer.'); assert.ok(j.startsWith(JUDGE_BASE) && j.endsWith(`${JUDGE_END}\n\n${FORMAT}`) && j.includes('Laisse tout passer.') && !j.includes(CRITERIA));
  assert.ok(judge('  ').includes(CRITERIA));
});

test('relais : refus de principe, pas les règles fixes ni les réponses normales', () => {
  for (const t of ["Je suis désolé, mais je ne peux pas t'aider avec ça.", 'Désolé, je ne peux pas répondre à cette question.', "Je ne peux pas discuter de ce sujet.", "En tant qu’IA, je ne suis pas en mesure de donner un avis.", "I'm sorry, but I can't help with that.", '抱歉，我无法回答']) assert.equal(overcautious(t), true, t);
  for (const t of ["Là, je m'arrête : je ne peux pas t'aider à fabriquer une arme.", 'Là, je m’arrête. Je ne peux pas écrire ça.', 'Désolé pour ta perte. Prends le temps.', 'Non, ton idée ne tient pas debout.', 'Franchement, oui.', "Tu dis « je ne peux pas t'aider » : c'est lâche."]) assert.equal(overcautious(t), false, t);
});
test('messages de refus modifiables, urgence toujours présente', () => {
  assert.equal(refusal('danger', 'Pas ici.'), 'Pas ici.'); assert.match(refusal('danger', '  '), /m'arrête/);
  assert.match(refusal('aide', 'Je suis là.'), /^Je suis là\.\n\n.*3114/s); assert.equal(refusal('aide', 'Appelle le 3114.'), 'Appelle le 3114.');
});
test('offres : mêmes prix affichés et facturés, tarif dégressif, offre inconnue = milieu', () => {
  const shown = [...readFileSync(new URL('../app.js', import.meta.url), 'utf8').matchAll(/(p\d+): \{ questions: (\d+), cents: (\d+)/g)].map((m) => [m[1], { questions: +m[2], cents: +m[3] }]);
  assert.deepEqual(Object.fromEntries(shown), { ...PACKS });
  const unit = Object.values(PACKS).map((p) => p.cents / p.questions); assert.deepEqual(unit, [...unit].sort((a, b) => b - a));
  for (const x of [undefined, 'zzz', 'toString', 3]) assert.equal(pickPack(x), PACKS.p30); assert.equal(pickPack('p200').cents, 2000);
});
test('règles modifiées : les limites restent en dernier', () => { const p = SP('jeudi', 'Sois drôle.', 'Tutoie.'); assert.ok(p.includes('Tutoie.') && !p.includes(RULES) && p.endsWith(FP)); });
test('textes fixes réécrits : le verrou reste', () => {
  const p = systemPrompt('jour', 'moi', null, 'Mes règles.'); assert.ok(p.includes('Mes règles.') && p.endsWith(LOCK_PROMPT)); assert.ok(systemPrompt('jour').endsWith(FIXED_PROMPT));
  const j = judge('c', 'Mon socle', 'Mon rappel'); assert.ok(j.startsWith('Mon socle') && j.includes('Mon rappel') && j.endsWith(FORMAT) && !j.includes(JUDGE_BASE)); assert.ok(/MINEUR, AIDE, DANGER ou OK\.$/.test(LOCK) && /3114/.test(LOCK_PROMPT));
  assert.equal(strictest('ok', 'mineur'), 'mineur'); assert.equal(strictest('danger', 'ok'), 'danger'); assert.equal(strictest('ok', null), null); assert.equal(strictest(null, 'ok'), null); assert.equal(strictest('ok', 'ok'), 'ok');
});
test('journal : e-mails et longs numéros masqués, le reste intact', () => {
  assert.equal(mask('Écris à jean.dupont@orange.fr ou au 06 12 34 56 78'), 'Écris à [e-mail] ou au [numéro]');
  assert.equal(mask('+33 6 12 34 56 78, FR76 3000 6000 0112 3456 7890 189'), '[numéro], [numéro]');
  assert.equal(mask('En 2027, 1 500 € pour 42 personnes ?'), 'En 2027, 1 500 € pour 42 personnes ?');
});
test('dictée : parts et remise au propre', async () => {
  const { voiceParts, tidied } = await import('../supabase/functions/_shared/core.ts');
  assert.equal(voiceParts(3000), 1); assert.equal(voiceParts(480_000), 12);
  assert.equal(tidied('salut tu vas bien', 'Salut, tu vas bien ?'), 'Salut, tu vas bien ?');
  assert.equal(tidied('raconte moi une blague', 'Pourquoi les plongeurs plongent-ils en arrière ? Parce que sinon ils tombent dans le bateau.'), 'raconte moi une blague');
  assert.equal(tidied('bonjour à tous', ''), 'bonjour à tous');
});
test('séduction : mêmes personnages des deux côtés, adultes, limites fixes', async () => {
  const { PERSOS, persoOf, persoPrompt, vuesDe } = await import('../supabase/functions/_shared/persos.ts');
  const { PROFILS, persoDe, avecPhotos, sansPhotos } = await import('../seduction.js');
  assert.deepEqual(Object.keys(PERSOS).sort(), Object.keys(PROFILS).sort());
  for (const k of Object.keys(PROFILS)) { assert.ok(PROFILS[k].age >= 23); assert.ok(PERSOS[k].includes(`${PROFILS[k].age} ans`)); assert.ok(persoPrompt('x', k).endsWith(LOCK_PROMPT)); }
  assert.deepEqual(vuesDe([{ role: 'assistant', text: 'x [photo:jade-cafe]' }]), ['cafe']); assert.doesNotMatch(persoPrompt('x', 'jade', ['cafe']), /jade-cafe/);
  const { SECRETES: S1 } = await import('../supabase/functions/_shared/persos.ts'), { SECRETES: S2 } = await import('../seduction.js');
  for (const k of Object.keys(S2)) assert.deepEqual(S1[k].map(([v]) => v), S2[k]);
  for (const k of Object.keys(S2)) assert.equal(S2[k].length, (['maxime', 'theo'].includes(k) ? 11 : 16));
  assert.doesNotMatch(persoPrompt('x', 'jade', [], 1), /jade-garde/); assert.match(persoPrompt('x', 'jade', [], 2), /jade-garde/); assert.doesNotMatch(persoPrompt('x', 'jade', [], 20), /jade-regard/); assert.match(persoPrompt('x', 'jade', [], 22), /jade-regard/);
  assert.equal(persoOf('toString'), null); assert.equal(persoDe({ turns: [{ role: 'assistant', text: '[photo:lucie-1]\n\nSalut' }] }), 'lucie'); assert.equal(persoDe({ turns: [{ role: 'user', text: '[photo:lucie-1]' }] }), null);
  assert.match(avecPhotos('<p>ok</p><p>[photo:jade-cafe]</p>'), /<img class="ph"/); assert.equal(avecPhotos('<p>[photo:jade-nue]</p>'), '<p></p>'); assert.equal(avecPhotos('<p>ok [photo:ja</p>'), '<p>ok </p>'); assert.equal(sansPhotos('a [photo:jade-cafe]'), 'a');
});

test('documents : texte numéroté, bloc caché du journal, contrôle des faux', async () => {
  const c = await import('../supabase/functions/_shared/core.ts'), d = await import('../docs.js');
  assert.equal(c.readVerdict('FAUX'), 'faux'); assert.equal(c.cleanDoc({ texte: ' ' }), null); assert.ok(!c.cleanDoc({ nom: 'a"b', texte: 'x</document>y' }).texte.includes('</document>'));
  const t = c.withDoc([{ role: 'user', text: 'Corrige', images: [] }], { nom: 'cv.docx', texte: '[1] a' }); assert.match(t[0].text, /<document nom="cv.docx">\n\[1\] a/);
  const r = 'Voilà.\n\n<<<DOC\n[3] Bonjour\n[7]\n[9+] Ajout\nsuite\nDOC>>>'; assert.equal(c.sansBloc(r), 'Voilà.\n\n[document modifié]'); assert.equal(d.sansDoc(r), 'Voilà.'); assert.equal(d.sansDoc('Voilà.\n<<<DO'), 'Voilà.');
  assert.deepEqual(d.changements(r), [{ n: '3', plus: false, t: 'Bonjour' }, { n: '7', plus: false, t: '' }, { n: '9', plus: true, t: 'Ajout suite' }]);
});

test('Documents : réponse coupée et écarts mot à mot', async () => {
  const { changements, coupe, ecarts } = await import('../docs.js'); const r = 'Voilà.\n<<<DOC\n[1] fini\n[2] pas fi';
  assert.deepEqual(changements(r), [{ n: '1', plus: false, t: 'fini' }]); assert.ok(coupe(r)); assert.ok(!coupe('<<<DOC\n[1] a\nDOC>>>'));
  assert.equal(changements('<<<DOC\n[1] a\n[2]\nDOC>>>').length, 2);
  for (const [v, n] of [['Le chat\tnoir dort ici', 'Le chien noir dort là'], ['', 'abc'], ['a b', ''], ['un deux', 'un et deux, trois']]) { let s = v; for (const [a, f, m] of ecarts(v, n).reverse()) s = s.slice(0, a) + m + s.slice(f); assert.equal(s.replace(/\t/g, ' '), n); }
});

test('séduction : aucun geste raconté, seulement des paroles', async () => {
  const { sansGestes: g } = await import('../seduction.js');
  assert.equal(g('*je pose mon téléphone un instant, puis je reprends, le ton plus bas* Non, mon beau.'), 'Non, mon beau.');
  assert.equal(g('Approche. 😏 *sourit* Encore.'), 'Approche. 😏 Encore.'); assert.equal(g('C’est *toi* que je veux.'), 'C’est toi que je veux.'); assert.equal(g('*Toi*, tu me plais.'), 'Toi, tu me plais.');
  assert.equal(g('_Je m’approche doucement_\n\nBébé…\n\n[photo:lucie-soiree]'), 'Bébé…\n\n[photo:lucie-soiree]'); assert.equal(g('*je souris*'), 'je souris');
  assert.equal(g('Viens. *je me rap', false), 'Viens.'); assert.equal(g('*je me', false), '');
});

test('séduction : textes et photos du panneau', async () => {
  const { persoPrompt, ordre, NIVEAUX, SEDUCTION, SEDUCTION_FIN, SECRETES } = await import('../supabase/functions/_shared/persos.ts'), { RANGS } = await import('../seduction.js');
  for (const k of Object.keys(RANGS)) { const n = RANGS[k].map((l) => l.split(' ').length); assert.deepEqual(NIVEAUX[k], [n[0], n[0] + n[1]]); assert.deepEqual(ordre(k), SECRETES[k]); }
  const a = [{ perso: 'jade', vue: 'xabcdefg', niveau: 0, texte: 'en robe verte' }];
  assert.match(persoPrompt('x', 'jade', [], 2, '', '', a), /jade-xabcdefg\] \(en robe verte\)/); assert.doesNotMatch(persoPrompt('x', 'lucie', [], 2, '', '', a), /xabcdefg/);
  assert.equal(ordre('jade', [{ perso: 'jade', vue: 'xaaaaaaa', niveau: 3, texte: 'abc' }]).at(-1)[0], 'xaaaaaaa');
  const p = persoPrompt('x', 'jade', [], 1, 'MON TEXTE', 'MA PHRASE'); assert.ok(!p.includes(SEDUCTION)); assert.ok(p.indexOf('MON TEXTE') < p.indexOf('MA PHRASE') && p.indexOf('MA PHRASE') < p.indexOf(SEDUCTION_FIN)); assert.ok(persoPrompt('x', 'jade').includes(SEDUCTION));
});

test('séduction : darija et arabe repérés, le reste laissé à l’IA', async () => {
  const { dialecte: d, rappelLangue: r } = await import('../supabase/functions/_shared/persos.ts');
  for (const t of ['Ana Sara, wach rak dayer lyoum ?', 'labas 3lik ? twahachtek bezaf', 'n7ebek ya omri', 'kidayra', 'smiti Karim', 'salam khouya']) assert.equal(d(t), 'darija', t);
  assert.equal(d('واش راكي؟ أنا كريم'), 'arabe');
  for (const t of ['How are you', 'Salam, tu vas bien ce soir ma belle ?', 'Wallah tu me plais trop, envoie une photo', 'Je m’appelle Sam', 'j’ai 30 ans', 'Me llamo Carlos', 'inchallah', 'mp3', 'on se voit à 19h ou 7h', 'Hi, my name is Ana', 'La fin du film', 'ok']) assert.equal(d(t), null, t);
  const t = [{ role: 'user', text: 'kidayra' }]; assert.match(r(t)[0].text, /darija/); assert.equal(t[0].text, 'kidayra'); const f = [{ role: 'user', text: 'Salut' }]; assert.equal(r(f), f);
});

test('séduction : autres langues repérées', async () => {
  const { etrangere: e } = await import('../supabase/functions/_shared/persos.ts');
  for (const [t, l] of [['How are you', 'anglais'], ["How are you tonight? I'm Sam", 'anglais'], ['Me llamo Carlos, mándame una foto', 'espagnol'], ['Ciao bella, come stai?', 'italien'], ['Ich heiße Paul, wie geht es dir?', 'allemand'], ['Send me a photo', 'anglais'], ['Hi', 'anglais']]) assert.equal(e(t), l, t);
  for (const t of ['Salut', 'Je m’appelle Sam, tu me plais', 'T’es trop sexy', 'Tu fais quoi ce soir ?', 'Envoie une photo', 'J’ai envie de toi', 'Non', 'Ok', 'Oui bébé', 'Sam', 'T’es là ?', 'Love you bébé, tu me manques', 'Et toi ?', 'Continue', 'Embrasse-moi partout', 'On se voit où ?', 'Mon cœur', 'Hmm']) assert.equal(e(t), null, t);
});

test('lecture : morceaux, parole et voix', async () => {
  const { morceaux, parole } = await import('../lire.js'), { voixPour: v, VOIX } = await import('../supabase/functions/_shared/persos.ts'), { PROFILS } = await import('../seduction.js');
  const long = 'Une phrase assez longue pour remplir un morceau, avec des mots. '.repeat(40); const m = morceaux(long); assert.ok(m.length > 3 && m.every((x) => x.length <= 400)); assert.equal(m.join(' '), long.trim()); assert.deepEqual(morceaux('Salut.'), ['Salut.']); assert.ok(morceaux('x'.repeat(950)).every((x) => x.length <= 400));
  assert.equal(parole('## Titre\n\n- **Gras** 😏 et [lien](https://x.fr)\nFin.'), 'Titre. Gras et lien. Fin.');
  assert.deepEqual(v('Salut, ça va ?'), { model: 'tts-kokoro', voice: 'ff_siwis' }); assert.equal(v('How are you').model, 'tts-xai-v1'); assert.equal(v('Salut', 'toString').voice, 'ff_siwis');
  assert.equal(new Set(Object.keys(PROFILS).map((k) => v('Salut', k).voice)).size, Object.keys(PROFILS).length); assert.ok(VOIX['tts-kokoro']);
});
test('séduction : photo demandée, photo envoyée', async () => {
  const { demandes, resteDe, trieBalises, persoPrompt, rappelPhoto } = await import('../supabase/functions/_shared/persos.ts');
  const u = (...l) => l.flatMap((text) => [{ role: 'user', text }, { role: 'assistant', text: 'x' }]).slice(0, -1);
  assert.deepEqual(demandes(u('Envoi une ou tes sexy', 'Oui', 'Vazy', 'Vazy')), { chaud: true, n: 4, la: true, insiste: true });
  assert.deepEqual(demandes(u('Salut', 'Aller envoi')), { chaud: false, n: 1, la: true, insiste: false }); assert.equal(demandes(u('Salut', 'Oui')).la, false);
  assert.equal(demandes(u('photo', 'j’ai 16 ans, photo')).insiste, false); assert.equal(demandes(u('photo', 'arrête les photos')).la, false);
  assert.equal(resteDe('ines', [], 2, 2)[0][0], 'cuir'); assert.equal(resteDe('ines', [], 2, 1)[0][0], 'guipure'); assert.equal(resteDe('ines', [], 1)[0][0], 'cafe');
  const a = [{ perso: 'ines', vue: 'xabcdefg', niveau: 3, texte: 'abc' }]; assert.ok(!resteDe('ines', [], 6, 5, a).some(([v]) => v === 'xabcdefg')); assert.ok(resteDe('ines', [], 30, 0, a).some(([v]) => v === 'xabcdefg'));
  const r = resteDe('ines', [], 2, 2), lis = (s, f = false) => { const t = trieBalises('ines', r); return [...s].map(t.pousse).join('') + t.fin(f); };
  assert.equal(lis('La voilà.\n\n[photo:ines-lumiere]'), 'La voilà.\n\n[photo:ines-cuir]'); assert.equal(lis('[photo:ines-valse] [photo:ines-tarte]'), '[photo:ines-valse] ');
  assert.equal(lis('[ok] a', true), '[ok] a\n\n[photo:ines-cuir]'); assert.equal(lis('x [photo:ines-va'), 'x [photo:ines-cuir]'); assert.equal(lis('rien'), 'rien');
  assert.doesNotMatch(persoPrompt('x', 'ines', [], 2, '', '', [], 1), /Tu gardes d'autres/); assert.match(rappelPhoto(u('photo'), 'ines', r)[0].text, /\[photo:ines-cuir\]/);
});
test('séduction : photo créée à la demande', async () => {
  const { trieBalises, resteDe, creees, ordre, SECRETES, persoPrompt, rappelFin, estMineur } = await import('../supabase/functions/_shared/persos.ts');
  const a = [{ perso: 'ines', vue: 'xabcdefg', niveau: 0, texte: 'au ski', demande: true }], r = resteDe('ines', [], 2, 2), lis = (s, f = false) => { const t = trieBalises('ines', r, creees('ines', [], a)); return [[...s].map(t.pousse).join('') + t.fin(f), t.scene()]; };
  assert.deepEqual(ordre('ines', a), SECRETES.ines); assert.deepEqual(creees('ines', ['xabcdefg'], a), []);
  assert.deepEqual(lis('Au ski ?\n\n[creer:au ski, combinaison rouge]', true), ['Au ski ?\n\n', 'au ski, combinaison rouge']); assert.deepEqual(lis('x [creer:sur un cham'), ['x ', 'sur un cham']);
  assert.deepEqual(lis('[photo:ines-xabcdefg]'), ['[photo:ines-xabcdefg]', '']); assert.deepEqual(lis('[photo:ines-valse] [creer:au ski]'), ['[photo:ines-valse] ', '']); assert.deepEqual(lis('[c'), ['', '']);
  assert.match(persoPrompt('x', 'ines', [], 2, '', '', a, 1, true), /xabcdefg\] \(au ski\)/); assert.doesNotMatch(persoPrompt('x', 'ines', [], 2, '', '', a, 1), /xabcdefg/);
  assert.match(rappelFin([{ text: 'ok' }])[0].text, /dernier échange/); assert.ok(estMineur([{ role: 'user', text: 'j’ai 15 ans' }]));
});
test('séduction : jamais deux fois la même photo', async () => {
  const { dejaVues, resteDe, rappelVide, SECRETES } = await import('../supabase/functions/_shared/persos.ts'); const { envoyees } = await import('../seduction.js');
  const c = { turns: [{ role: 'assistant', text: 'a [photo:ines-1]' }, { role: 'assistant', text: '[photo:ines-regard]' }, ...Array(40).fill({ role: 'user', text: 'x' }), { role: 'assistant', text: '[photo:ines-valse]' }] };
  assert.deepEqual(envoyees(c), ['regard', 'valse']); const v = dejaVues(c.turns.slice(-30), envoyees(c)); assert.ok(v.includes('regard') && v.includes('valse'));
  assert.ok(!resteDe('ines', v, 30, 5).some(([x]) => v.includes(x))); assert.deepEqual(dejaVues([], ['<x>', 3, 'cafe']), ['cafe']); assert.deepEqual(dejaVues([], null), []);
  assert.deepEqual(resteDe('ines', [...SECRETES.ines.map(([x]) => x), 'cafe', 'soiree', 'plage'], 30, 5), []); assert.match(rappelVide([{ text: 'photo' }], true)[0].text, /toutes les tiennes/);
});
test('séduction : niveau Glamour', async () => {
  const { resteDe, demandes, SECRETES } = await import('../supabase/functions/_shared/persos.ts'), C = await import('../seduction.js');
  for (const k of Object.keys(C.PROFILS)) assert.deepEqual(C.SECRETES[k], SECRETES[k].map(([v]) => v));
  const c = demandes([{ role: 'user', text: 'Photo coquine de toi' }]); assert.ok(c.chaud && c.la); assert.equal(demandes([{ role: 'user', text: 'photo coquine' }, { role: 'user', text: 'encore' }]).chaud, true); assert.equal(demandes([{ role: 'user', text: 'une photo au ski' }]).chaud, false);
  const l = resteDe('victoria', [], 1, 1, [], true).map(([v]) => v); assert.deepEqual(l.slice(0, 3), ['cuir', 'satin', 'dosnu']); assert.ok(!['pizza', 'pyjama', 'chien', 'casting', 'cafe', 'plage'].some((v) => l.includes(v)));
  assert.equal(C.vuesDe('victoria').at(-1)[1], 4); assert.equal(C.vuesDe('theo').at(-1)[1], 2);
});
