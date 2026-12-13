/* scorri.js - Scorrimento automatico delle attivita' nelle caselle giorno di Agenda > Settimana / Mese (Rev. 15)
   Dentro la casella (overflow nascosto) l'elenco degli impegni del giorno scorre in verticale in loop morbido:
   per ognuno Orario, Categoria · Sottocategoria (col suo colore) e Titolo.
   - L'animazione e' SOLO CSS (@keyframes translateY su due copie dell'elenco = loop senza stacchi, composta dalla GPU):
     nessun requestAnimationFrame / setInterval da ripulire; cambiando vista, mese o scheda l'HTML viene ridisegnato e le animazioni spariscono da sole.
   - Interazione: clic = seleziona il giorno (e se scorreva lo FERMA); doppio clic = avvia lo scorrimento di quel giorno;
     pulsanti nel dettaglio del giorno (Scorri / Ingrandisci); pulsante fisso accanto al "+" = Tutti i giorni / Solo il giorno selezionato / Stop,
     con micro-pulsante velocita' (5 livelli, localStorage "app_scroll_speed", anche in Impostazioni).
   Il popup del giorno ingrandito resta con la pressione prolungata (touch, js/daypop.js) o col pulsante "Ingrandisci".
   Ideata e sviluppata dall'Ing. Patrizio Franzoi - Rev. 15 */
(function () {
  'use strict';
  window.App = window.App || {};
  var A = App, U = A.Util, UI = A.UI, e = U.esc;

  var LS_VEL = 'app_scroll_speed';                 /* solo localStorage del dispositivo, NON nel JSON su GitHub */
  var SEC = [4.4, 3.2, 2.4, 1.7, 1.1];             /* secondi di scorrimento per ogni impegno, per velocita' 1x..5x */
  var NOMI = ['Molto lento', 'Lento', 'Medio', 'Veloce', 'Molto veloce'];
  var VEL_DEF = 3;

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
    /* la velocita' arriva al CSS come variabile: cambia subito, senza ridisegnare */
    applica: function () {
      document.documentElement.style.setProperty('--tk-sec', SEC[Sc.vel() - 1] + 's');
    },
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
    toggleGiorno: function (d) { if (Sc.attivo(d)) Sc.fermaGiorno(d); else Sc.avviaGiorno(d); }
  };

  /* ---------- HTML dell'elenco che scorre (al posto delle campiture statiche) ---------- */
  UI.ticker = function (evs) {
    var items = evs.map(function (x) {
      var s = A.stile(x.cat, x.sottocategoria);
      return '<span class="tk-it" style="--c:' + s.colore + '">' +
        '<b class="tk-t">' + (x.oraInizio ? e(x.oraInizio) : 'Tutto il giorno') + '</b>' +
        '<i class="tk-c' + (s.chiaro ? ' ch' : '') + '">' + e(s.nome) + '</i>' +
        '<span class="tk-ti">' + e(x.titolo) + '</span></span>';
    }).join('');
    var copia = '<span class="tk-copy">' + items + '</span>';
    /* due copie identiche + translateY(-50%) = loop continuo senza salti; durata = n. impegni x secondi per impegno (--tk-sec) */
    return '<span class="cal-fill cal-tick" style="--tk-n:' + evs.length + '"><span class="tk-in">' + copia + copia + '</span></span>';
  };

  /* ---------- Pulsante fisso accanto al "+" ---------- */
  UI.aggiornaTick = function () {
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
      '<div class="note" style="margin-top:0">Velocit\u00e0 di scorrimento nelle caselle giorno di Settimana e Mese (1x molto lento \u2026 5x molto veloce). Vale solo per questo dispositivo.</div>' +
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

  Sc.applica(); /* velocita' salvata -> variabile CSS */
})();
