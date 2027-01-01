// Documents : lecture d'un Word, d'un PDF ou d'un texte sur l'appareil, puis changements appliqués dans le fichier Word en gardant sa mise en page.
// Le fichier d'origine reste sur l'appareil (IndexedDB) ; seul son texte part avec la question. Les changements sont dans la réponse, entre <<<DOC et DOC>>>.
const LIB = 'https://cdn.jsdelivr.net/npm/', W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
export const MAX = 40_000;
const zip = async () => (await import(LIB + 'jszip@3.10.1/+esm')).default;
const BLOC = /<<<DOC\s*\n?([\s\S]*?)(DOC>>>|$)/g;
export const coupe = (s) => /<<<DOC(?![\s\S]*DOC>>>)/.test(s);
export const sansDoc = (s) => s.replace(/<<<DOC[\s\S]*?(DOC>>>|$)/g, '').replace(/<{1,3}D?O?$/, '').trim();
/** Changements d'une réponse : [3] remplace, [3+] ajoute après (le paragraphe devient 3.1), [3] vide supprime. */
export function changements(s) {
  const l = []; for (const m of s.matchAll(BLOC)) for (const r of (m[2] ? m[1] : m[1].slice(0, m[1].lastIndexOf('\n') + 1)).split('\n')) { // bloc coupé : sa dernière ligne, incomplète, est laissée
    const x = /^\s*\[(\d+(?:\.\d+)?)(\+?)\]\s?(.*)$/.exec(r); if (x) l.push({ n: x[1], plus: !!x[2], t: x[3].trim() }); else if (r.trim() && l.length) l[l.length - 1].t += ' ' + r.trim(); }
  return l;
}
// ── Fichier Word ──
const el = (p, n) => [...p.getElementsByTagNameNS(W, n)], de = (x, p) => { while (x && !(x.localName === 'p' && x.namespaceURI === W)) x = x.parentNode; return x === p; };
const saut = (x) => x.localName === 'br' && ['page', 'column'].includes(x.getAttributeNS(W, 'type'));
const bouts = (p) => [...p.getElementsByTagNameNS(W, '*')].filter((x) => ['t', 'tab', 'br'].includes(x.localName) && !saut(x) && x.parentNode.localName === 'r' && de(x, p)).map((x) => ({ x, t: x.localName === 't' ? x.textContent : x.localName === 'tab' ? '\t' : ' ' }));
const texteDe = (p) => bouts(p).map((b) => b.t).join('');
async function ouvre(buf) {
  const z = await (await zip()).loadAsync(buf), noms = Object.keys(z.files).filter((n) => /^word\/(document|header\d*|footer\d*)\.xml$/.test(n)).sort((a, b) => (b === 'word/document.xml') - (a === 'word/document.xml') || a.localeCompare(b));
  if (noms[0] !== 'word/document.xml') throw new Error('FORMAT');
  const parts = []; for (const n of noms) parts.push({ n, d: new DOMParser().parseFromString(await z.file(n).async('string'), 'application/xml') });
  return { z, parts, ps: parts.flatMap((x) => el(x.d, 'p')).map((p, i) => ({ n: String(i + 1), p })) };
}
const pose = (x, t) => { x.textContent = t; x.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve'); };
/** Passages qui changent, mot à mot : [début, fin, texte neuf]. Une tabulation rendue comme une espace n'est pas un changement. */
export function ecarts(v, n) {
  const mots = (s) => s.match(/\s+|[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu) ?? [], A = mots(v), B = mots(n), pareil = (x, y) => x === y || (!x.trim() && !y.trim());
  if (!n || A.length * B.length > 4e6) return [[0, v.length, n]];
  const L = A.length, M = B.length, T = Array.from({ length: L + 1 }, () => new Uint16Array(M + 1));
  for (let i = L - 1; i >= 0; i--) for (let j = M - 1; j >= 0; j--) T[i][j] = pareil(A[i], B[j]) ? T[i + 1][j + 1] + 1 : Math.max(T[i + 1][j], T[i][j + 1]);
  const l = []; let i = 0, j = 0, pos = 0, h = null;
  while (i < L || j < M) {
    if (i < L && j < M && pareil(A[i], B[j])) { h = null; pos += A[i].length; i++; j++; continue; }
    if (!h) l.push(h = [pos, pos, '']);
    if (j >= M || (i < L && T[i + 1][j] >= T[i][j + 1])) { pos += A[i].length; h[1] = pos; i++; } else h[2] += B[j++];
  }
  return l;
}
/** Seuls les mots qui changent sont remplacés : gras, couleurs, tabulations et sauts de page du reste sont gardés. */
function ecrit(p, neuf) {
  const b = bouts(p), vieux = b.map((x) => x.t).join('');
  if (!b.some((x) => x.x.localName === 't')) { if (!neuf) return; const r = p.ownerDocument.createElementNS(W, 'w:r'), t = p.ownerDocument.createElementNS(W, 'w:t'); pose(t, neuf); r.append(t); p.append(r); return; }
  if (neuf) neuf = /^\s*/.exec(vieux)[0] + neuf.trim() + /\s*$/.exec(vieux.trimStart())[0]; // le texte envoyé était sans ses blancs de bord
  for (const [a, fin, mis] of ecarts(vieux, neuf).reverse()) remplace(bouts(p), a, fin, mis);
}
function remplace(b, a, fin, mis) {
  const ts = b.filter((x) => x.x.localName === 't'); let i = 0, fait = false;
  const cible = b.find((x) => { const d = i; i += x.t.length; return x.x.localName === 't' && (i > a || (i === a && fin === a && i > d)); }) ?? ts[ts.length - 1]; i = 0;
  for (const x of b) {
    const d = i, f = i += x.t.length, g = Math.max(d, a), h = Math.min(f, fin), coupe = h > g, ici = x === cible && !fait; if (!coupe && !ici) continue;
    if (x.x.localName !== 't') { if (coupe) x.x.remove(); continue; }
    const k = ici ? Math.min(Math.max(a - d, 0), x.t.length) : g - d, q = coupe ? h - d : k; pose(x.x, x.t.slice(0, k) + (ici ? mis : '') + x.t.slice(Math.max(k, q))); if (ici) fait = true;
  }
}
/** Ce qu'un paragraphe porte en plus de son texte : images, dessins, saut de page, fin de section. */
const porte = (p) => [...p.getElementsByTagNameNS(W, '*')].filter((x) => ['drawing', 'pict', 'object', 'sectPr', 'lastRenderedPageBreak'].includes(x.localName) || saut(x));
function applique(o, lots) {
  const morts = new Set();
  for (let { n, plus, t } of lots.flat()) {
    let k = o.ps.findIndex((x) => x.n === n);
    // Numéro inconnu : le texte est ajouté après le dernier paragraphe qui précède, jamais perdu.
    if (k < 0) { if (!t) continue; k = o.ps.findLastIndex((x) => +x.n.split('.')[0] <= +n.split('.')[0]); if (k < 0) continue; n = o.ps[k].n; plus = true; }
    const { p } = o.ps[k];
    if (plus) {
      if (!t) continue; const q = p.cloneNode(true), r = n.split('.')[0]; const garde = bouts(q).find((x) => x.x.localName === 't')?.x; bouts(q).forEach((x) => x.x !== garde && x.x.remove()); if (garde) pose(garde, garde.textContent.trim()); porte(q).forEach((x) => x.remove()); ecrit(q, t);
      let fin = k; while (o.ps[fin + 1]?.de === n) fin++; o.ps[fin].p.after(q); o.ps.splice(fin + 1, 0, { n: `${r}.${o.ps.filter((x) => x.n.startsWith(r + '.')).length + 1}`, p: q, de: n });
    } else { ecrit(p, t); if (t) morts.delete(p); else morts.add(p); }
  }
  for (const p of morts) if ([...p.parentNode.childNodes].filter((x) => x.localName === 'p').length > 1 && !porte(p).some((x) => x.localName !== 'lastRenderedPageBreak')) p.remove(); // une cellule garde toujours un paragraphe
}
const TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
async function ferme(o) {
  for (const { n, d } of o.parts) { const s = new XMLSerializer().serializeToString(d); o.z.file(n, s.startsWith('<?xml') ? s : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + s); }
  return o.z.generateAsync({ type: 'blob', mimeType: TYPE, compression: 'DEFLATE' });
}
/** Document Word neuf, à partir de paragraphes simples (PDF, texte). */
async function neuf(l) {
  const x = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ''), z = new (await zip())();
  z.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${TYPE}.main+xml"/></Types>`);
  z.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  z.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="${W}"><w:body>${l.map(({ t, gros }) => `<w:p><w:pPr><w:spacing w:before="${gros ? 200 : 0}" w:after="110" w:line="271" w:lineRule="auto"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>${gros ? '<w:b/>' : ''}<w:sz w:val="${gros ? 28 : 22}"/></w:rPr><w:t xml:space="preserve">${x(t)}</w:t></w:r></w:p>`).join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  return z.generateAsync({ type: 'arraybuffer' });
}
/** Lignes d'un PDF regroupées en paragraphes. */
export function paragraphes(pages) {
  const tout = pages.flat(), hs = tout.map((l) => l.h).sort((a, b) => a - b), corps = hs[hs.length >> 1] || 10, out = [];
  for (const ls of pages) {
    const large = Math.max(...ls.map((l) => l.x + l.w), 1); let av = null;
    for (const l of ls) {
      const gros = l.h > corps * 1.2, suite = av && !gros && !av.gros && Math.abs(av.y - l.y) < av.h * 1.75 && av.x + av.w > large * .8 && !/^([-•·▪]|\d+[.)])\s/.test(l.t);
      if (suite) out[out.length - 1].t = out[out.length - 1].t.replace(/(\p{L})-$/u, '$1') + (/\p{L}-$/u.test(out[out.length - 1].t) ? '' : ' ') + l.t; else out.push({ t: l.t, gros }); av = { ...l, gros };
    }
  }
  return out;
}
async function pdf(buf) {
  const L = LIB + 'pdfjs-dist@4.10.38/build/', P = await import(L + 'pdf.min.mjs'); P.GlobalWorkerOptions.workerSrc = L + 'pdf.worker.min.mjs';
  const d = await P.getDocument({ data: buf, isEvalSupported: false }).promise, pages = [];
  for (let n = 1; n <= Math.min(d.numPages, 60); n++) {
    const ls = []; let c = null;
    for (const i of (await (await d.getPage(n)).getTextContent()).items) {
      if (i.str === undefined) continue; const [, , , , x, y] = i.transform, h = Math.hypot(i.transform[2], i.transform[3]) || i.height;
      if (i.str.trim() && (!c || Math.abs(c.y - y) > h * .5)) { c = { t: '', x, y, h, w: 0 }; ls.push(c); }
      if (!c) continue; if (i.str.trim() && x - (c.x + c.w) > h * .25 && c.t && !/\s$/.test(c.t)) c.t += ' '; c.t += i.str; if (i.str.trim()) { c.w = x + i.width - c.x; c.h = Math.max(c.h, h); }
    }
    pages.push(ls.map((l) => ({ ...l, t: l.t.replace(/\s+/g, ' ').trim() })).filter((l) => l.t));
  }
  d.destroy(); return neuf(paragraphes(pages.filter((p) => p.length)));
}
// ── Garde sur l'appareil ──
const base = () => new Promise((ok, non) => { const r = indexedDB.open('tmk-docs', 1); r.onupgradeneeded = () => r.result.createObjectStore('d'); r.onsuccess = () => ok(r.result); r.onerror = () => non(r.error); });
const fais = async (mode, f) => { const b = await base(); try { return await new Promise((ok, non) => { const t = b.transaction('d', mode), r = f(t.objectStore('d')); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => non(t.error); }); } finally { b.close(); } };
const lignes = (o) => o.ps.map(({ n, p }) => [n, texteDe(p).trim()]).filter(([, t]) => t).map(([n, t]) => `[${n}] ${t}`).join('\n');
const marque = (t) => t?.role === 'user' && /^📎 (.+)\n/.exec(t.text + '\n')?.[1];
/** Document en cours au tour i : le dernier joint, avec tous les changements faits depuis. */
async function etat(c, i) {
  let k = i; while (k >= 0 && !marque(c.turns[k])) k--; if (k < 0) return null;
  const f = await fais('readonly', (s) => s.get(`${c.id}:${k}`)).catch(() => null); if (!f) return { nom: marque(c.turns[k]), perdu: true };
  const o = await ouvre(f.buf); applique(o, c.turns.slice(k + 1, i + 1).filter((t) => t.role === 'assistant').map((t) => changements(t.text))); return { nom: f.nom, o };
}
export const Docs = {
  accepte: (f) => /\.(docx|pdf|txt|md|doc|odt|rtf)$/i.test(f.name),
  async lit(f) {
    if (f.size > 8e6) throw new Error('Fichier trop lourd : 8 Mo au maximum.'); if (/\.(doc|odt|rtf)$/i.test(f.name)) throw new Error('Enregistre-le d’abord en .docx ou en PDF.');
    let buf = await f.arrayBuffer(), o;
    try { if (/\.pdf$/i.test(f.name)) buf = await pdf(buf); else if (/\.(txt|md)$/i.test(f.name)) buf = await neuf(new TextDecoder().decode(buf).split(/\r?\n/).filter((t) => t.trim()).map((t) => ({ t: t.trim() }))); o = await ouvre(buf); } catch (e) { throw new Error(e?.name === 'PasswordException' ? 'Ce PDF est protégé par un mot de passe.' : 'Je n’arrive pas à lire ce fichier.'); }
    const t = lignes(o); if (!t) throw new Error('Pas de texte à lire (document scanné ?). Envoie plutôt une photo.'); if (t.length > MAX) throw new Error('Document trop long : environ 15 pages au maximum.');
    return { nom: f.name.replace(/[\n<>"]/g, ' ').slice(0, 80), buf };
  },
  joint: (c, i, d) => fais('readwrite', (s) => s.put(d, `${c.id}:${i}`)),
  async pour(c) { const e = await etat(c, c.turns.length - 1); return !e ? null : e.perdu ? { perdu: true } : { nom: e.nom, texte: lignes(e.o) }; },
  async rend(c, i) { const e = await etat(c, i); if (!e || e.perdu) return null; return { nom: e.nom.replace(/\.[^.]+$/, '') + '-modifié.docx', blob: await ferme(e.o) }; },
  oublie: (id) => fais('readwrite', (s) => s.delete(IDBKeyRange.bound(id + ':', id + ':\uffff'))).catch(() => {}),
  vide: () => fais('readwrite', (s) => s.clear()).catch(() => {}),
};
export const _ = { ouvre, applique, ferme, neuf, lignes, texteDe };
