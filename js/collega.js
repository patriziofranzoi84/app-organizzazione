/* collega.js - Collegamento bidirezionale Agenda <-> Da fare (Rev. 13)
   Modello dati: ogni coppia ha i campi  linked_id  (id dell'altra voce)  e  source  (origine del collegamento: 'agenda' | 'todo')
   su ENTRAMBE le voci; vengono salvati nel JSON (data/db_iniziale.json / GitHub) come tutti gli altri campi.
   - source 'agenda': la riga "Da fare" e' stata generata da un impegno di Agenda (spunta "Aggiungi anche in Da fare").
   - source 'todo'  : l'impegno in Agenda e' un promemoria di SCADENZA generato da una riga "Da fare".
   Regole:
   * indipendenti: titolo, note, categoria, priorita', orario, completamento (spuntare "Fatto" non tocca mai l'Agenda);
   * sincronizzate: SOLO la data (agenda.data <-> todo.scadenza);
   * eliminare una voce non elimina l'altra (vedi State.remove); l'unica rimozione automatica e' quella del promemoria
     di scadenza (source 'todo') quando dalla riga "Da fare" si toglie la data di scadenza.
   Tutte le funzioni lavorano dentro State.transazione: un solo render e un solo salvataggio GitHub.
   Ideata e sviluppata dall'Ing. Patrizio Franzoi - Rev. 14 */
(function () {
  'use strict';
  window.App = window.App || {};
  var A = App, S = A.State;

  var L = A.Link = {
    /* Impegno di Agenda appena salvato.
       ag = voce salvata (live), prev = copia dello stato PRIMA della modifica (null se nuovo), creaTodo = spunta del modulo.
       Ritorna true se e' stata creata una nuova riga in "Da fare". */
    dopoAgenda: function (ag, prev, creaTodo) {
      var creato = false;
      S.transazione(function () {
        var t = ag.linked_id ? S.get('todo', ag.linked_id) : null;
        if (t) {
          /* data cambiata dall'Agenda -> aggiorna la scadenza della riga collegata */
          if (prev && prev.data !== ag.data && t.scadenza !== ag.data) S.update('todo', t.id, { scadenza: ag.data });
        } else if (creaTodo) {
          var nt = S.add('todo', {
            titolo: ag.titolo, cat: ag.cat, sottocategoria: ag.sottocategoria || '', tipo: 'generico', urgenza: 'media',
            scadenza: ag.data, note: ag.note || '', fatto: false, linked_id: ag.id, source: 'agenda'
          });
          S.update('agenda', ag.id, { linked_id: nt.id, source: 'agenda' });
          creato = true;
        }
      });
      return creato;
    },

    /* Attivita' "Da fare" appena salvata (nuova o modificata).
       Ritorna true se e' stato creato un promemoria in Agenda. */
    dopoTodo: function (t) {
      var creato = false;
      S.transazione(function () {
        var ag = t.linked_id ? S.get('agenda', t.linked_id) : null;
        if (ag) {
          if (t.scadenza) {
            /* scadenza cambiata dalla scheda Da fare -> sposta l'evento collegato */
            if (ag.data !== t.scadenza) S.update('agenda', ag.id, { data: t.scadenza });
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
          /* nuova scadenza (attivita' nuova o senza data): compare in Agenda, tutto il giorno */
          var na = S.add('agenda', {
            titolo: t.titolo, cat: t.cat, sottocategoria: t.sottocategoria || '', data: t.scadenza,
            oraInizio: '', oraFine: '', luogo: '', note: t.note || '', provvisorio: false, linked_id: t.id, source: 'todo'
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
