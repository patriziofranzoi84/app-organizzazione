/* agenda.js - Scheda Agenda: viste Elenco / Settimana / Mese
   Rev. 13: etichette di collegamento con "Da fare" (🔗 / 📌 Scadenza / ✔ Eseguita), casella "Mostra trascorsi" (Elenco: nasconde; Settimana/Mese: attenua).
   Rev. 16: lo scorrimento delle caselle giorno (UI.ticker, js/scorri.js) e' ora a rimbalzo; questo modulo non cambia.
   Ideata e sviluppata dall'Ing. Patrizio Franzoi - Rev. 16 */
(function () {
  'use strict';
  window.App = window.App || {};
  var A = App, U = A.Util, S = A.State, UI = A.UI, e = U.esc;

  var DOW = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];

  /* "lun 7 dic" -> "Lun 7 Dic" */
  function capParole(s) { return s.replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }); }
  function capPrima(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function giornoBreve(iso) {
    return capParole(U.dataDa(iso).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' }));
  }

  /* Indice data -> eventi (ordinati per ora), rispettando il filtro categoria.
     Rev. 12: con "Lavoro" attivo e una o piu' sottocategorie selezionate (A.view.agendaSub, multi-selezione) restano solo gli impegni di quelle sottocategorie;
     nessuna selezionata = tutti gli impegni di Lavoro. Vale per Elenco, Settimana e Mese (tutte usano questo indice). */
  UI.indiceEventi = function () {
    var cat = A.view.agendaCat, sub = A.view.agendaSub || [], idx = {};
    S.lista('agenda').forEach(function (x) {
      if (!x.data) return;
      if (cat !== 'tutti' && A.catById(x.cat).id !== cat) return;
      if (cat === 'lavoro' && sub.length && sub.indexOf(x.sottocategoria || '') < 0) return;
      (idx[x.data] = idx[x.data] || []).push(x);
    });
    Object.keys(idx).forEach(function (d) {
      idx[d].sort(function (a, b) {
        var ka = a.oraInizio || '', kb = b.oraInizio || '';
        return ka < kb ? -1 : (ka > kb ? 1 : 0);
      });
    });
    return idx;
  };

  /* Rev. 13: etichette del collegamento con "Da fare". Gli eventi restano SEMPRE visibili: se l'attivita' collegata e' completata compare solo un ✔ discreto.
     source 'todo' = promemoria di scadenza generato da una riga "Da fare"; source 'agenda' = impegno con riga collegata. */
  UI.tagLink = function (x) {
    var t = x.linked_id ? S.get('todo', x.linked_id) : null;
    if (!t) return '';
    return '<span class="tag tag-link" title="Collegato a Da fare">' + (x.source === 'todo' ? '📌 Scadenza' : '🔗 Da fare') + '</span>' +
      (t.fatto ? '<span class="tag tag-ok" title="Attività collegata completata">✔ Eseguita</span>' : '');
  };

  /* Card impegno compatta: orario a sinistra, titolo, badge, azioni */
  UI.cardAgenda = function (x, conData) {
    var c = A.stile(x.cat, x.sottocategoria), m = U.minuti(x.oraInizio, x.oraFine);
    var passato = x.data < U.oggi();
    var ora = x.oraInizio
      ? '<div class="ev-t1">' + x.oraInizio + '</div>' + (x.oraFine ? '<div class="ev-t2">' + x.oraFine + '</div>' : '') +
        (m != null ? '<div class="ev-dur">' + U.fmtDurata(m) + '</div>' : '')
      : '<div class="ev-t1 ev-all">Tutto<br>il giorno</div>';
    return '<div class="card ev' + (passato ? ' passato' : '') + (x.provvisorio ? ' prov' : '') + '" style="--c:' + c.colore + '">' +
      '<div class="ev-time">' + ora + '</div>' +
      '<div class="ev-body"><div class="card-title">' + e(x.titolo) + '</div>' +
      (x.luogo ? '<div class="card-sub">📍 ' + e(x.luogo) + '</div>' : '') +
      (x.note ? '<div class="card-sub">' + e(x.note) + '</div>' : '') +
      '<div class="meta-row">' + UI.badge(x.cat, x.sottocategoria) + (x.provvisorio ? '<span class="tag tag-prov">⏳ Da confermare</span>' : '') + UI.tagLink(x) + (conData ? '<span class="tag">' + U.fmtDataBreve(x.data) + '</span>' : '') + '</div>' +
      '</div>' + UI.azioniCard('agenda', x.id) + '</div>';
  };

  /* Rev. 05: colore categoria -> rgba semitrasparente */
  function hexA(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  /* durata in minuti per il peso della campitura (senza ora fine -> 60 min) */
  function pesoEv(x) {
    var m = U.minuti(x.oraInizio, x.oraFine);
    return Math.max(m && m > 0 ? m : 60, 20);
  }
  /* Campiture del giorno: una fascia per impegno, altezza proporzionale alla durata,
     colore categoria (App.CATEGORIE, Rev. 07) al 30% con bordino pieno a sinistra e orario di inizio leggibile */
  function fasce(evs, max) {
    if (!evs.length) return '';
    var vis = evs.slice(0, max), extra = evs.length - vis.length;
    return '<span class="cal-fill">' + vis.map(function (x) {
      var col = A.stile(x.cat, x.sottocategoria).colore; /* Rev. 12: colore della sottocategoria se Lavoro + sottocategoria */
      /* Rev. 09 (agg.): impegno NON confermato = campitura a righe oblique tratteggiate e bordino tratteggiato */
      var sfondo = x.provvisorio
        ? 'repeating-linear-gradient(135deg,' + hexA(col, 0.5) + ' 0,' + hexA(col, 0.5) + ' 3px,' + hexA(col, 0.1) + ' 3px,' + hexA(col, 0.1) + ' 6px)'
        : hexA(col, 0.3);
      var tdo = x.linked_id ? S.get('todo', x.linked_id) : null; /* Rev. 13: ✔ discreto se l'attivita' collegata e' completata (l'evento resta) */
      return '<span class="cal-seg' + (x.provvisorio ? ' prov' : '') + '" style="--c:' + col + ';background:' + sfondo + ';flex:' + pesoEv(x) + ' 1 0px">' +
        (x.oraInizio ? e(x.oraInizio) : '') + (tdo && tdo.fatto ? '✔' : '') + '</span>';
    }).join('') + (extra > 0 ? '<span class="cal-more">+' + extra + '</span>' : '') + '</span>';
  }

  /* Rev. 15: contenuto della casella = elenco che scorre (js/scorri.js) se attivo su quel giorno, altrimenti campiture statiche */
  function scorre(d, evs) { return !!(evs.length && A.Scorri && A.Scorri.attivo(d)); }
  function contenuto(d, evs, max) { return scorre(d, evs) ? UI.ticker(evs) : fasce(evs, max); }

  function nav(titolo, sub) {
    return '<div class="cal-nav"><button class="icon-btn" data-action="ag-prev" aria-label="Precedente">‹</button>' +
      '<div class="cal-nav-mid"><div class="cal-nav-title">' + e(titolo) + '</div>' + (sub ? '<div class="card-sub">' + e(sub) + '</div>' : '') + '</div>' +
      '<button class="icon-btn" data-action="ag-next" aria-label="Successivo">›</button>' +
      '<button class="chip" data-action="ag-oggi">Oggi</button></div>';
  }

  /* Elenco dettagliato di un giorno con "+ Aggiungi in questo giorno" */
  function dettaglio(iso, idx) {
    var evs = idx[iso] || [];
    var h = '<div id="ag-dettaglio"><div class="detail-head"><div><div class="detail-date">' + e(capPrima(U.fmtData(iso, true))) +
      (iso === U.oggi() ? ' <span class="oggi-tag">Oggi</span>' : '') + '</div>' +
      '<div class="card-sub">' + (evs.length ? evs.length + (evs.length > 1 ? ' impegni' : ' impegno') : 'Nessun impegno – giornata libera') + '</div></div>' +
      '<div class="dh-btns">' +
      (evs.length ? '<button type="button" class="btn small" data-action="tick-giorno" data-val="' + iso + '">' + (scorre(iso, evs) ? '⏸ Stop' : '▶ Scorri') + '</button>' : '') +
      '<button type="button" class="btn small" data-action="ag-ingrandisci" data-val="' + iso + '">⤢ Ingrandisci</button>' +
      '<button class="btn small primary" data-action="agenda-aggiungi" data-val="' + iso + '">+ Aggiungi in questo giorno</button></div></div>';
    evs.forEach(function (x) { h += UI.cardAgenda(x); });
    return h + '</div>';
  }

  /* ---------- Vista A: Elenco ---------- */
  UI.agElenco = function (idx) {
    var v = A.view, oggi = U.oggi();
    var giorni = Object.keys(idx).sort();
    if (!v.agendaPassati) giorni = giorni.filter(function (d) { return d >= oggi; });

    var h = ''; /* Rev. 13: il filtro e' ora la casella "Mostra trascorsi" in testata Agenda (vale per tutte le viste) */
    if (!giorni.length) {
      return h + '<div class="empty">Nessun impegno in elenco.<br>Tocca <b>+</b> per aggiungerne uno.</div>';
    }
    giorni.forEach(function (d) {
      h += '<div class="day-head">' + e(giornoBreve(d)) + (d === oggi ? '<span class="oggi-tag">Oggi</span>' : '') + '</div>';
      idx[d].forEach(function (x) { h += UI.cardAgenda(x); });
    });
    return h;
  };

  /* ---------- Vista B: Settimana ---------- */
  function titoloSettimana(w) {
    var a = U.dataDa(w.dal), b = U.dataDa(w.al);
    var mA = a.toLocaleDateString('it-IT', { month: 'short' }), mB = b.toLocaleDateString('it-IT', { month: 'short' });
    return a.getDate() + (mA !== mB ? ' ' + capParole(mA) : '') + ' – ' + b.getDate() + ' ' + capParole(mB) + ' ' + b.getFullYear();
  }

  UI.agSettimana = function (idx) {
    var v = A.view, oggi = U.oggi(), w = U.settimana(v.agendaGiorno);
    var h = nav(titoloSettimana(w), (w.dal <= oggi && oggi <= w.al) ? 'Settimana corrente' : 'Lun – Dom');
    h += '<div class="cal-grid cal-week">';
    for (var i = 0; i < 7; i++) {
      var d = U.addDays(w.dal, i), evs = idx[d] || [];
      h += '<button class="cal-day' + (d === v.agendaGiorno ? ' sel' : '') + (d === oggi ? ' today' : '') + (!v.agendaPassati && d < oggi ? ' past' : '') + (scorre(d, evs) ? ' ticking' : '') + '" data-action="ag-giorno" data-val="' + d + '">' +
        '<span class="dow">' + DOW[i] + '</span><span class="num">' + U.dataDa(d).getDate() + '</span>' + contenuto(d, evs, 5) + '</button>';
    }
    return h + '</div>' + dettaglio(v.agendaGiorno, idx);
  };

  /* ---------- Vista C: Mese ---------- */
  UI.agMese = function (idx) {
    var v = A.view, oggi = U.oggi();
    var ym = v.agendaGiorno.slice(0, 7), p = ym.split('-');
    var inizio = U.settimana(ym + '-01').dal;
    var fine = U.settimana(U.isoDa(new Date(+p[0], +p[1], 0))).al;

    var h = nav(capPrima(U.fmtMese(ym)), '');
    h += '<div class="cal-grid">' + DOW.map(function (n) { return '<div class="cal-dow">' + n + '</div>'; }).join('');
    for (var d = inizio; d <= fine; d = U.addDays(d, 1)) {
      var evs = idx[d] || [];
      h += '<button class="cal-day' + (d === v.agendaGiorno ? ' sel' : '') + (d === oggi ? ' today' : '') + (d.slice(0, 7) !== ym ? ' out' : '') + (!v.agendaPassati && d < oggi ? ' past' : '') + (scorre(d, evs) ? ' ticking' : '') +
        '" data-action="ag-giorno" data-val="' + d + '"><span class="num">' + U.dataDa(d).getDate() + '</span>' + contenuto(d, evs, 4) + '</button>';
    }
    return h + '</div>' + dettaglio(v.agendaGiorno, idx);
  };

  /* ---------- Vista AGENDA (selettore) ---------- */
  UI.vAgenda = function () {
    var v = A.view;
    var h = '<div class="ag-top"><div class="segment seg3">' + [['elenco', 'Elenco'], ['settimana', 'Settimana'], ['mese', 'Mese']].map(function (s) {
      return '<button data-action="agenda-vista" data-val="' + s[0] + '" class="' + (v.agendaVista === s[0] ? 'active' : '') + '">' + s[1] + '</button>';
    }).join('') + '</div>' +
      '<button id="sync-pill" class="pill pill-off sync-mini" data-action="tab" data-tab="impostazioni" title="Stato sincronizzazione">Sync off</button></div>';
    /* Rev. 13: casella "Mostra trascorsi" subito sotto il selettore (preferenza salvata sul dispositivo). Spuntata = storico visibile; non spuntata = Elenco parte da oggi, Settimana/Mese attenuano i giorni passati */
    h += '<label class="ag-passati"><input type="checkbox" data-action="agenda-passati"' + (v.agendaPassati ? ' checked' : '') + '> Mostra trascorsi</label>';
    h += UI.chipsCategorie('agenda-cat', v.agendaCat, false);
    /* Rev. 12: cliccando "Lavoro" compare la fascia con le 8 sottocategorie (multi-selezione); si richiude scegliendo un'altra categoria */
    if (v.agendaCat === 'lavoro') h += UI.chipsSub('agenda-sub', v.agendaSub);

    var idx = UI.indiceEventi();
    if (v.agendaVista === 'settimana') return h + UI.agSettimana(idx);
    if (v.agendaVista === 'mese') return h + UI.agMese(idx);
    return h + UI.agElenco(idx);
  };
})();
