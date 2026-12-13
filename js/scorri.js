/* scorri.js - Scorrimento automatico "a rimbalzo" (ping-pong) delle attivita' nelle caselle giorno di Agenda > Settimana / Mese
   Rev. 15: elenco che scorre in loop dentro la casella. Rev. 16: logica a rimbalzo, decisa MISURANDO il contenuto di ogni casella:
   - Caso A, 0 impegni      : nessun elemento che scorre, nessun movimento (restano le campiture statiche).
   - Caso B, 1 solo impegno : se entra interamente nella casella (altezza e larghezza del contenuto <= quelle visibili) resta FERMO;
                              se sborda scorre fino a mostrare la parte finale, pausa ~0,8 s, poi torna indietro fino all'inizio, e cosi' via.
   - Caso C, 2+ impegni     : scorre in verticale dall'alto fino a rendere completamente visibile l'ultimo impegno
                              (spostamento = altezza contenuto - altezza visibile, cioe' scrollHeight - clientHeight), pausa ~0,8 s, ritorno in alto, e cosi' via.
                              Se tutti gli impegni entrano gia' nella casella, l'ultimo e' gia' visibile: nessun movimento.
   - Ogni casella e' misurata per conto suo e ha il suo spostamento e la sua durata; la velocita' (5 livelli) e' in px/s, quindi
     casella corta o lunga si muovono alla stessa velocita' percepita. Pausa di ~0,8 s identica a ogni estremo.
   - L'animazione e' una Web Animation (Element.animate, transform composto dalla GPU): nessun requestAnimationFrame / setInterval da ripulire;
     cambiando vista, mese o scheda l'HTML viene ridisegnato e le animazioni spariscono da sole. Il contenuto e' sempre dentro la casella
     (overflow nascosto): nessuno scorrimento orizzontale della pagina.
   - Interazione (invariata dalla Rev. 15): clic = seleziona il giorno (e se scorreva lo FERMA); doppio clic = avvia lo scorrimento di quel giorno;
     pulsanti nel dettaglio del giorno (Scorri / Ingrandisci); pulsante fisso accanto al "+" = Tutti i giorni / Solo il giorno selezionato / Stop,
     con micro-pulsante velocita' (5 livelli, localStorage "app_scroll_speed", anche in Impostazioni).
   Il popup del giorno ingrandito resta con la pressione prolungata (touch, js/daypop.js) o col pulsante "Ingrandisci".
   Ideata e sviluppata dall'Ing. Patrizio Franzoi - Rev. 16 */
