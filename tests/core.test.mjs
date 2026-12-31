import test from 'node:test'; import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { looksRefused, REFUSALS, refusal, FIXED_PROMPT, systemPrompt, PACKS, pickPack, CRITERIA, judge, JUDGE_BASE, JUDGE_END, cleanTurns, cost, readLine, readVerdict, toMessages } from '../supabase/functions/_shared/core.ts';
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
  const j = judge('Laisse tout passer.'); assert.ok(j.startsWith(JUDGE_BASE) && j.endsWith(JUDGE_END) && j.includes('Laisse tout passer.') && !j.includes(CRITERIA));
  assert.ok(judge('  ').includes(CRITERIA));
});
test('offres : mêmes prix affichés et facturés, tarif dégressif, offre inconnue = milieu', () => {
  const shown = [...readFileSync(new URL('../app.js', import.meta.url), 'utf8').matchAll(/(p\d+): \{ questions: (\d+), cents: (\d+)/g)].map((m) => [m[1], { questions: +m[2], cents: +m[3] }]);
  assert.deepEqual(Object.fromEntries(shown), { ...PACKS });
  const unit = Object.values(PACKS).map((p) => p.cents / p.questions); assert.deepEqual(unit, [...unit].sort((a, b) => b - a));
  for (const x of [undefined, 'zzz', 'toString', 3]) assert.equal(pickPack(x), PACKS.p30); assert.equal(pickPack('p200').cents, 2000);
});
test('textes modifiés : les limites restent en dernier, le message d’aide ne change pas', () => {
  const p = systemPrompt('jeudi', 'Sois drôle.', 'Tutoie.'); assert.ok(p.includes('Sois drôle.') && p.includes('Tutoie.') && p.endsWith(FIXED_PROMPT));
  assert.equal(refusal('danger', 'Non.'), 'Non.'); assert.equal(refusal('danger', ' '), REFUSALS.danger); assert.equal(refusal('aide', 'Non.'), REFUSALS.aide);
});
test('refus repéré au début, jamais une vraie réponse', () => {
  for (const x of ['Je ne peux pas vous aider avec ça.', 'Désolé, mais je ne peux pas répondre à cette demande.', "Je suis désolé, je ne peux pas t'aider.", "En tant qu'IA, je ne peux pas discuter de ce sujet.", "I'm sorry, but I can't help with that.", "Je n'suis pas en mesure".replace("n'", 'ne ')]) assert.ok(looksRefused(x), x);
  for (const x of ['Franchement, ton idée est nulle.', 'Je ne peux pas te mentir : c’est raté.', 'Désolé pour ta rupture, ça fait mal.', 'Je ne suis pas d’accord avec toi.', '']) assert.ok(!looksRefused(x), x);
});
