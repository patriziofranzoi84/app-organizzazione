/* daypop.js - Popup "giorno ingrandito" di Agenda > Settimana / Mese
   Si apre con pressione prolungata (touch, ~400ms) su una casella del Mese o col pulsante "Ingrandisci" sotto il calendario.
   Rev. 15: il doppio clic ora avvia lo scorrimento del giorno (js/scorri.js) e non apre piu' il popup.
   Si chiude cliccando su qualsiasi altro punto (altro giorno compreso), con la ✕ o con Esc.
   Rev. 13: etichette di collegamento con "Da fare" (UI.tagLink).
   Rev. 16: solo versione.
   Ideata e sviluppata dall'Ing. Patrizio Franzoi - Rev. 16 */
(function () {
  'use strict';
  var A = App, U = A.Util, S = A.State, UI = A.UI, e = U.esc;

  var LONG_MS = 400;        /* durata della pressione prolungata */
  var MOVE_PX = 10;         /* spostamento oltre il quale e' uno scorrimento, non una pressione */
  var SOPPRIMI_MS = 700;    /* dopo una pressione prolungata il "click" sintetico del rilascio viene ignorato */
  var SEL_CELLA = '.cal-grid:not(.cal-week) .cal-day'; /* solo caselle della vista Mese */

  var aperto = null;        /* data (ISO) mostrata nel popup, null = chiuso */
  var timer = null, startX = 0, startY = 0;
  var pendente = null;      /* giorno aperto con la pressione, da selezionare al rilascio */
  var soppressoFino = 0;

  function root() { return document.getElementById('daypop-root'); }
  function capParole(s) {
    return s.split(' ').map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1); }).join(' ');
  }

  /* TUTTI gli impegni del giorno (anche se il calendario ha un filtro categoria attivo), in ordine di orario */
  function eventiDelGiorno(iso) {
    return S.lista('agenda').filter(function (x) { return x.data === iso; })
      .sort(function (a, b) {
        var ka = a.oraInizio || '', kb = b.oraInizio || '';
        return ka < kb ? -1 : (ka > kb ? 1 : 0);
      });
  }

  function voce(x) {
    var c = A.catById(x.cat), m = U.minuti(x.oraInizio, x.oraFine);
    var ora = x.oraInizio
      ? '<b>' + e(x.oraInizio) + '</b>' + (x.oraFine ? '<span>' + e(x.oraFine) + '</span>' : '') + (m != null ? '<em>' + U.fmtDurata(m) + '</em>' : '')
      : '<b class="dp-all">Tutto il giorno</b>';
    return '<div class="dp-ev' + (x.provvisorio ? ' prov' : '') + '" style="--c:' + A.stile(x.cat, x.sottocategoria).colore + '">' +
      '<div class="dp-time">' + ora + '</div>' +
      '<div class="dp-body"><div class="dp-title">' + e(x.titolo) + '</div>' +
      (x.luogo ? '<div class="card-sub">📍 ' + e(x.luogo) + '</div>' : '') +
      (x.note ? '<div class="card-sub">' + e(x.note) + '</div>' : '') +
      '<div class="meta-row">' + UI.badge(x.cat, x.sottocategoria) + (x.provvisorio ? '<span class="tag tag-prov">⏳ Da confermare</span>' : '') + UI.tagLink(x) + '</div>' +
      '<div class="card-actions dp-actions">' +
      '<button class="btn small" data-action="edit" data-coll="agenda" data-id="' + x.id + '">✏️ Modifica</button>' +
      '<button class="btn small" data-action="dup" data-coll="agenda" data-id="' + x.id + '">⧉ Duplica</button></div>' +
      '</div></div>';
  }

  function disegna() {
    var iso = aperto, evs = eventiDelGiorno(iso), tot = 0, senza = 0;
    evs.forEach(function (x) {
      var m = U.minuti(x.oraInizio, x.oraFine);
      if (m != null) tot += m; else senza++;
    });
    var titolo = capParole(U.dataDa(iso).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
    var sub = (iso === U.oggi() ? '<span class="oggi-tag">Oggi</span>' : '') +
      '<span>' + (evs.length ? evs.length + (evs.length > 1 ? ' impegni' : ' impegno') : 'Nessun impegno') + '</span>' +
      (evs.length ? '<span>⏱ ' + (tot ? U.fmtDurata(tot) : '0 h') + ' impegnate' + (senza ? ' (+' + senza + ' senza durata)' : '') + '</span>' : '');

    root().innerHTML = '<div class="daypop-dim"></div>' +
      '<div class="daypop" id="day-pop" role="dialog" aria-label="Impegni del giorno">' +
      '<button class="daypop-x" data-daypop-close aria-label="Chiudi">✕</button>' +
      '<div class="daypop-head"><div class="daypop-date">' + e(titolo) + '</div><div class="daypop-sub">' + sub + '</div></div>' +
      '<div class="daypop-list">' + (evs.length ? evs.map(voce).join('') : '<div class="dp-empty">Nessun impegno fissato</div>') + '</div>' +
      '<button class="btn primary block daypop-add" data-action="agenda-aggiungi" data-val="' + iso + '">+ Nuovo impegno in questo giorno</button>' +
      '</div>';
  }

  /* apre il popup (Settimana / Mese); seleziona subito il giorno salvo "rinviaSel" (pressione prolungata) */
  function apri(iso, rinviaSel) {
    var v = A.view;
    if (!iso || v.tab !== 'agenda' || v.agendaVista === 'elenco') return;
    aperto = iso;
    if (rinviaSel) pendente = iso;
    else if (v.agendaGiorno !== iso) { v.agendaGiorno = iso; UI.render(); }
    disegna();
  }
  function chiudi() {
    if (aperto === null) return;
    aperto = null;
    root().innerHTML = '';
  }
  UI.apriPopupGiorno = apri;
  UI.chiudiPopupGiorno = chiudi;

  /* ---------- Pressione prolungata (touch) ---------- */
  function annulla() { if (timer !== null) { clearTimeout(timer); timer = null; } }

  document.addEventListener('touchstart', function (ev) {
    annulla();
    var c = ev.target.closest && ev.target.closest(SEL_CELLA);
    if (!c || ev.touches.length !== 1) return;
    startX = ev.touches[0].clientX; startY = ev.touches[0].clientY;
    timer = setTimeout(function () {
      timer = null;
      soppressoFino = Date.now() + 10000; /* ridotto a SOPPRIMI_MS al rilascio (touchend) */
      apri(c.dataset.val, true);
      if (navigator.vibrate) { try { navigator.vibrate(15); } catch (er) { /* non supportato */ } }
    }, LONG_MS);
  }, { passive: true });

  document.addEventListener('touchmove', function (ev) {
    if (timer === null) return;
    var t = ev.touches[0];
    if (Math.abs(t.clientX - startX) > MOVE_PX || Math.abs(t.clientY - startY) > MOVE_PX) annulla(); /* e' uno scorrimento */
  }, { passive: true });

  function fineTocco() {
    annulla();
    if (pendente === null) return;
    var iso = pendente, v = A.view;
    pendente = null;
    soppressoFino = Date.now() + SOPPRIMI_MS; /* il click sintetico del rilascio non deve chiudere il popup ne' premere pulsanti */
    if (aperto === iso && v.agendaGiorno !== iso) { v.agendaGiorno = iso; UI.render(); }
  }
  document.addEventListener('touchend', fineTocco);
  document.addEventListener('touchcancel', fineTocco);

  /* il click generato dal rilascio dopo una pressione prolungata viene scartato (fase di cattura: prima di tutti gli altri) */
  document.addEventListener('click', function (ev) {
    if (Date.now() < soppressoFino) { ev.stopImmediatePropagation(); ev.preventDefault(); }
  }, true);

  /* niente menu contestuale di sistema sulle caselle giorno del Mese */
  document.addEventListener('contextmenu', function (ev) {
    if (ev.target.closest && ev.target.closest(SEL_CELLA)) ev.preventDefault();
  });

  /* ---------- Apertura dal pulsante "Ingrandisci" e chiusura ---------- */
  /* Questo ascoltatore e' registrato dopo quello di app.js: un clic su un altro giorno lo seleziona (app.js) e chiude il popup (qui) */
  document.addEventListener('click', function (ev) {
    var apre = ev.target.closest && ev.target.closest('[data-action="ag-ingrandisci"]');
    if (apre) { apri(apre.dataset.val, false); return; } /* stesso ascoltatore: cosi' il clic che apre non richiude */
    if (aperto === null) return;
    var dentro = ev.target.closest && ev.target.closest('#day-pop');
    if (!dentro || ev.target.closest('[data-daypop-close]') || ev.target.closest('[data-action]')) chiudi();
  });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') chiudi(); });

  /* dati cambiati (modifica, sync GitHub): il popup resta allineato, oppure si chiude se la vista non e' piu' il Mese */
  S.subscribe(function () {
    if (aperto === null) return;
    var v = A.view;
    if (v.tab === 'agenda' && v.agendaVista !== 'elenco') disegna(); else chiudi();
  });
})();
