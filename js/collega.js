/* collega.js - Collegamento bidirezionale Agenda <-> Da fare (Rev. 13); data + ORARIO (Rev. 15)
   Modello dati: ogni coppia ha i campi  linked_id  (id dell'altra voce)  e  source  (origine del collegamento: 'agenda' | 'todo')
   su ENTRAMBE le voci; vengono salvati nel JSON (data/db_iniziale.json / GitHub) come tutti gli altri campi.
   - source 'agenda': la riga "Da fare" e' stata generata da un impegno di Agenda (spunta "Aggiungi anche in Da fare").
   - source 'todo'  : l'impegno in Agenda e' un promemoria di scadenza generato da una riga "Da fare".
   Regole:
   * indipendenti: titolo, note, categoria, priorita', completamento (spuntare "Fatto" non tocca mai l'Agenda);
   * sincronizzati: DATA (agenda.data <-> todo.scadenza) e, dalla Rev. 15, ORARIO (agenda.oraInizio <-> todo.ora_scadenza, facoltativo);
   * eliminare una voce non elimina l'altra (vedi State.remove); l'unica rimozione automatica e' quella del promemoria
     di scadenza (source 'todo') quando dalla riga "Da fare" si toglie la data di scadenza.
   Rev. 15 - orario: da Da fare, con data + ora l'evento in Agenda riceve oraInizio = ora e una fine (durata predefinita 30 min, oppure la durata
   gia' presente nell'evento); senza ora resta un promemoria senza orario; se l'ora viene tolta o cambiata l'evento si aggiorna di conseguenza.
   L'ora si propaga SOLO quando cambia (cosi' salvare una riga per altri motivi non cancella mai l'orario di un impegno).
   Tutte le funzioni lavorano dentro State.transazione: un solo render e un solo salvataggio GitHub.
   Rev. 16: solo versione.
   Ideata e sviluppata dall'Ing. Patrizio Franzoi - Rev. 16 */
(function () {
  'use strict';
  window.App = window.App || {};
  var A = App, U = A.Util, S = A.State;

  var DURATA_DEF = 30; /* minuti: durata predefinita di un promemoria con orario */

  /* ora di fine per un evento che passa a "ora" come inizio: mantiene la durata gia' presente, altrimenti la predefinita */
  function fineDa(ag, ora) {
    var d = ag.oraInizio && ag.oraFine ? U.minuti(ag.oraInizio, ag.oraFine) : 0;
    return U.aggiungiMinuti(ora, d > 0 ? d : DURATA_DEF);
  }

  var L = A.Link = {
    /* Impegno di Agenda appena salvato.
       ag = voce salvata (live), prev = copia dello stato PRIMA della modifica (null se nuovo), creaTodo = spunta del modulo.
       Ritorna true se e' stata creata una nuova riga in "Da fare". */
    dopoAgenda: function (ag, prev, creaTodo) {
      var creato = false;
      S.transazione(function () {
        var t = ag.linked_id ? S.get('todo', ag.linked_id) : null;
        if (t) {
          /* data o ora di inizio cambiate dall'Agenda -> aggiorna scadenza e ora della riga collegata */
          var cambiata = prev && (prev.data !== ag.data || (prev.oraInizio || '') !== (ag.oraInizio || ''));
          if (cambiata && (t.scadenza !== ag.data || (t.ora_scadenza || '') !== (ag.oraInizio || ''))) {
            S.update('todo', t.id, { scadenza: ag.data, ora_scadenza: ag.oraInizio || '' });
          }
        } else if (creaTodo) {
          var nt = S.add('todo', {
            titolo: ag.titolo, cat: ag.cat, sottocategoria: ag.sottocategoria || '', tipo: 'generico', urgenza: 'media',
            scadenza: ag.data, ora_scadenza: ag.oraInizio || '', note: ag.note || '', fatto: false, linked_id: ag.id, source: 'agenda'
          });
          S.update('agenda', ag.id, { linked_id: nt.id, source: 'agenda' });
          creato = true;
        }
      });
      return creato;
    },

    /* Attivita' "Da fare" appena salvata (nuova o modificata); prev = copia prima della modifica (null se nuova).
       Ritorna true se e' stato creato un promemoria in Agenda. */
    dopoTodo: function (t, prev) {
      var creato = false;
      S.transazione(function () {
        var ag = t.linked_id ? S.get('agenda', t.linked_id) : null;
        var ora = t.scadenza ? (t.ora_scadenza || '') : '';
        if (ag) {
          if (t.scadenza) {
            var patch = {};
            /* scadenza cambiata dalla scheda Da fare -> sposta l'evento collegato */
            if (ag.data !== t.scadenza) patch.data = t.scadenza;
            /* ora cambiata (aggiunta, modificata o tolta) -> aggiorna l'inizio dell'evento; senza ora = promemoria senza orario */
            if (!prev || (prev.ora_scadenza || '') !== ora) {
              if ((ag.oraInizio || '') !== ora) { patch.oraInizio = ora; patch.oraFine = ora ? fineDa(ag, ora) : ''; }
            }
            if (Object.keys(patch).length) S.update('agenda', ag.id, patch);
          } else if (ag.source === 'todo') {
            /* data tolta: il promemoria di scadenza generato da "Da fare" non ha piu' senso -> rimosso (State.remove scollega la riga) */
            S.remove('agenda', ag.id);
          } else {
            /* l'impegno nasce in Agenda: resta, i due elementi vengono solo scollegati */
            delete ag.linked_id; delete ag.source;
            delete t.linked_id; delete t.source;
            S._cambiato();
          }
        } else if (t.scadenza) {
          /* nuova scadenza (attivita' nuova o senza data): compare in Agenda, con l'orario se indicato, altrimenti tutto il giorno */
          var na = S.add('agenda', {
            titolo: t.titolo, cat: t.cat, sottocategoria: t.sottocategoria || '', data: t.scadenza,
            oraInizio: ora, oraFine: ora ? U.aggiungiMinuti(ora, DURATA_DEF) : '', luogo: '', note: t.note || '', provvisorio: false, linked_id: t.id, source: 'todo'
          });
          S.update('todo', t.id, { linked_id: na.id, source: 'todo' });
          creato = true;
        }
      });
      return creato;
    },

    /* La riga "Da fare" collegata a un impegno (o null) e lo stato "eseguita" */
    todoDi: function (ag) { return ag && ag.linked_id ? S.get('todo', ag.linked_id) : null; }
  };
})();
