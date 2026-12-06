/* agenda.js - Scheda Agenda: viste Elenco / Settimana / Mese
   Ideata e sviluppata dall'Ing. Patrizio Franzoi - Rev. 04 */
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

  /* Indice data -> eventi (ordinati per ora), rispettando il filtro categoria */
  UI.indiceEventi = function () {
    var cat = A.view.agendaCat, idx = {};
    S.lista('agenda').forEach(function (x) {
      if (!x.data) return;
      if (cat !== 'tutti' && x.cat !== cat) return;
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

  /* Card impegno compatta: orario a sinistra, titolo, badge, azioni */
  UI.cardAgenda = function (x, conData) {
    var c = A.catById(x.cat), m = U.minuti(x.oraInizio, x.oraFine);
    var passato = x.data < U.oggi();
    var ora = x.oraInizio
      ? '<div class="ev-t1">' + x.oraInizio + '</div>' + (x.oraFine ? '<div class="ev-t2">' + x.oraFine + '</div>' : '') +
        (m != null ? '<div class="ev-dur">' + U.fmtDurata(m) + '</div>' : '')
      : '<div class="ev-t1 ev-all">Tutto<br>il giorno</div>';
    return '<div class="card ev' + (passato ? ' passato' : '') + '" style="--c:' + c.colore + '">' +
      '<div class="ev-time">' + ora + '</div>' +
      '<div class="ev-body"><div class="card-title">' + e(x.titolo) + '</div>' +
      (x.luogo ? '<div class="card-sub">📍 ' + e(x.luogo) + '</div>' : '') +
      (x.note ? '<div class="card-sub">' + e(x.note) + '</div>' : '') +
      '<div class="meta-row">' + UI.badge(x.cat) + (conData ? '<span class="tag">' + U.fmtDataBreve(x.data) + '</span>' : '') + '</div>' +
      '</div>' + UI.azioniCard('agenda', x.id) + '</div>';
  };

  function dots(evs, max) {
    return '<span class="dots">' + evs.slice(0, max).map(function (x) {
      return '<i class="cdot" style="--c:' + A.catById(x.cat).colore + '"></i>';
    }).join('') + (evs.length > max ? '<b class="more">+</b>' : '') + '</span>';
  }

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
      '<button class="btn small primary" data-action="agenda-aggiungi" data-val="' + iso + '">+ Aggiungi in questo giorno</button></div>';
    evs.forEach(function (x) { h += UI.cardAgenda(x); });
    return h + '</div>';
  }

  /* ---------- Vista A: Elenco ---------- */
  UI.agElenco = function (idx) {
    var v = A.view, oggi = U.oggi();
    var giorni = Object.keys(idx).sort();
    if (!v.agendaPassati) giorni = giorni.filter(function (d) { return d >= oggi; });

    var h = '<div class="switch-row">' + UI.chip('agenda-passati', '', '🕘 Impegni passati: ' + (v.agendaPassati ? 'visibili' : 'nascosti'), v.agendaPassati) + '</div>';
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
      h += '<button class="cal-day' + (d === v.agendaGiorno ? ' sel' : '') + (d === oggi ? ' today' : '') + '" data-action="ag-giorno" data-val="' + d + '">' +
        '<span class="dow">' + DOW[i] + '</span><span class="num">' + U.dataDa(d).getDate() + '</span>' + dots(evs, 4) +
        (evs.length ? '<span class="cnt">' + evs.length + '</span>' : '') + '</button>';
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
      h += '<button class="cal-day' + (d === v.agendaGiorno ? ' sel' : '') + (d === oggi ? ' today' : '') + (d.slice(0, 7) !== ym ? ' out' : '') +
        '" data-action="ag-giorno" data-val="' + d + '"><span class="num">' + U.dataDa(d).getDate() + '</span>' + dots(evs, 4) + '</button>';
    }
    return h + '</div>' + dettaglio(v.agendaGiorno, idx);
  };

  /* ---------- Vista AGENDA (selettore) ---------- */
  UI.vAgenda = function () {
    var v = A.view;
    var h = '<div class="segment seg3">' + [['elenco', '☰ Elenco'], ['settimana', '▦ Settimana'], ['mese', '▣ Mese']].map(function (s) {
      return '<button data-action="agenda-vista" data-val="' + s[0] + '" class="' + (v.agendaVista === s[0] ? 'active' : '') + '">' + s[1] + '</button>';
    }).join('') + '</div>';
    h += UI.chipsCategorie('agenda-cat', v.agendaCat, false);

    var idx = UI.indiceEventi();
    if (v.agendaVista === 'settimana') return h + UI.agSettimana(idx);
    if (v.agendaVista === 'mese') return h + UI.agMese(idx);
    return h + UI.agElenco(idx);
  };
})();
