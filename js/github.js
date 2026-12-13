/* github.js - Lettura/scrittura file dati via API GitHub (contents API)
   Token e parametri salvati solo in localStorage.
   Rev. 13: i campi di collegamento linked_id / source viaggiano nel JSON come gli altri (nessuna modifica al meccanismo).
   Rev. 16: solo versione.
   Ideata e sviluppata dall'Ing. Patrizio Franzoi - Rev. 16 */
(function () {
  'use strict';
  window.App = window.App || {};

  var LS_GH = 'orgapp_gh_v1';

  function b64enc(str) { return btoa(unescape(encodeURIComponent(str))); }
  function b64dec(b64) { return decodeURIComponent(escape(atob(b64.replace(/\s/g, '')))); }

  var G = App.GH = {
    cfg: { owner: '', repo: '', branch: 'main', path: 'data/db.json', token: '', autoSync: true, scaricaAvvio: true },
    sha: null,
    stato: 'off',          /* off | dirty | busy | ok | err */
    messaggio: 'GitHub non configurato',
    ultimoSync: null,      /* ISO string */
    onStato: null,         /* callback UI */
    _t: null, _busy: false, _again: false,

    carica: function () {
      try {
        var raw = JSON.parse(localStorage.getItem(LS_GH) || '{}');
        Object.assign(G.cfg, raw.cfg || {});
        G.ultimoSync = raw.ultimoSync || null;
      } catch (e) { /* noop */ }
      G._stato(G.configurato() ? (App.State.isDirty() ? 'dirty' : 'ok') : 'off',
        G.configurato() ? (G.ultimoSync ? 'Ultimo sync: ' + G._fmt(G.ultimoSync) : 'Configurato, mai sincronizzato') : 'GitHub non configurato');
    },
    _persisti: function () {
      try { localStorage.setItem(LS_GH, JSON.stringify({ cfg: G.cfg, ultimoSync: G.ultimoSync })); } catch (e) { /* noop */ }
    },
    salvaCfg: function (c) {
      Object.assign(G.cfg, c);
      G.cfg.owner = (G.cfg.owner || '').trim();
      G.cfg.repo = (G.cfg.repo || '').trim();
      G.cfg.branch = (G.cfg.branch || 'main').trim() || 'main';
      G.cfg.path = (G.cfg.path || 'data/db.json').trim().replace(/^\/+/, '') || 'data/db.json';
      G.cfg.token = (G.cfg.token || '').trim();
      G.sha = null;
      G._persisti();
      G._stato(G.configurato() ? (App.State.isDirty() ? 'dirty' : 'ok') : 'off',
        G.configurato() ? 'Configurazione salvata' : 'GitHub non configurato');
    },
    configurato: function () {
      var c = G.cfg;
      return !!(c.owner && c.repo && c.token && c.path);
    },
    _fmt: function (iso) {
      var d = new Date(iso);
      return d.toLocaleDateString('it-IT') + ' ' + d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
    },
    _stato: function (s, msg) {
      G.stato = s; G.messaggio = msg || '';
      if (G.onStato) G.onStato();
    },
    _url: function () {
      var c = G.cfg;
      return 'https://api.github.com/repos/' + encodeURIComponent(c.owner) + '/' + encodeURIComponent(c.repo) +
        '/contents/' + c.path.split('/').map(encodeURIComponent).join('/');
    },
    _headers: function () {
      return {
        'Accept': 'application/vnd.github+json',
        'Authorization': 'Bearer ' + G.cfg.token,
        'X-GitHub-Api-Version': '2022-11-28'
      };
    },
    _errHttp: function (r, json) {
      if (r.status === 401) return 'Token non valido o scaduto (401)';
      if (r.status === 403) return 'Accesso negato o limite API raggiunto (403)';
      if (r.status === 404) return 'Repository o branch non trovato (404) - controlla Owner/Repo/Branch e permessi del token';
      return 'Errore GitHub ' + r.status + (json && json.message ? ': ' + json.message : '');
    },

    /* Legge il file remoto. Ritorna {trovato:bool, db?:obj} oppure lancia Error */
    scarica: async function () {
      if (!G.configurato()) throw new Error('Configura prima GitHub nelle impostazioni');
      G._stato('busy', 'Scarico da GitHub...');
      try {
        var r = await fetch(G._url() + '?ref=' + encodeURIComponent(G.cfg.branch) + '&_=' + Date.now(),
          { headers: G._headers(), cache: 'no-store' });
        if (r.status === 404) {
          /* distingue file mancante da repo mancante */
          var rr = await fetch('https://api.github.com/repos/' + encodeURIComponent(G.cfg.owner) + '/' + encodeURIComponent(G.cfg.repo),
            { headers: G._headers(), cache: 'no-store' });
          if (!rr.ok) throw new Error(G._errHttp(rr));
          G.sha = null;
          G._stato('ok', 'File non ancora presente su GitHub: verrà creato al primo salvataggio');
          return { trovato: false };
        }
        var j = await r.json();
        if (!r.ok) throw new Error(G._errHttp(r, j));
        if (!j.content) throw new Error('File troppo grande per la API contents (max 1 MB)');
        G.sha = j.sha;
        var db = JSON.parse(b64dec(j.content));
        G.ultimoSync = new Date().toISOString();
        G._persisti();
        G._stato('ok', 'Scaricato. Ultimo sync: ' + G._fmt(G.ultimoSync));
        return { trovato: true, db: db };
      } catch (e) {
        G._stato('err', e.message || 'Errore di rete');
        throw e;
      }
    },

    /* Scrive il db su GitHub. opzioni.forza = ignora conflitto.
       Ritorna 'ok' | 'conflitto' ; lancia Error su altri errori */
    salva: async function (opzioni) {
      opzioni = opzioni || {};
      if (!G.configurato()) throw new Error('Configura prima GitHub nelle impostazioni');
      if (G._busy) { G._again = true; return 'ok'; }
      G._busy = true;
      G._stato('busy', 'Salvataggio su GitHub...');
      try {
        /* se non conosco lo sha, lo recupero dal remoto */
        if (!G.sha) {
          var r0 = await fetch(G._url() + '?ref=' + encodeURIComponent(G.cfg.branch) + '&_=' + Date.now(),
            { headers: G._headers(), cache: 'no-store' });
          if (r0.ok) {
            var j0 = await r0.json();
            if (!G.ultimoSync && !opzioni.forza) {
              G._stato('err', 'Su GitHub esiste già un file: scaricalo o conferma la sovrascrittura');
              return 'conflitto';
            }
            G.sha = j0.sha;
          } else if (r0.status !== 404) {
            throw new Error(G._errHttp(r0));
          }
        }
        var body = {
          message: 'Aggiornamento dati app - ' + new Date().toISOString(),
          content: b64enc(App.State.esportaJSON()),
          branch: G.cfg.branch
        };
        if (G.sha) body.sha = G.sha;
        var r = await fetch(G._url(), {
          method: 'PUT',
          headers: Object.assign({ 'Content-Type': 'application/json' }, G._headers()),
          body: JSON.stringify(body)
        });
        var j = await r.json();
        if (r.status === 409 || r.status === 422) {
          G.sha = null;
          G._stato('err', 'Conflitto: il file su GitHub è cambiato. Scarica oppure sovrascrivi.');
          return 'conflitto';
        }
        if (!r.ok) throw new Error(G._errHttp(r, j));
        G.sha = j.content && j.content.sha;
        G.ultimoSync = new Date().toISOString();
        G._persisti();
        App.State.setDirty(false);
        G._stato('ok', 'Salvato. Ultimo sync: ' + G._fmt(G.ultimoSync));
        return 'ok';
      } catch (e) {
        G._stato('err', e.message || 'Errore di rete');
        throw e;
      } finally {
        G._busy = false;
        if (G._again) { G._again = false; G.programma(); }
      }
    },

    /* Salvataggio automatico ritardato dopo ogni modifica */
    programma: function () {
      if (!G.configurato()) { G._stato('off', 'GitHub non configurato'); return; }
      G._stato('dirty', 'Modifiche da salvare');
      if (!G.cfg.autoSync) return;
      clearTimeout(G._t);
      G._t = setTimeout(function () {
        G.salva().catch(function () { /* stato già impostato */ });
      }, 2000);
    }
  };
})();
