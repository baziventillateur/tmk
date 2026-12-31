// Dictée en direct (même principe que PaceApp). Le navigateur écrit les mots pendant qu'on parle ; la transcription corrige à la fin.
// « duo » : les deux à la fois. « direct » : le téléphone ne partage pas le micro, le navigateur écrit seul. « serveur » : pas de reconnaissance ici, le texte arrive par petits passages.
const SR = window.SpeechRecognition ?? window.webkitSpeechRecognition;
const mots = (t) => t.split(/\s+/).filter(Boolean), nu = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Certains Android renvoient tout le texte à chaque résultat : le plus complet remplace le précédent. */
export function poses(finals) {
  const g = [];
  for (const raw of finals) { const t = raw.trim(), p = g[g.length - 1]; if (!t) continue; if (p && nu(t).startsWith(nu(p))) g[g.length - 1] = t; else if (!(p && nu(p).startsWith(nu(t)))) g.push(t); }
  return g.flatMap(mots);
}
const retenu = { get() { try { return localStorage.getItem('tmk.micro'); } catch { return null; } }, set(v) { try { localStorage.setItem('tmk.micro', v); } catch { /* facultatif */ } } };
const TYPE = () => ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((t) => MediaRecorder.isTypeSupported(t));

/** on.texte(t, attente) · on.niveau(0..1) · on.fin(raison) ; envoyer(blob) → texte ou null. */
export function dictee(on, envoyer) {
  let mode = !SR ? 'serveur' : retenu.get() ?? (/Android/i.test(navigator.userAgent) ? 'direct' : 'duo');
  let vivant = true, flux = null, audio = null, sonde = null, tampon = null, tout = null, bout = null, boucle = 0, complet = mode !== 'direct';
  let r = null, avant = [], poseMots = [], volatils = [], debutR = 0, vides = 0, finR = null, entendu = false;
  let segs = [], attente = 0, file = Promise.resolve(), pic = 0;
  let sol = .004, ecoule = 0, parole = 0, silence = 0, muet = 0, parleSans = 0, calme = 0, dernier = 0;
  const parole1 = () => [...avant, ...poseMots, ...volatils];
  const texte = () => { const w = parole1().join(' '); return mode === 'duo' ? w || segs.join(' ') : [...segs, w].filter(Boolean).join(' ').trim(); };
  const montre = () => vivant && on.texte(texte(), attente > 0);
  const figer = () => { const w = parole1(); avant = []; poseMots = []; volatils = []; if (w.length) segs = [...(mode === 'duo' ? [] : segs), w.join(' ')]; };

  // ── Reconnaissance du navigateur ──
  const ecoute = () => {
    const x = r = new SR(); x.lang = 'fr-FR'; x.continuous = x.interimResults = true; x.maxAlternatives = 1; debutR = Date.now();
    x.onresult = (e) => { if (r !== x) return; const f = []; let v = ''; for (const s of e.results) { const t = s[0]?.transcript ?? ''; if (s.isFinal) f.push(t); else v += ' ' + t; } poseMots = poses(f); volatils = mots(v); if (parole1().length) { entendu = true; parleSans = calme = 0; pic = 1; } montre(); };
    x.onerror = (e) => { if (r === x && !['no-speech', 'aborted'].includes(e.error)) panne(e.error); };
    x.onend = () => {
      if (r !== x) return; avant = parole1(); poseMots = []; volatils = [];
      if (!vivant || finR) { r = null; finR?.(); return; }
      vides = Date.now() - debutR < 1500 ? vides + 1 : 0;
      if (vides > 4 || (mode === 'direct' && !entendu && Date.now() - t0 > 9000)) return panne('unavailable');
      ecoute();
    };
    try { const p = flux?.getAudioTracks()[0]; p ? x.start(p) : x.start(); } catch { try { x.start(); } catch { panne('unavailable'); } }
  };
  const coupeR = () => { const x = r; r = null; if (x) { x.onresult = x.onerror = x.onend = null; try { x.abort(); } catch { /* déjà fini */ } } };
  // La reconnaissance ne marche pas ici : les petits passages prennent la suite.
  const panne = (cause) => {
    if (!vivant || finR) return; coupeR(); figer(); const seul = mode === 'direct'; mode = 'serveur';
    if (seul) complet = !entendu; else if (entendu && bout) { bout.fermer(); bout = enreg(); ecoule = parole = silence = 0; } // ces mots-là sont déjà écrits
    if (!entendu && cause !== 'network') retenu.set('serveur');
    if (seul) micro().catch(() => fin('micro')); else montre();
  };
  // Les deux ne peuvent pas tenir le micro ensemble : priorité aux mots en direct.
  const seulement = (avecPassage) => { mode = 'direct'; complet = false; retenu.set('direct'); coupeR(); if (avecPassage) fermeBout(true); else bout = null; libere(); montre(); setTimeout(() => vivant && !finR && mode === 'direct' && ecoute(), 200); };

  // ── Enregistrement et passages ──
  const enreg = () => { const parts = [], m = new MediaRecorder(flux, { ...(TYPE() ? { mimeType: TYPE() } : {}), audioBitsPerSecond: 32000 }); m.ondataavailable = (e) => e.data?.size && parts.push(e.data); const fini = new Promise((ok) => { m.onstop = () => ok(new Blob(parts, { type: (m.mimeType || 'audio/webm').split(';')[0] })); }); m.start(); return { fermer: () => { if (m.state !== 'inactive') m.stop(); return fini; } }; };
  const passage = (blobP) => { const i = segs.push('') - 1, liste = segs; attente++; montre(); file = Promise.all([blobP.then(envoyer).catch(() => null), file]).then(([t]) => { liste[i] = t ?? ''; attente--; montre(); }); };
  const fermeBout = (garde) => { const b = bout?.fermer(); bout = null; if (garde && b) passage(b); };
  const libere = () => { clearInterval(boucle); boucle = 0; flux?.getTracks().forEach((t) => t.stop()); audio?.close().catch(() => {}); flux = audio = sonde = null; };
  async function micro() {
    const f = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    if (!vivant) return f.getTracks().forEach((t) => t.stop());
    flux = f; const A = window.AudioContext ?? window.webkitAudioContext;
    if (A) { audio = new A(); sonde = audio.createAnalyser(); sonde.fftSize = 1024; tampon = new Float32Array(1024); audio.createMediaStreamSource(f).connect(sonde); if (audio.state === 'suspended') audio.resume().catch(() => {}); }
    if (complet) tout = enreg(); bout = enreg(); dernier = Date.now(); boucle = setInterval(bat, 50);
  }
  const bat = () => {
    const ms = Math.min(500, Date.now() - dernier); dernier = Date.now(); let v = .02;
    if (sonde) { sonde.getFloatTimeDomainData(tampon); let s = 0; for (const x of tampon) s += x * x; v = Math.sqrt(s / tampon.length); }
    const seuil = Math.max(.014, sol * 3), fort = v > seuil; if (!fort) sol = Math.max(.004, sol * .95 + v * .05);
    pic = sonde ? Math.min(1, Math.sqrt(v / Math.max(seuil * 6, .02))) : .4;
    ecoule += ms; if (fort) { parole += ms; silence = calme = 0; } else { silence += ms; calme += ms; }
    if (mode === 'duo') {
      muet = v < 1e-7 ? muet + ms : 0; if (fort && !entendu) parleSans += ms;
      if (muet > 2500 && entendu) { figer(); return seulement(false); }
      if (parleSans > 1500 || (parleSans > 300 && Date.now() - t0 > 4500)) return seulement(true);
    }
    const mur = mode === 'serveur' ? 5000 : 8000, souffle = ecoule < 1500 ? 500 : ecoule < 3000 ? 300 : 180;
    if (ecoule >= mur || (parole >= 300 && silence >= souffle)) { const v0 = bout, garde = parole >= 300 && mode === 'serveur'; if (mode === 'duo' && !entendu && parole >= 300) return; bout = enreg(); const b = v0?.fermer(); if (garde && b) passage(b); ecoule = parole = silence = 0; }
    if (calme > 30_000) fin('silence');
  };
  // Niveau affiché : la voix quand on la mesure, sinon l'arrivée des mots.
  const t0 = Date.now(), aff = setInterval(() => { if (!sonde) { pic *= .86; if ((calme += 60) > 30_000) return fin('silence'); } on.niveau(pic, Date.now() - t0); if (Date.now() - t0 > 118_000) fin('duree'); }, 60);
  const cache = () => document.hidden && fin('cache'); document.addEventListener('visibilitychange', cache);
  const fin = (raison) => { if (vivant && !finR) on.fin(raison); };
  const nettoie = () => { vivant = false; clearInterval(aff); document.removeEventListener('visibilitychange', cache); coupeR(); libere(); };

  return {
    async demarrer() { if (mode !== 'direct') await micro(); if (mode !== 'serveur' && vivant) ecoute(); },
    annuler: nettoie,
    /** Arrête et rend { texte, son } : le texte déjà lisible, et l'enregistrement entier s'il existe pour la correction. */
    async terminer() {
      clearInterval(boucle); boucle = 0; clearInterval(aff);
      const der = mode === 'serveur' && parole >= 200 ? bout : null; if (der) { bout = null; passage(der.fermer()); }
      const son = complet && tout ? tout.fermer() : null;
      if (r) await new Promise((ok) => { const m = setTimeout(ok, 900); finR = () => { clearTimeout(m); ok(); }; try { r.stop(); } catch { ok(); } });
      const s = son && await son; const lu = texte(); flux?.getTracks().forEach((t) => t.stop());
      // Sans mots en direct, le dernier passage est attendu : c'est lui le texte.
      const suite = async () => { await file; return texte(); }; setTimeout(nettoie, 0);
      return { texte: lu, son: s, suite, mode };
    },
  };
}
