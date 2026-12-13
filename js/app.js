/* app.js - Logica principale, eventi, calcoli, inizializzazione
   Rev. 13: collegamento Agenda <-> Da fare (js/collega.js) e filtro "Mostra trascorsi" salvato nel localStorage del dispositivo.
   Rev. 15: orario di scadenza facoltativo in Da fare (ora_scadenza), sincronizzato con l'ora di inizio dell'evento collegato.
   Rev. 16: solo versione (scorrimento a rimbalzo in js/scorri.js).
   Ideata e sviluppata dall'Ing. Patrizio Franzoi - Rev. 16 */
(function () {
  'use strict';
  var A = App, U = A.Util, S = A.State, UI = A.UI, G = A.GH;

  /* Rev. 13: preferenza "Mostra trascorsi" (Agenda), per dispositivo: solo localStorage, NON nel JSON su GitHub. Predefinito: nascosti. */
  var LS_PASSATI = 'app_agenda_trascorsi';
  function leggiPassati() { try { return localStorage.getItem(LS_PASSATI) === '1'; } catch (er) { return false; } }
  function salvaPassati(v) { try { localStorage.setItem(LS_PASSATI, v ? '1' : '0'); } catch (er) { /* quota / privacy */ } }

  A.view = {
    tab: 'agenda',
    agendaVista: 'mese', agendaGiorno: U.oggi(), agendaPassati: leggiPassati(), agendaCat: 'tutti', agendaSub: [], /* Rev. 12: agendaSub = sottocategorie di Lavoro selezionate (multi-selezione, [] = tutte) */ /* all'apertura l'Agenda mostra il MESE (oggi selezionato) */
    todoCat: 'tutti', todoSub: 'tutti', todoFatti: false, todoVista: 'lista', /* Rev. 10: Da fare apre su "Lista (Scadenza)"; Rev. 11: todoSub = sotto-filtro di Lavoro */
    contSub: 'spese', contStato: 'tutti', /* Rev. 10: Conti apre su "Spese fatte" */
    speseMese: U.meseCorrente(),
    oreMese: U.meseCorrente()
  };

  var NOMI = { agenda: 'impegno', todo: 'attività', contabilita: 'voce contabile', spese: 'spesa', ore: 'registrazione ore' };

  /* ---------- Lettura e validazione form ---------- */
  /* Rev. 11: la sottocategoria vale solo per la categoria Lavoro */
  function sub(f) { return f.cat === 'lavoro' ? (f.sottocategoria || '') : ''; }
  function leggi(coll, form) {
    var f = Object.fromEntries(new FormData(form).entries());
    function t(s) { return (s || '').trim(); }
    switch (coll) {
      case 'agenda':
        if (!t(f.titolo)) return { errore: 'Inserisci il titolo' };
        if (!f.data) return { errore: 'Inserisci la data' };
        /* Rev. 13: creaTodo = spunta "Aggiungi anche in Da fare" (non e' un campo dell'impegno: i campi linked_id/source restano quelli gia' salvati) */
        return { dati: { titolo: t(f.titolo), cat: f.cat, sottocategoria: sub(f), data: f.data, oraInizio: f.oraInizio || '', oraFine: f.oraFine || '', luogo: t(f.luogo), note: t(f.note), provvisorio: f.provvisorio === '1' }, creaTodo: f.creaTodo === '1' };
      case 'todo':
        if (!t(f.titolo)) return { errore: 'Inserisci la descrizione' };
        return { dati: { titolo: t(f.titolo), cat: f.cat, sottocategoria: sub(f), tipo: f.tipo, urgenza: f.urgenza, scadenza: f.scadenza || '', ora_scadenza: f.scadenza ? (f.ora_scadenza || '') : '', note: t(f.note) } }; /* Rev. 15: l'ora ha senso solo con una data */
      case 'contabilita':
        if (!t(f.cliente)) return { errore: 'Inserisci cliente / commessa' };
        return { dati: { cliente: t(f.cliente), descrizione: t(f.descrizione), stato: f.stato, importo: U.parseImporto(f.importo), scadenza: f.scadenza || '', cat: f.cat, sottocategoria: sub(f) } };
      case 'spese':
        var imp = U.parseImporto(f.importo);
        if (imp <= 0) return { errore: 'Inserisci un importo' };
        if (!t(f.causale)) return { errore: 'Inserisci la causale' };
        if (!f.data) return { errore: 'Inserisci la data' };
        return { dati: { data: f.data, importo: imp, causale: t(f.causale), cat: f.cat, sottocategoria: sub(f), metodo: f.metodo, commessa: t(f.commessa) } };
      case 'ore':
        if (!f.data || !f.oraInizio || !f.oraFine) return { errore: 'Inserisci data, ora inizio e ora fine' };
        return { dati: { data: f.data, oraInizio: f.oraInizio, oraFine: f.oraFine, minuti: U.minuti(f.oraInizio, f.oraFine), commessa: t(f.commessa), descrizione: t(f.descrizione) } };
    }
    return { errore: 'Tipo non valido' };
  }

  /* ---------- Apertura form (nuovo / modifica / duplica) ---------- */
  /* prefill: valori iniziali per un nuovo elemento (es. {data:'2026-12-07'}) */
  function apriForm(coll, id, duplica, prefill) {
    var item = id ? S.get(coll, id) : null;
    var base = item ? JSON.parse(JSON.stringify(item)) : (prefill || null);
    if (duplica && base) {
      delete base.id; delete base.creato;
      delete base.linked_id; delete base.source; /* Rev. 13: la copia NON eredita il collegamento (una nuova scadenza genera un nuovo promemoria) */
      /* Rev. 09: Duplica impegno propone il giorno SUCCESSIVO (+1); U.addDays usa Date locale, quindi 2026-12-31 -> 2027-01-01 senza slittamenti UTC */
      if (coll === 'agenda') base.data = U.addDays(base.data, 1);
      if (coll === 'spese' || coll === 'ore') base.data = U.oggi();
      if (coll === 'todo') { base.fatto = false; }
    }
    var modifica = item && !duplica;
    UI.modale({
      compatta: coll === 'agenda', /* Rev. 03: modulo appuntamento compatto */
      titolo: (modifica ? 'Modifica ' : duplica ? 'Duplica ' : 'Nuovo/a ') + NOMI[coll],
      corpo: UI.form(coll, base),
      onSalva: function (body) {
        var r = leggi(coll, body.querySelector('form'));
        if (r.errore) { UI.toast(r.errore); return false; }
        /* Rev. 13: salvataggio + collegamento Agenda <-> Da fare in un'unica transazione (un render, un salvataggio GitHub) */
        var extra = '';
        S.transazione(function () {
          var prev = modifica ? JSON.parse(JSON.stringify(item)) : null, salvato;
          if (modifica) salvato = S.update(coll, item.id, r.dati);
          else {
            if (coll === 'todo') r.dati.fatto = false;
            salvato = S.add(coll, r.dati);
          }
          if (coll === 'agenda' && A.Link.dopoAgenda(salvato, prev, r.creaTodo)) extra = ' · aggiunto anche in Da fare';
          else if (coll === 'todo' && A.Link.dopoTodo(salvato, prev)) extra = ' · scadenza aggiunta in Agenda';
        });
        UI.toast((modifica ? 'Modifica salvata' : 'Aggiunto') + extra);
      },
      onElimina: modifica ? function () { elimina(coll, id); } : null
    });
  }

  function elimina(coll, id) {
    UI.conferma('Eliminare definitivamente questo elemento?', function () {
      S.remove(coll, id); UI.toast('Eliminato');
    }, '🗑 Elimina');
  }

  /* ---------- Condivisione agenda ---------- */
  function righeGiorno(iso, cat) {
    return S.lista('agenda').filter(function (x) { return x.data === iso && (!cat || cat === 'tutti' || x.cat === cat); })
      .sort(function (a, b) { return (a.oraInizio || '') < (b.oraInizio || '') ? -1 : 1; })
      .map(function (x) {
        var m = U.minuti(x.oraInizio, x.oraFine);
        var ora = x.oraInizio ? x.oraInizio + (x.oraFine ? '–' + x.oraFine : '') : 'tutto il giorno';
        return '• ' + ora + (m != null ? ' (' + U.fmtDurata(m) + ')' : '') + ' – ' + x.titolo +
          ' [' + A.etichettaCat(x.cat, x.sottocategoria) + ']' + (x.provvisorio ? ' ⏳ DA CONFERMARE' : '') + (x.luogo ? ' – 📍 ' + x.luogo : '') + (x.note ? '\n   ' + x.note : '');
      });
  }
  /* Periodo -> [dal, al] */
  function intervalloPeriodo(p, dal, al) {
    var o = U.oggi(), w;
    switch (p) {
      case 'oggi': return [o, o];
      case 'domani': var d = U.addDays(o, 1); return [d, d];
      case 'settimana': w = U.settimana(o); return [w.dal, w.al];
      case 'prossima': w = U.settimana(U.addDays(o, 7)); return [w.dal, w.al];
      default:
        dal = dal || o; al = al || dal;
        return al < dal ? [al, dal] : [dal, al];
    }
  }
  /* Testo da condividere: un giorno solo oppure un intervallo (max 62 giorni) */
  function testoAgenda(p, dal, al, cat) {
    var r = intervalloPeriodo(p, dal, al), a = r[0], b = r[1];
    var catTxt = cat && cat !== 'tutti' ? ' – ' + A.catById(cat).nome : '';
    if (a === b) {
      var righe = righeGiorno(a, cat);
      return '📅 ' + cap(U.fmtData(a, true)) + catTxt + '\n' + (righe.length ? righe.join('\n') : 'Nessun impegno.');
    }
    var t = '🗓️ Impegni dal ' + U.fmtDataBreve(a) + ' al ' + U.fmtDataBreve(b) + catTxt + '\n';
    var vuota = true;
    for (var d = a, n = 0; d <= b && n < 62; d = U.addDays(d, 1), n++) {
      var rr = righeGiorno(d, cat);
      if (rr.length) { vuota = false; t += '\n📅 ' + cap(U.fmtData(d, true)) + '\n' + rr.join('\n') + '\n'; }
    }
    return vuota ? t + '\nNessun impegno nel periodo.' : t.trim();
  }

  /* Navigazione agenda: settimana ±7 giorni, mese ±1.
     Rev. 04: dopo lo spostamento si seleziona oggi (se nel periodo mostrato) altrimenti il primo giorno del periodo */
  function spostaAgenda(dir) {
    var v = A.view, o = U.oggi();
    if (A.Scorri) A.Scorri.pulisciGiorni(); /* Rev. 15 */
    if (v.agendaVista === 'settimana') {
      var w = U.settimana(U.addDays(v.agendaGiorno, dir * 7));
      v.agendaGiorno = (w.dal <= o && o <= w.al) ? o : w.dal;
    }
    else if (v.agendaVista === 'mese') {
      var p = v.agendaGiorno.split('-');
      var ym = U.isoDa(new Date(+p[0], +p[1] - 1 + dir, 1)).slice(0, 7);
      v.agendaGiorno = ym === U.meseCorrente() ? U.oggi() : ym + '-01';
    }
    UI.render();
  }
  var tDettaglio = null, ultimoClic = { d: null, t: 0 }; /* Rev. 15 */
  /* Rev. 04: dopo la selezione di un giorno, se il dettaglio resta sotto il bordo visibile lo porta in vista */
  function mostraDettaglioGiorno() {
    var d = document.getElementById('ag-dettaglio');
    if (!d) return;
    /* Rev. 06: l'altezza della tab bar scala con lo zoom testo, quindi si legge dal DOM */
    var tb = document.getElementById('tabbar');
    var limite = window.innerHeight - (tb ? tb.offsetHeight : 58) - 110; /* tab bar + testata dettaglio */
    var top = d.getBoundingClientRect().top;
    if (top > limite) window.scrollBy({ top: top - limite, behavior: 'smooth' });
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  /* ---------- Export ore ---------- */
  function testoOre() {
    var l = UI.oreDelMese().slice().reverse(), tot = 0, giorni = {};
    var t = 'ORE ING. MASSIGNAN – ' + U.fmtMese(A.view.oreMese) + '\n\n';
    l.forEach(function (x) {
      tot += x.minuti || 0; giorni[x.data] = 1;
      t += U.fmtDataBreve(x.data) + '  ' + x.oraInizio + '–' + x.oraFine + '  ' + U.fmtOre(x.minuti) + '  ' +
        (x.commessa || '-') + (x.descrizione ? ' – ' + x.descrizione : '') + '\n';
    });
    return t + '\nTOTALE: ' + U.fmtOre(tot) + ' (' + Object.keys(giorni).length + ' giorni)';
  }
  function csvOre() {
    var l = UI.oreDelMese().slice().reverse(), tot = 0;
    var righe = [['Data', 'Inizio', 'Fine', 'Ore', 'Commessa', 'Descrizione']];
    l.forEach(function (x) {
      tot += x.minuti || 0;
      righe.push([U.fmtDataBreve(x.data), x.oraInizio, x.oraFine, ((x.minuti || 0) / 60).toFixed(2).replace('.', ','), x.commessa, x.descrizione]);
    });
    righe.push(['TOTALE', '', '', (tot / 60).toFixed(2).replace('.', ','), '', '']);
    return U.csv(righe);
  }

  /* ---------- GitHub: azioni ---------- */
  function leggiCfgGH() {
    function v(id) { return document.getElementById(id).value; }
    G.salvaCfg({
      owner: v('gh-owner'), repo: v('gh-repo'), branch: v('gh-branch'), path: v('gh-path'), token: v('gh-token'),
      autoSync: document.getElementById('gh-auto').checked,
      scaricaAvvio: document.getElementById('gh-avvio').checked
    });
  }
  function ghScarica() {
    if (!G.configurato()) { UI.toast('Configura prima GitHub'); return; }
    function vai() {
      G.scarica().then(function (r) {
        if (r.trovato) { S.sostituisci(r.db, true); UI.toast('Dati scaricati da GitHub'); }
        else UI.toast('File non presente su GitHub: salva per crearlo');
      }).catch(function (er) { UI.toast(er.message || 'Errore'); });
    }
    if (S.isDirty()) UI.conferma('Hai modifiche locali non ancora salvate su GitHub: scaricando verranno sovrascritte. Continuare?', vai, 'Scarica e sovrascrivi');
    else vai();
  }
  function ghSalva() {
    if (!G.configurato()) { UI.toast('Configura prima GitHub'); return; }
    clearTimeout(G._t);
    G.salva().then(function (r) {
      if (r === 'conflitto') {
        UI.conferma('Su GitHub esiste una versione diversa del file. Sovrascriverla con i dati di questo dispositivo?', function () {
          G.salva({ forza: true }).then(function () { UI.toast('Salvato su GitHub'); }).catch(function (er) { UI.toast(er.message); });
        }, 'Sovrascrivi');
      } else UI.toast('Salvato su GitHub');
    }).catch(function (er) { UI.toast(er.message || 'Errore'); });
  }

  /* ---------- Gestione click ---------- */
  document.addEventListener('click', function (ev) {
    var el = ev.target.closest('[data-action]');
    if (!el) return;
    var v = A.view, a = el.dataset.action, val = el.dataset.val, id = el.dataset.id, coll = el.dataset.coll;
    switch (a) {
      case 'tab': v.tab = el.dataset.tab; window.scrollTo(0, 0); UI.render(); break;
      case 'agenda-vista':
        v.agendaVista = val;
        if (A.Scorri) A.Scorri.pulisciGiorni(); /* Rev. 15 */
        if (val !== 'elenco') v.agendaGiorno = U.oggi(); /* Rev. 04: all'apertura si seleziona oggi */
        UI.render(); break;
      case 'agenda-passati': v.agendaPassati = !v.agendaPassati; salvaPassati(v.agendaPassati); UI.render(); break; /* Rev. 13: casella "Mostra trascorsi", ricordata sul dispositivo */
      case 'ag-giorno':
        /* Rev. 15: il 1° clic ridisegna la casella, quindi il browser puo' non generare "dblclick": il doppio clic si riconosce qui
           (2° clic sullo STESSO giorno). Doppio = avvia lo scorrimento; singolo = seleziona e, se scorreva, torna statico. */
        var doppio = val === ultimoClic.d && (ev.detail >= 2 || ev.timeStamp - ultimoClic.t < 450);
        ultimoClic = { d: val, t: ev.timeStamp };
        v.agendaGiorno = val;
        if (A.Scorri) { if (doppio) A.Scorri.avviaGiorno(val); else A.Scorri.clickGiorno(val); }
        UI.render();
        /* lo spostamento verso il dettaglio e' ritardato: al 2° clic la casella deve restare sotto il dito / puntatore */
        clearTimeout(tDettaglio);
        if (!doppio) tDettaglio = setTimeout(mostraDettaglioGiorno, 400);
        break;
      case 'ag-oggi': v.agendaGiorno = U.oggi(); UI.render(); break;
      case 'ag-prev': spostaAgenda(-1); break;
      case 'ag-next': spostaAgenda(1); break;
      case 'agenda-aggiungi': apriForm('agenda', null, false, { data: val }); break;
      case 'agenda-cat': if (val !== v.agendaCat) v.agendaSub = []; v.agendaCat = val; UI.render(); break; /* cambiando categoria la fascia sottocategorie si richiude e si azzera */
      case 'agenda-sub': /* Rev. 12: multi-selezione: tocco = attiva/disattiva; "Tutte" = nessuna selezionata */
        if (val === 'tutti') v.agendaSub = [];
        else {
          var k = v.agendaSub.indexOf(val);
          if (k >= 0) v.agendaSub.splice(k, 1); else v.agendaSub.push(val);
        }
        UI.render(); break;
      case 'todo-cat': v.todoCat = val; v.todoSub = 'tutti'; UI.render(); break;
      case 'todo-sub': v.todoSub = val; UI.render(); break; /* Rev. 11: sotto-filtro di Lavoro */
      case 'todo-mostra-fatti': v.todoFatti = !v.todoFatti; UI.render(); break;
      /* Rev. 10: doppia vista (il trascinamento e' in js/todo.js; Rev. 11: frecce ▲ ▼ rimosse) */
      case 'todo-vista': v.todoVista = val; UI.render(); break;
      case 'conti-sub': v.contSub = val; window.scrollTo(0, 0); UI.render(); break;
      case 'conti-stato': v.contStato = val; UI.render(); break;
      case 'edit': apriForm(coll, id, false); break;
      case 'dup': apriForm(coll, id, true); break;
      case 'del': elimina(coll, id); break;
      case 'todo-toggle':
        var x = S.get('todo', id);
        /* Rev. 10: una attivita' riaperta va in fondo alla priorita'; quella completata esce dalla numerazione */
        S.update('todo', id, { fatto: !x.fatto, completatoIl: x.fatto ? '' : new Date().toISOString(), ordine: 1e9 });
        break;
      case 'share-apri': UI.modaleShare(testoAgenda); break;
      /* Rev. 06: zoom testo (per dispositivo): scelta diretta dal pulsante oppure A- / A+ */
      case 'font-scala': A.Scala.imposta(parseInt(val, 10)); UI.aggiornaScala(); break;
      case 'font-step': A.Scala.step(parseInt(val, 10)); UI.aggiornaScala(); break;
      case 'ore-export-txt': UI.modaleCondividi('Riepilogo ore ' + U.fmtMese(v.oreMese), testoOre()); break;
      case 'ore-export-csv':
        U.scarica('ore_massignan_' + v.oreMese + '.csv', csvOre(), 'text/csv;charset=utf-8');
        UI.toast('CSV esportato');
        break;
      case 'gh-salva-cfg': leggiCfgGH(); UI.toast('Configurazione salvata'); break;
      case 'gh-scarica': leggiCfgGH(); ghScarica(); break;
      case 'gh-salva': leggiCfgGH(); ghSalva(); break;
      case 'bk-scarica':
        U.scarica('backup_org_' + U.oggi() + '.json', S.esportaJSON(), 'application/json');
        UI.toast('Backup scaricato');
        break;
      case 'bk-copia':
        U.copia(S.esportaJSON()).then(function () { UI.toast('JSON copiato negli appunti'); }, function () { UI.toast('Copia non riuscita'); });
        break;
      case 'bk-ripristina': document.getElementById('file-restore').click(); break;
    }
  });

  /* FAB: aggiunge nella scheda corrente */
  document.getElementById('fab').addEventListener('click', function () {
    var v = A.view;
    var coll = { agenda: 'agenda', todo: 'todo', conti: v.contSub === 'conti' ? 'contabilita' : 'spese', ore: 'ore' }[v.tab];
    var prefill = (coll === 'agenda' && v.agendaVista !== 'elenco') ? { data: v.agendaGiorno } : null;
    if (coll) apriForm(coll, null, false, prefill);
  });

  /* Campi filtro (data / mese) */
  document.addEventListener('change', function (ev) {
    var t = ev.target, v = A.view;
    if (t.id === 'spese-mese') { v.speseMese = t.value || U.meseCorrente(); UI.render(); }
    else if (t.id === 'ore-mese') { v.oreMese = t.value || U.meseCorrente(); UI.render(); }
    else if (t.id === 'file-restore') {
      var file = t.files && t.files[0];
      if (!file) return;
      var rd = new FileReader();
      rd.onload = function () {
        UI.conferma('Il ripristino sostituirà tutti i dati attuali con quelli del file "' + file.name + '". Continuare?', function () {
          try { S.importaJSON(rd.result); UI.toast('Dati ripristinati'); } catch (er) { UI.toast(er.message || 'File non valido'); }
        }, 'Ripristina');
      };
      rd.readAsText(file);
      t.value = '';
    }
  });

  /* Input veloce stile POS: si digitano le cifre, i centesimi si compilano da soli */
  document.addEventListener('input', function (ev) {
    var t = ev.target;
    if (!t.classList || !t.classList.contains('pos-input')) return;
    var cifre = t.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 10);
    t.value = cifre ? U.fmtCentesimi(parseInt(cifre, 10)) : '';
  });

  /* Salvataggio spesa dal modulo rapido */
  document.addEventListener('submit', function (ev) {
    if (ev.target.id !== 'form-spesa-rapida') return;
    ev.preventDefault();
    var r = leggi('spese', ev.target);
    if (r.errore) { UI.toast(r.errore); return; }
    S.add('spese', r.dati);
    UI.toast('Spesa salvata: ' + U.fmtEuro(r.dati.importo));
  });

  /* ---------- Inizializzazione ---------- */
  function init() {
    var tg = window.Telegram && Telegram.WebApp;
    if (tg) {
      try {
        tg.ready(); tg.expand();
        if (tg.initData) document.documentElement.classList.add('in-tg');
      } catch (er) { /* versione vecchia */ }
    }

    S.init();
    G.carica();
    G.onStato = UI.aggiornaSync;
    S.subscribe(function (tipo) {
      UI.render();
      if (tipo === 'change') G.programma();
    });
    UI.render();

    if (G.configurato()) {
      if (S.isDirty()) {
        G.programma();
      } else if (G.cfg.scaricaAvvio) {
        G.scarica().then(function (r) {
          if (r.trovato) S.sostituisci(r.db, true);
        }).catch(function () { /* stato già mostrato nel pill */ });
      }
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
