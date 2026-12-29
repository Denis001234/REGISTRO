'use strict';
/* Blocco dell'app: codice di 4 cifre obbligatorio e Face ID facoltativo, come nell'app Ricevute.
   Il codice resta solo su questo dispositivo, salvato come impronta. Dopo 5 errori si rientra con l'email. */
(function () {
  var K = 'cl-blocco', KF = 'cl-errori', KT = 'cl-sessione', VIA = 60000, MAX = 5, GIRI = 210000, html = document.documentElement;
  function leggi(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function scrivi(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function togli(k) { try { localStorage.removeItem(k); } catch (e) {} }
  function conf() { try { return JSON.parse(leggi(K) || 'null'); } catch (e) { return null; } }
  function b64(u) { return btoa(String.fromCharCode.apply(null, new Uint8Array(u))); }
  function da64(s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); }
  var viso = !!(window.PublicKeyCredential && navigator.credentials);
  async function impronta(pin, sale) {
    var k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
    return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sale, iterations: GIRI }, k, 256));
  }
  var S = { modo: null, pin: '', primo: '', occupato: false, via: 0, chiuso: false }, attese = [];
  var box = document.createElement('div'); box.id = 'blocco'; box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
  var TITOLI = { nuovo: ['Scegli un codice di 4 cifre', "Serve per aprire l'app su questo dispositivo. Lo conosci solo tu."], ripeti: ['Ripeti il codice', 'Inseriscilo di nuovo per conferma.'],
    apri: ['App bloccata', 'Inserisci il codice'], viso: ['Attivare Face ID?', "Così apri l'app con il viso o l'impronta. Il codice resta come riserva."] };
  function nodo(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; if (t === 'button') e.type = 'button'; return e; }
  function tasto(c, x, k, v) { var b = nodo('button', c, x); b.dataset[k] = v; return b; }
  function disegna(msg) {
    var c = conf(), t = TITOLI[S.modo], F = [nodo('h1', '', t[0]), nodo('p', '', t[1])], e = nodo('div', 'er', msg || ''); e.setAttribute('aria-live', 'polite');
    if (S.modo === 'viso') F.push(tasto('si', 'Attiva Face ID', 'a', 'attiva'), tasto('no', 'Solo codice', 'a', 'solo'), e);
    else {
      var d = nodo('div', 'punti'), p = nodo('div', 'tasti'), i;
      for (i = 0; i < 4; i++) d.appendChild(nodo('i', i < S.pin.length ? 'pieno' : ''));
      for (i = 1; i < 10; i++) p.appendChild(tasto('', String(i), 'k', i));
      p.appendChild(S.modo === 'apri' && c && c.c && viso ? tasto('pi', 'Face ID', 'a', 'viso') : nodo('span')); p.appendChild(tasto('', '0', 'k', '0'));
      var x = tasto('pi', 'Cancella', 'a', 'indietro'); p.appendChild(x); F.push(d, e, p);
      if (S.modo === 'apri') F.push(tasto('no', "Codice dimenticato? Rientra con l'email", 'a', 'dimenticato'));
    }
    box.replaceChildren.apply(box, F);
  }
  function mostra(m, msg) { S.modo = m; S.pin = ''; S.occupato = false; S.chiuso = true; html.classList.add('chiusa'); if (!box.isConnected) document.body.appendChild(box); box.hidden = false; disegna(msg); }
  function sblocca() { S.chiuso = false; S.modo = null; S.pin = ''; S.occupato = false; box.hidden = true; html.classList.remove('chiusa', 'coperta'); attese.splice(0).forEach(function (f) { f(); }); }
  function punti() { box.querySelectorAll('.punti i').forEach(function (d, i) { d.classList.toggle('pieno', i < S.pin.length); }); }
  function errore(m) { var e = box.querySelector('.er'); if (e) e.textContent = m; }
  function azzera() { togli(K); togli(KF); togli(KT); location.reload(); }
  async function pieno() {
    if (S.occupato) return; S.occupato = true; var pin = S.pin;
    try {
      if (S.modo === 'nuovo') { S.primo = pin; return mostra('ripeti'); }
      if (S.modo === 'ripeti') {
        if (pin !== S.primo) { S.primo = ''; return mostra('nuovo', 'I due codici non coincidono, riprova.'); }
        var sale = crypto.getRandomValues(new Uint8Array(16));
        scrivi(K, JSON.stringify({ s: b64(sale), h: await impronta(pin, sale), c: null })); togli(KF); S.primo = '';
        return viso ? mostra('viso') : sblocca();
      }
      var c = conf(); if (!c) return azzera();
      if (await impronta(pin, da64(c.s)) === c.h) { togli(KF); return sblocca(); }
      var f = (parseInt(leggi(KF) || '0', 10) || 0) + 1; scrivi(KF, String(f)); S.pin = ''; S.occupato = false; punti();
      if (f >= MAX) return azzera();
      errore('Codice sbagliato. Tentativi rimasti: ' + (MAX - f));
    } catch (e) { S.pin = ''; S.occupato = false; punti(); errore('Errore, riprova.'); }
  }
  async function attiva() {
    try {
      var c = conf(), k = await navigator.credentials.create({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), rp: { name: 'Clienti Waiblingen Ink' },
        user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'Clienti Waiblingen Ink', displayName: 'Clienti Waiblingen Ink' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000, attestation: 'none' } });
      c.c = b64(k.rawId); scrivi(K, JSON.stringify(c)); sblocca();
    } catch (e) { errore('Face ID non attivato, puoi usare il codice.'); }
  }
  async function guarda(zitto) {
    var c = conf(); if (!c || !c.c || !viso || S.occupato) return; S.occupato = true;
    try {
      var a = await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), allowCredentials: [{ type: 'public-key', id: da64(c.c) }], userVerification: 'required', timeout: 60000 } });
      S.occupato = false; if (new Uint8Array(a.response.authenticatorData)[32] & 4) { togli(KF); return sblocca(); }
      throw new Error('viso');
    } catch (e) { S.occupato = false; if (!zitto) errore('Face ID non riuscito, usa il codice.'); }
  }
  function cifra(n) { if (S.occupato || S.pin.length >= 4) return; S.pin += n; punti(); errore(''); if (S.pin.length === 4) setTimeout(pieno, 120); }
  function indietro() { if (!S.occupato) { S.pin = S.pin.slice(0, -1); punti(); } }
  box.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return; if (b.dataset.k !== undefined) return cifra(b.dataset.k);
    var a = b.dataset.a;
    if (a === 'indietro') indietro(); else if (a === 'viso') guarda(false); else if (a === 'attiva') attiva(); else if (a === 'solo') sblocca(); else if (a === 'dimenticato') azzera();
  });
  document.addEventListener('keydown', function (e) {
    if (!S.chiuso) return; e.stopImmediatePropagation();
    if (S.modo === 'viso') return;
    if (/^[0-9]$/.test(e.key)) { cifra(e.key); e.preventDefault(); } else if (e.key === 'Backspace') { indietro(); e.preventDefault(); }
  }, true);
  function chiudi() { if (!conf()) return mostra('nuovo'); mostra('apri'); setTimeout(function () { guarda(true); }, 300); }
  if (leggi(KT)) html.classList.add('chiusa');
  /* chi è collegato deve sbloccare prima che l'app chieda qualsiasi dato */
  window.BLOCCO = { apri: function () { return new Promise(function (ok) { attese.push(ok); chiudi(); }); } };
  document.addEventListener('visibilitychange', function () {
    if (!leggi(KT)) return;
    if (document.visibilityState === 'hidden') { S.via = Date.now(); if (!S.chiuso) html.classList.add('coperta'); }
    else { if (!S.chiuso && S.via && Date.now() - S.via >= VIA) chiudi(); else if (!S.chiuso) html.classList.remove('coperta'); S.via = 0; }
  });
})();