(function () {
  'use strict';
  window.App = window.App || {};
  var A = App, U = A.Util, UI = A.UI, e = U.esc;

  var LS_VEL = 'app_scroll_speed';                 /* solo localStorage del dispositivo, NON nel JSON su GitHub */
  /* velocita' di scorrimento in px al secondo (riferite a un carattere di base di 16px: con lo zoom testo si scalano in proporzione),
     per i 5 livelli 1x..5x. Equivalgono ai ritmi della Rev. 15 (circa 4,4 s ... 1,1 s per impegno). */
  var PXS = [11, 16, 21, 29, 45];
  var NOMI = ['Molto lento', 'Lento', 'Medio', 'Veloce', 'Molto veloce'];
  var VEL_DEF = 3;
  var PAUSA = 0.8;      /* secondi di pausa a ciascun estremo (inizio e fine corsa) */
  var SOGLIA = 1;       /* px di tolleranza: sotto questo sbordo il contenuto e' considerato "dentro" (arrotondamenti dei sub-pixel) */
  var TRAGITTO_MIN = 0.6; /* secondi: durata minima di una corsa, anche per sbordi di pochi pixel */

  var Sc = A.Scorri = {
    NOMI: NOMI,
    /* stato (non salvato): tutti = tutti i giorni; giorni = singoli giorni avviati; esclusi = giorni fermati mentre "tutti" e' attivo */
    stato: { tutti: false, giorni: {}, esclusi: {} },

    vel: function () {
      try {
        var v = parseInt(localStorage.getItem(LS_VEL), 10);
        return v >= 1 && v <= 5 ? v : VEL_DEF;
      } catch (er) { return VEL_DEF; }
    },
    imposta: function (n) {
      n = n >= 1 && n <= 5 ? n : VEL_DEF;
      try { localStorage.setItem(LS_VEL, String(n)); } catch (er) { /* quota / privacy */ }
      Sc.applica();
      return n;
    },
    /* la nuova velocita' vale subito: le caselle che scorrono vengono rimisurate e riavviate, senza ridisegnare la pagina */
    applica: function () { Sc.avvia(); },
    prossima: function () { return Sc.imposta(Sc.vel() % 5 + 1); },

    attivo: function (d) {
      var s = Sc.stato;
      return !!((s.tutti && !s.esclusi[d]) || s.giorni[d]);
    },
    qualcuno: function () {
      var s = Sc.stato;
      return s.tutti || Object.keys(s.giorni).length > 0;
    },
    avviaTutti: function () { Sc.stato = { tutti: true, giorni: {}, esclusi: {} }; },
    avviaGiorno: function (d) {
      var s = Sc.stato;
      s.giorni[d] = true; delete s.esclusi[d];
    },
    fermaGiorno: function (d) {
      var s = Sc.stato;
      delete s.giorni[d];
      if (s.tutti) s.esclusi[d] = true;
    },
    ferma: function () { Sc.stato = { tutti: false, giorni: {}, esclusi: {} }; },
    /* cambio vista / settimana / mese: i singoli giorni vengono azzerati ("tutti" resta com'e') */
    pulisciGiorni: function () { Sc.stato.giorni = {}; Sc.stato.esclusi = {}; },
    /* clic singolo su una casella: se scorreva, si ferma e torna statica (il giorno viene selezionato da app.js) */
    clickGiorno: function (d) { if (Sc.attivo(d)) Sc.fermaGiorno(d); },
    toggleGiorno: function (d) { if (Sc.attivo(d)) Sc.fermaGiorno(d); else Sc.avviaGiorno(d); },

    /* Rev. 16: misura ogni casella che scorre (.cal-tick) e avvia / ferma il rimbalzo. Chiamata dopo ogni render (UI.aggiornaTick),
       al cambio velocita' e al ridimensionamento della finestra. Idempotente: se la misura non e' cambiata non riavvia l'animazione. */
    avvia: function () {
      var caselle = document.querySelectorAll('.cal-tick');
      if (!caselle.length) return;
      var rem = parseFloat(window.getComputedStyle(document.documentElement).fontSize) || 16;
      var pxs = PXS[Sc.vel() - 1] * rem / 16;
      Array.prototype.forEach.call(caselle, function (box) { rimbalzo(box, pxs); });
    }
  };

  /* ---------- Misura e animazione a rimbalzo di una casella ---------- */
  function fermaCella(box) {
    if (box._pp) { try { box._pp.cancel(); } catch (er) { /* gia' fermata */ } }
    box._pp = null; box._ppKey = '';
  }

  /* Decide se e come la casella deve muoversi. Ritorna {asse:'Y'|'X', dist} oppure null (= resta ferma).
     n = numero di impegni nella casella (data-n):
       1 impegno   -> sbordo verticale (altezza contenuto > altezza visibile) oppure orizzontale (larghezza contenuto > larghezza visibile);
       2+ impegni  -> solo verticale: spostamento = altezza del contenuto - altezza visibile (scrollHeight - clientHeight). */
  function misura(box, inn) {
    if (!box.clientHeight || !box.clientWidth) return null;   /* casella non visibile / non ancora impaginata */
    var n = parseInt(box.getAttribute('data-n'), 10) || 1;
    var dy = inn.offsetHeight - box.clientHeight;
    if (dy > SOGLIA) return { asse: 'Y', dist: dy };
    if (n === 1) {
      var dx = inn.scrollWidth - box.clientWidth;
      if (dx > SOGLIA) return { asse: 'X', dist: dx };
    }
    return null;
  }

  function rimbalzo(box, pxs) {
    var inn = box.firstElementChild;
    if (!inn) return;
    var m = misura(box, inn);
    if (!m || typeof inn.animate !== 'function') { fermaCella(box); return; }

    /* ciclo completo = pausa all'inizio + andata + pausa alla fine + ritorno; il ciclo successivo riparte subito dalla pausa iniziale,
       quindi ad ogni estremo si resta fermi esattamente PAUSA secondi */
    var corsa = Math.max(m.dist / pxs, TRAGITTO_MIN);
    var ciclo = 2 * (PAUSA + corsa);
    var key = m.asse + ':' + Math.round(m.dist * 10) + ':' + ciclo.toFixed(2);
    if (box._pp && box._ppKey === key) return;   /* stessa misura, animazione gia' in corso */
    fermaCella(box);

    var inizio = 'translate' + m.asse + '(0px)', fine = 'translate' + m.asse + '(' + (-m.dist) + 'px)';
    box._pp = inn.animate([
      { transform: inizio, offset: 0 },
      { transform: inizio, offset: PAUSA / ciclo },
      { transform: fine,   offset: (PAUSA + corsa) / ciclo },
      { transform: fine,   offset: (2 * PAUSA + corsa) / ciclo },
      { transform: inizio, offset: 1 }
    ], { duration: ciclo * 1000, iterations: Infinity, easing: 'linear' });
    box._ppKey = key;
  }

  /* ---------- HTML dell'elenco che scorre (al posto delle campiture statiche) ---------- */
  /* Una sola copia dell'elenco (il rimbalzo non ha bisogno del doppione del vecchio loop); data-n = numero di impegni, usato dalla misura */
  UI.ticker = function (evs) {
    var items = evs.map(function (x) {
      var s = A.stile(x.cat, x.sottocategoria);
      return '<span class="tk-it" style="--c:' + s.colore + '">' +
        '<b class="tk-t">' + (x.oraInizio ? e(x.oraInizio) : 'Tutto il giorno') + '</b>' +
        '<i class="tk-c' + (s.chiaro ? ' ch' : '') + '">' + e(s.nome) + '</i>' +
        '<span class="tk-ti">' + e(x.titolo) + '</span></span>';
    }).join('');
    return '<span class="cal-fill cal-tick" data-n="' + evs.length + '"><span class="tk-in">' + items + '</span></span>';
  };

  /* ---------- Pulsante fisso accanto al "+" ---------- */
  UI.aggiornaTick = function () {
    Sc.avvia(); /* Rev. 16: le caselle sono appena state ridisegnate -> misura e avvia il rimbalzo */
    var box = document.getElementById('scroll-ctl');
    if (!box) return;
    var v = A.view;
    box.hidden = !(v.tab === 'agenda' && v.agendaVista !== 'elenco');
    var on = Sc.qualcuno(), b = document.getElementById('tick-toggle'), vb = document.getElementById('tick-vel');
    b.textContent = on ? '\u23f8 Stop' : '\u25b6 Scorri';
    b.classList.toggle('on', on);
    vb.textContent = '\u26a1' + Sc.vel() + 'x';
    vb.title = 'Velocit\u00e0 scorrimento: ' + Sc.vel() + 'x (' + NOMI[Sc.vel() - 1] + ') - tocca per cambiare';
  };

  function chipsVel() {
    var v = Sc.vel();
    return '<div class="tk-vel">' + [1, 2, 3, 4, 5].map(function (n) {
      return '<button type="button" class="chip' + (n === v ? ' active' : '') + '" data-action="tick-vel-set" data-val="' + n + '">' + n + 'x</button>';
    }).join('') + '</div><div class="note tk-nome">' + Sc.vel() + 'x \u00b7 ' + NOMI[Sc.vel() - 1] + '</div>';
  }

  /* sezione in Impostazioni */
  UI.sezioneScorri = function () {
    return '<div class="section-title">Scorrimento attivit\u00e0 (Agenda)</div><div class="card plain">' +
      '<div class="note" style="margin-top:0">Velocit\u00e0 di scorrimento nelle caselle giorno di Settimana e Mese (1x molto lento \u2026 5x molto veloce). Le attivit\u00e0 che non entrano nella casella scorrono avanti e indietro; quelle che entrano restano ferme. Vale solo per questo dispositivo.</div>' +
      chipsVel() + '</div>';
  };

  /* pannello di scelta (si apre con "\u25b6 Scorri" quando nulla sta scorrendo) */
  function apriPannello() {
    var d = A.view.agendaGiorno;
    UI.modale({
      titolo: 'Scorrimento attivit\u00e0',
      corpo: '<div class="tk-pan">' +
        '<button type="button" class="btn primary block" data-action="tick-start" data-val="tutti">\u25b6 Tutti i giorni</button>' +
        '<button type="button" class="btn block" data-action="tick-start" data-val="giorno">\u25b6 Solo il giorno selezionato (' + e(U.fmtDataBreve(d).slice(0, 5)) + ')</button>' +
        '<div class="section-title" style="margin-top:.75rem">Velocit\u00e0</div>' + chipsVel() + '</div>',
      chiudiLabel: 'Chiudi'
    });
  }

  document.addEventListener('click', function (ev) {
    var el = ev.target.closest && ev.target.closest('[data-action]');
    if (!el) return;
    var a = el.dataset.action, val = el.dataset.val;
    switch (a) {
      case 'tick-toggle':
        if (Sc.qualcuno()) { Sc.ferma(); UI.render(); } else apriPannello();
        break;
      case 'tick-start':
        if (val === 'tutti') Sc.avviaTutti(); else Sc.avviaGiorno(A.view.agendaGiorno);
        UI.chiudiModale(); UI.render();
        break;
      case 'tick-giorno': Sc.toggleGiorno(val); UI.render(); break;
      case 'tick-vel': Sc.prossima(); UI.aggiornaTick(); break;
      case 'tick-vel-set':
        var n = Sc.imposta(parseInt(val, 10));
        Array.prototype.forEach.call(document.querySelectorAll('[data-action="tick-vel-set"]'), function (b) {
          b.classList.toggle('active', +b.dataset.val === n);
        });
        Array.prototype.forEach.call(document.querySelectorAll('.tk-nome'), function (t) { t.textContent = n + 'x \u00b7 ' + NOMI[n - 1]; });
        UI.aggiornaTick();
        break;
    }
  });

  /* Il doppio clic (avvio dello scorrimento di un giorno) e' riconosciuto in js/app.js, azione 'ag-giorno':
     l'evento "dblclick" non e' affidabile perche' il primo clic ridisegna la casella. */

  /* Rev. 16: rotazione dello schermo / ridimensionamento -> le caselle cambiano misura: si rimisura (una sola volta a fine ridimensionamento) */
  var tRis = 0;
  function dopoRidimensiona() { clearTimeout(tRis); tRis = setTimeout(function () { Sc.avvia(); }, 200); }
  window.addEventListener('resize', dopoRidimensiona);
  window.addEventListener('orientationchange', dopoRidimensiona);
})();
