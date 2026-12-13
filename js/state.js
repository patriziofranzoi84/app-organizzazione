/* state.js - Modello dati, utilità, CRUD, backup locale
   Rev. 13: collegamento Agenda <-> Da fare (campi linked_id / source), S.transazione, riparazione dei collegamenti in normalizza().
   Rev. 14: 9ª sottocategoria di Lavoro "Scadenze" (lime) e Verbale in rosa luminoso.
   Rev. 15: campo todo.ora_scadenza (orario di scadenza facoltativo, sincronizzato con agenda.oraInizio).
   Rev. 16: solo versione (scorrimento a rimbalzo in js/scorri.js).
   Ideata e sviluppata dall'Ing. Patrizio Franzoi - Rev. 16 */
(function () {
  'use strict';
  window.App = window.App || {};

  /* ---------- Costanti ---------- */
  App.Cfg = {
    VERSIONE: 'Rev. 16',
    CREDITI: "Ideata e sviluppata dall'Ing. Patrizio Franzoi - Rev. 16",
    LS_DB: 'orgapp_db_v1',
    LS_DIRTY: 'orgapp_dirty_v1'
  };

  /* Rev. 03: 8 categorie, in quest'ordine (menu, filtri, pallini calendario, badge)
     Rev. 07: palette rivista, nessun colore doppio. Unica fonte dei colori: ogni vista legge da qui.
     chiaro:true = colore chiaro -> testo SCURO su badge / chip attivi (contrasto); i colori scuri hanno testo bianco. */
  /* Rev. 11: categorie principali (unica fonte per filtri, badge, bordi, menu, calendari).
     Sopralluoghi / Multites / Massignan NON sono piu' categorie: sono sottocategorie di "Lavoro" (App.SOTTOCAT_LAVORO).
     "Lavori" -> "Lavoro" (id 'lavoro'). Nuova categoria ADS. "Mediche" (aggiunta in Rev. 09) e' stata mantenuta.
     chiaro:true = colore chiaro -> testo SCURO su badge / chip attivi (contrasto); i colori scuri hanno testo bianco. */
  App.CATEGORIE = [
    { id: 'personali',    nome: 'Personali',    colore: '#059669', icona: '👤' }, /* verde smeraldo */
    { id: 'lavoro',       nome: 'Lavoro',       colore: '#2563eb', icona: '💼' }, /* blu reale */
    { id: 'famiglia',     nome: 'Famiglia',     colore: '#ec4899', icona: '👪' }, /* rosa vivo */
    { id: 'mediche',      nome: 'Mediche',      colore: '#dc2626', icona: '🩺' }, /* rosso */
    { id: 'ripetizioni',  nome: 'Ripetizioni',  colore: '#64748b', icona: '📚' }, /* grigio ardesia */
    { id: 'svago',        nome: 'Svago/media',  colore: '#9333ea', icona: '🎬' }, /* viola */
    { id: 'ads',          nome: 'ADS',          colore: '#0f766e', icona: '📣' }  /* petrolio (Rev. 12: l'arancione e' ora di Multites) */
  ];
  /* Rev. 11: sottocategorie di "Lavoro", in quest'ordine (campo "sottocategoria" nei record)
     Rev. 12: ogni sottocategoria ha il suo colore (chiaro:true = testo SCURO sopra). Un elemento Lavoro con sottocategoria usa QUESTO colore
     (badge, bordo card, campiture calendario); senza sottocategoria usa il blu di "Lavoro". */
  App.SOTTOCAT_LAVORO = [
    { id: 'preventivo',  nome: 'Preventivo',  colore: '#eab308', chiaro: true }, /* giallo */
    { id: 'contabilita', nome: 'Contabilità', colore: '#0284c7' },               /* azzurro */
    { id: 'fattura',     nome: 'Fattura',     colore: '#16a34a' },               /* verde */
    { id: 'massignan',   nome: 'Massignan',   colore: '#06b6d4', chiaro: true }, /* ciano */
    { id: 'sopralluogo', nome: 'Sopralluogo', colore: '#dc2626' },               /* rosso */
    { id: 'riunione',    nome: 'Riunione',    colore: '#9333ea' },               /* viola */
    { id: 'verbale',     nome: 'Verbale',     colore: '#f472b6', chiaro: true },              /* rosa netto e luminoso (Rev. 14: era #db2777), distinto dal viola di Riunione */
    { id: 'multites',    nome: 'Multites',    colore: '#ea580c' },               /* arancione */
    { id: 'scadenze',    nome: 'Scadenze',    colore: '#65a30d' }                /* Rev. 14: verde lime, distinto da Fattura #16a34a, Contabilità #0284c7 e dal blu di Lavoro #2563eb */
  ];
  /* colore delle ORE (scheda Ore Massignan): era il colore della ex categoria Massignan */
  App.COLORE_ORE = '#854d0e';
  /* Filtri rapidi della scheda "Da fare": Tutti + le categorie principali */
  App.FILTRI_TODO = ['tutti'].concat(App.CATEGORIE.map(function (c) { return c.id; }));
  /* Vecchi id categoria (Rev. 01-02) -> nuovi id (migrazione dati una tantum) */
  App.CAT_MIGRAZIONE = { miei: 'lavori', sicurezza: 'lavori', famiglia: 'personali' };
  /* Rev. 11: id categoria precedenti -> categoria attuale + eventuale sottocategoria (retrocompatibilita') */
  App.CAT_LEGACY = {
    lavori:       { cat: 'lavoro' },
    miei:         { cat: 'lavoro' },
    sicurezza:    { cat: 'lavoro' },
    multites:     { cat: 'lavoro', sub: 'multites' },
    massignan:    { cat: 'lavoro', sub: 'massignan' },
    sopralluoghi: { cat: 'lavoro', sub: 'sopralluogo' }
  };

  App.TODO_TIPI = [
    { id: 'generico',  nome: 'Lavoro generico',              icona: '🛠️' },
    { id: 'excel',     nome: 'Fogli Excel da aggiornare',    icona: '📊' },
    { id: 'mail',      nome: 'Mail da inviare',              icona: '✉️' },
    { id: 'foto',      nome: 'Foto da caricare/archiviare',  icona: '📷' },
    { id: 'backup',    nome: 'Backup da fare',               icona: '💾' },
    { id: 'corso',     nome: 'Corso/Video da guardare',      icona: '🎓' },
    { id: 'film',      nome: 'Film da guardare',             icona: '🎞️' },
    { id: 'musica',    nome: 'Musica da ascoltare/scaricare', icona: '🎵' }
  ];

  App.URGENZE = [
    { id: 'alta',  nome: 'Alta',  colore: '#dc2626', peso: 0 },
    { id: 'media', nome: 'Media', colore: '#eab308', peso: 1 },
    { id: 'bassa', nome: 'Bassa', colore: '#16a34a', peso: 2 }
  ];

  App.CONTI_STATI = [
    { id: 'preventivo', nome: 'Preventivo da fare',                    colore: '#64748b', icona: '📝' },
    { id: 'fattura',    nome: 'Fattura da emettere',                   colore: '#0284c7', icona: '🧾' },
    { id: 'pagamento',  nome: 'Pagamento da registrare',               colore: '#ea580c', icona: '💳' },
    { id: 'scadenza',   nome: 'Scadenza fiscale / Inarcassa / Bolletta', colore: '#dc2626', icona: '⚠️' },
    { id: 'completato', nome: 'Completato / Incassato',                colore: '#16a34a', icona: '✔️' }
  ];

  App.METODI = ['Contanti', 'Carta', 'Bancomat', 'Bonifico', 'Satispay', 'Altro'];

  App.catById = function (id) {
    var l = App.CAT_LEGACY[id]; /* Rev. 11: un vecchio id (multites, massignan...) viene letto come Lavoro */
    if (l) id = l.cat;
    return App.CATEGORIE.find(function (c) { return c.id === id; }) || App.CATEGORIE[0];
  };
  App.subById = function (id) {
    return App.SOTTOCAT_LAVORO.find(function (s) { return s.id === id; }) || null;
  };
  /* "Lavoro · Sopralluogo" (la sottocategoria vale solo per Lavoro) */
  App.etichettaCat = function (catId, subId) {
    var c = App.catById(catId), s = c.id === 'lavoro' ? App.subById(subId) : null;
    return c.nome + (s ? ' · ' + s.nome : '');
  };
  /* Rev. 12: colore effettivo di un elemento = colore della sottocategoria (se Lavoro + sottocategoria) altrimenti della categoria.
     UNICO punto da usare per badge, bordi card e campiture calendario. */
  App.stile = function (catId, subId) {
    var c = App.catById(catId), s = c.id === 'lavoro' ? App.subById(subId) : null;
    var o = s || c;
    return { colore: o.colore, chiaro: !!o.chiaro, icona: c.icona, nome: App.etichettaCat(catId, subId) };
  };
  App.byId = function (lista, id) {
    return lista.find(function (x) { return x.id === id; }) || lista[0];
  };

  /* ---------- Utilità ---------- */
  var U = App.Util = {
    uid: function () {
      return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    },
    pad: function (n) { return String(n).padStart(2, '0'); },
    isoDa: function (d) {
      return d.getFullYear() + '-' + U.pad(d.getMonth() + 1) + '-' + U.pad(d.getDate());
    },
    dataDa: function (iso) {
      var p = String(iso).split('-');
      return new Date(+p[0], +p[1] - 1, +p[2]);
    },
    oggi: function () { return U.isoDa(new Date()); },
    meseCorrente: function () { return U.oggi().slice(0, 7); },
    addDays: function (iso, n) {
      var d = U.dataDa(iso);
      d.setDate(d.getDate() + n);
      return U.isoDa(d);
    },
    /* Lunedì e domenica della settimana che contiene "iso" */
    settimana: function (iso) {
      var d = U.dataDa(iso);
      var dow = (d.getDay() + 6) % 7; /* lun=0 ... dom=6 */
      var lun = U.addDays(iso, -dow);
      return { dal: lun, al: U.addDays(lun, 6) };
    },
    fmtData: function (iso, lungo) {
      if (!iso) return '';
      return U.dataDa(iso).toLocaleDateString('it-IT', lungo
        ? { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' }
        : { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
    },
    fmtDataBreve: function (iso) {
      if (!iso) return '';
      var p = iso.split('-');
      return p[2] + '/' + p[1] + '/' + p[0];
    },
    fmtMese: function (ym) {
      var p = ym.split('-');
      return new Date(+p[0], +p[1] - 1, 1).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
    },
    /* Minuti tra due orari HH:MM (se fine < inizio si considera oltre la mezzanotte) */
    minuti: function (a, b) {
      if (!a || !b) return null;
      var pa = a.split(':'), pb = b.split(':');
      var diff = (+pb[0] * 60 + +pb[1]) - (+pa[0] * 60 + +pa[1]);
      if (diff < 0) diff += 1440;
      return diff;
    },
    fmtDurata: function (min) {
      if (min == null) return '';
      var h = Math.floor(min / 60), m = min % 60;
      if (h === 0) return m + ' min';
      return m === 0 ? h + ' h' : h + ' h ' + m + ' min';
    },
    fmtOre: function (min) {
      return ((min || 0) / 60).toFixed(2).replace('.', ',') + ' h';
    },
    /* "09:00" + 90 min -> "10:30" (oltre la mezzanotte riparte da 00:00) */
    aggiungiMinuti: function (hhmm, min) {
      var p = hhmm.split(':');
      var tot = (((+p[0] * 60 + +p[1] + min) % 1440) + 1440) % 1440;
      return U.pad(Math.floor(tot / 60)) + ':' + U.pad(tot % 60);
    },
    /* 150 -> "2h 30m" */
    fmtDurCompatta: function (min) {
      var h = Math.floor(min / 60), m = min % 60;
      return (h ? h + 'h' : '') + (h && m ? ' ' : '') + (m ? m + 'm' : '');
    },
    fmtEuro: function (v) {
      return (Number(v) || 0).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });
    },
    fmtCentesimi: function (cents) {
      return ((cents || 0) / 100).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    },
    /* "1.234,56" -> 1234.56 */
    parseImporto: function (s) {
      if (typeof s === 'number') return s;
      var t = String(s || '').replace(/[^\d,.\-]/g, '');
      if (t.indexOf(',') >= 0) t = t.replace(/\./g, '').replace(',', '.');
      var n = parseFloat(t);
      return isNaN(n) ? 0 : Math.round(n * 100) / 100;
    },
    esc: function (s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    },
    copia: function (testo) {
      return new Promise(function (ok, ko) {
        function fallback() {
          try {
            var ta = document.createElement('textarea');
            ta.value = testo; ta.style.position = 'fixed'; ta.style.opacity = '0';
            document.body.appendChild(ta); ta.select();
            var r = document.execCommand('copy');
            document.body.removeChild(ta);
            r ? ok() : ko();
          } catch (e) { ko(e); }
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(testo).then(ok, fallback);
        } else { fallback(); }
      });
    },
    scarica: function (nome, testo, mime) {
      var blob = new Blob([testo], { type: mime || 'text/plain;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = nome;
      document.body.appendChild(a); a.click();
      setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 500);
    },
    /* CSV con ; (Excel italiano) e BOM UTF-8 */
    csv: function (righe) {
      return '\ufeff' + righe.map(function (r) {
        return r.map(function (c) {
          var s = String(c == null ? '' : c);
          return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
        }).join(';');
      }).join('\r\n');
    }
  };

  /* ---------- Stato / Database ---------- */
  var COLL = ['agenda', 'todo', 'contabilita', 'spese', 'ore'];

  /* Rev. 10: priorita' delle attivita' "Da fare": campo todo.ordine = 1, 2, 3... solo tra le attivita' APERTE (fatte = escluse).
     _rinumera() e' idempotente: ordina per "ordine" (poi per data di creazione) e riassegna 1..N senza buchi ne' doppioni. */
  var PESO_URG = { alta: 0, media: 1, bassa: 2 };
  function cmpOrdine(a, b) {
    var oa = a.ordine || 1e9, ob = b.ordine || 1e9;
    if (oa !== ob) return oa - ob;
    return String(a.creato || '') < String(b.creato || '') ? -1 : (String(a.creato || '') > String(b.creato || '') ? 1 : 0);
  }
  function rinumera(todo) {
    todo.filter(function (x) { return !x.fatto; }).sort(cmpOrdine).forEach(function (x, i) { x.ordine = i + 1; });
  }

  var S = App.State = {
    db: null,
    _subs: [],

    vuoto: function () {
      return {
        meta: { app: 'Organizzazione & Studio', versione: App.Cfg.VERSIONE, autore: 'Ing. Patrizio Franzoi', aggiornato: null, catRev: 4 },
        agenda: [], todo: [], contabilita: [], spese: [], ore: []
      };
    },
    normalizza: function (d) {
      var v = S.vuoto();
      if (!d || typeof d !== 'object') return v;
      COLL.forEach(function (k) { v[k] = Array.isArray(d[k]) ? d[k] : []; });
      var catRev = (d.meta && d.meta.catRev) || 0;
      v.meta = Object.assign(v.meta, d.meta || {});
      v.meta.versione = App.Cfg.VERSIONE;
      /* migrazione una tantum dei vecchi id categoria (dati salvati prima della Rev. 03) */
      if (catRev < 3) {
        ['agenda', 'todo', 'contabilita', 'spese'].forEach(function (k) {
          v[k].forEach(function (x) {
            if (x && App.CAT_MIGRAZIONE[x.cat]) x.cat = App.CAT_MIGRAZIONE[x.cat];
          });
        });
      }
      v.meta.catRev = 3;
      /* Rev. 11: Multites / Massignan / Sopralluoghi -> Lavoro + sottocategoria; Lavori -> Lavoro (una tantum, tutte le raccolte con categoria) */
      if (catRev < 4) {
        ['agenda', 'todo', 'contabilita', 'spese'].forEach(function (k) {
          v[k].forEach(function (x) {
            var l = x && App.CAT_LEGACY[x.cat];
            if (!l) return;
            x.cat = l.cat;
            if (l.sub && !x.sottocategoria) x.sottocategoria = l.sub;
          });
        });
      }
      v.meta.catRev = 4;
      /* Rev. 10: attivita' senza priorita' (dati precedenti) -> messe in coda per scadenza e urgenza, poi numerate 1..N */
      var senza = v.todo.filter(function (x) { return x && !x.fatto && !x.ordine; });
      senza.sort(function (a, b) {
        var sa = a.scadenza || '9999-99-99', sb = b.scadenza || '9999-99-99';
        if (sa !== sb) return sa < sb ? -1 : 1;
        return (PESO_URG[a.urgenza] == null ? 1 : PESO_URG[a.urgenza]) - (PESO_URG[b.urgenza] == null ? 1 : PESO_URG[b.urgenza]);
      });
      senza.forEach(function (x, i) { x.ordine = 1e6 + i; });
      rinumera(v.todo);
      /* Rev. 13: collegamenti Agenda <-> Da fare. Un collegamento vale solo se e' RECIPROCO (agenda.linked_id = todo.id e todo.linked_id = agenda.id).
         Dati scaricati da GitHub / ripristinati da backup passano da qui: link orfani o doppi vengono ripuliti, quelli a meta' vengono completati (nessun duplicato). */
      var tById = {}, aById = {};
      v.todo.forEach(function (t) { if (t && t.id) tById[t.id] = t; });
      v.agenda.forEach(function (a) { if (a && a.id) aById[a.id] = a; });
      v.agenda.forEach(function (a) {
        if (!a || !a.linked_id) return;
        var t = tById[a.linked_id];
        if (!t || (t.linked_id && t.linked_id !== a.id)) { delete a.linked_id; delete a.source; return; }
        t.linked_id = a.id;
        t.source = a.source === 'todo' ? 'todo' : 'agenda';
        a.source = t.source;
        /* Rev. 15: coppie create prima dell'orario di scadenza: la riga Da fare assume l'ora di inizio dell'evento (cosi' un salvataggio non la sovrascrive) */
        if (t.ora_scadenza === undefined && t.scadenza) t.ora_scadenza = a.oraInizio || '';
      });
      v.todo.forEach(function (t) {
        if (!t || !t.linked_id) return;
        var a = aById[t.linked_id];
        if (!a || a.linked_id !== t.id) { delete t.linked_id; delete t.source; }
      });
      return v;
    },
    init: function () {
      try {
        var raw = localStorage.getItem(App.Cfg.LS_DB);
        S.db = S.normalizza(raw ? JSON.parse(raw) : null);
      } catch (e) { S.db = S.vuoto(); }
    },
    persisti: function () {
      try { localStorage.setItem(App.Cfg.LS_DB, JSON.stringify(S.db)); } catch (e) { /* quota */ }
    },
    isDirty: function () { return localStorage.getItem(App.Cfg.LS_DIRTY) === '1'; },
    setDirty: function (v) {
      try { localStorage.setItem(App.Cfg.LS_DIRTY, v ? '1' : '0'); } catch (e) { /* noop */ }
    },
    /* fn(tipo) con tipo = 'change' (modifica locale) | 'replace' (db sostituito) */
    subscribe: function (fn) { S._subs.push(fn); },
    _notify: function (tipo) { S._subs.forEach(function (f) { f(tipo); }); },

    lista: function (coll) { return S.db[coll]; },
    /* Rev. 10: attivita' aperte in ordine di priorita' (1 = piu' urgente) */
    todoAperte: function () { return S.db.todo.filter(function (x) { return !x.fatto; }).sort(cmpOrdine); },
    /* Rev. 10: sposta l'attivita' "id" prima (dopo=false) o dopo (dopo=true) di "refId"; rinumera tutto, salva e avvia la sync */
    riordinaTodo: function (id, refId, dopo) {
      if (!id || !refId || id === refId) return;
      var l = S.todoAperte(), m = null;
      l.forEach(function (x) { if (x.id === id) m = x; });
      if (!m) return;
      l = l.filter(function (x) { return x !== m; });
      var k = -1;
      l.forEach(function (x, i) { if (x.id === refId) k = i; });
      if (k < 0) return;
      l.splice(dopo ? k + 1 : k, 0, m);
      l.forEach(function (x, i) { x.ordine = i + 1; });
      S._cambiato();
    },
    get: function (coll, id) {
      return S.db[coll].find(function (x) { return x.id === id; }) || null;
    },
    add: function (coll, obj) {
      obj.id = U.uid();
      obj.creato = new Date().toISOString();
      if (coll === 'todo') obj.ordine = 1e9; /* Rev. 10: nuova attivita' = ultima in coda (diventa il numero successivo) */
      S.db[coll].push(obj);
      S._cambiato();
      return obj;
    },
    update: function (coll, id, patch) {
      var o = S.get(coll, id);
      if (!o) return null;
      Object.assign(o, patch);
      S._cambiato();
      return o;
    },
    remove: function (coll, id) {
      /* Rev. 13: eliminare una voce collegata NON elimina l'altra (storico): il partner resta, semplicemente senza collegamento */
      if (coll === 'agenda' || coll === 'todo') {
        var me = S.get(coll, id), p = me && me.linked_id ? S.get(coll === 'agenda' ? 'todo' : 'agenda', me.linked_id) : null;
        if (p && p.linked_id === id) { delete p.linked_id; delete p.source; }
      }
      S.db[coll] = S.db[coll].filter(function (x) { return x.id !== id; });
      S._cambiato();
    },
    /* Rev. 13: raggruppa piu' modifiche in un'unica notifica / salvataggio (un solo render, un solo salvataggio GitHub) */
    transazione: function (fn) {
      S._tx = (S._tx || 0) + 1;
      try { fn(); } finally { S._tx--; }
      if (!S._tx && S._txSporco) { S._txSporco = false; S._cambiato(); }
    },
    _cambiato: function () {
      if (S._tx) { S._txSporco = true; return; }
      rinumera(S.db.todo); /* Rev. 10: numeri di priorita' sempre 1..N dopo ogni modifica (nuova, fatta, riaperta, eliminata, spostata) */
      S.db.meta.aggiornato = new Date().toISOString();
      S.persisti();
      S.setDirty(true);
      S._notify('change');
    },
    /* Sostituisce l'intero db (download GitHub / ripristino backup) */
    sostituisci: function (db, pulito) {
      S.db = S.normalizza(db);
      S.persisti();
      S.setDirty(!pulito);
      S._notify('replace');
    },

    /* ---- Backup locale ---- */
    esportaJSON: function () { return JSON.stringify(S.db, null, 2); },
    importaJSON: function (testo) {
      var d = JSON.parse(testo);
      if (!d || typeof d !== 'object' || !COLL.some(function (k) { return Array.isArray(d[k]); })) {
        throw new Error('File non valido: struttura dati non riconosciuta.');
      }
      S.sostituisci(d, false);
    }
  };
})();
