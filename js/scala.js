/* scala.js - Dimensione globale dei caratteri (zoom testo), salvata per singolo dispositivo
   Caricato nell'<head> (prima del rendering) per evitare sfarfallii all'avvio.
   Ideata e sviluppata dall'Ing. Patrizio Franzoi - Rev. 09 (modulo introdotto in Rev. 06) */
(function () {
  'use strict';
  window.App = window.App || {};

  var LS_KEY = 'app_font_scale';                 /* solo localStorage del dispositivo, NON nel JSON su GitHub */
  var VALORI = [-20, -15, -10, -5, 0, 5, 10, 15]; /* percentuali rispetto allo standard (0%) */

  var Sc = App.Scala = {
    LS_KEY: LS_KEY,
    VALORI: VALORI,

    /* percentuale salvata (0 se assente o non valida) */
    get: function () {
      try {
        var v = parseInt(localStorage.getItem(LS_KEY), 10);
        return VALORI.indexOf(v) >= 0 ? v : 0;
      } catch (e) { return 0; }
    },
    /* applica la scala all'intera interfaccia: html { font-size: calc(16px * var(--font-scale)) } */
    applica: function (p) {
      var f = Math.round((1 + p / 100) * 100) / 100;
      document.documentElement.style.setProperty('--font-scale', String(f));
    },
    /* imposta, salva e applica subito */
    imposta: function (p) {
      p = VALORI.indexOf(p) >= 0 ? p : 0;
      try { localStorage.setItem(LS_KEY, String(p)); } catch (e) { /* quota / privacy */ }
      Sc.applica(p);
      return p;
    },
    /* A- / A+ : dir = -1 oppure +1 (si ferma agli estremi) */
    step: function (dir) {
      var i = VALORI.indexOf(Sc.get()) + dir;
      i = Math.max(0, Math.min(VALORI.length - 1, i));
      return Sc.imposta(VALORI[i]);
    },
    etichetta: function (p) { return (p > 0 ? '+' : '') + p + '%'; }
  };

  /* ripristino immediato all'avvio */
  Sc.applica(Sc.get());
})();
