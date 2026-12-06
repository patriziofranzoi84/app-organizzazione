/* app.js - Logica principale, eventi, calcoli, inizializzazione
   Ideata e sviluppata dall'Ing. Patrizio Franzoi - Rev. 01 */
(function () {
  'use strict';
  var A = App, U = A.Util, S = A.State, UI = A.UI, G = A.GH;

  A.view = {
    tab: 'agenda',
    agendaFiltro: 'future', agendaCat: 'tutti', agendaRef: U.oggi(),
    todoCat: 'tutti', todoFatti: false,
    contSub: 'conti', contStato: 'tutti',
    speseMese: U.meseCorrente(),
    oreMese: U.meseCorrente()
  };

  var NOMI = { agenda: 'impegno', todo: 'attività', contabilita: 'voce contabile', spese: 'spesa', ore: 'registrazione ore' };

  /* ---------- Lettura e validazione form ---------- */
  function leggi(coll, form) {
    var f = Object.fromEntries(new FormData(form).entries());
    function t(s) { return (s || '').trim(); }
    switch (coll) {
      case 'agenda':
        if (!t(f.titolo)) return { errore: 'Inserisci il titolo' };
        if (!f.data) return { errore: 'Inserisci la data' };
        return { dati: { titolo: t(f.titolo), cat: f.cat, data: f.data, oraInizio: f.oraInizio || '', oraFine: f.oraFine || '', luogo: t(f.luogo), note: t(f.note) } };
      case 'todo':
        if (!t(f.titolo)) return { errore: 'Inserisci la descrizione' };
        return { dati: { titolo: t(f.titolo), cat: f.cat, tipo: f.tipo, urgenza: f.urgenza, scadenza: f.scadenza || '', note: t(f.note) } };
      case 'contabilita':
        if (!t(f.cliente)) return { errore: 'Inserisci cliente / commessa' };
        return { dati: { cliente: t(f.cliente), descrizione: t(f.descrizione), stato: f.stato, importo: U.parseImporto(f.importo), scadenza: f.scadenza || '', cat: f.cat } };
      case 'spese':
        var imp = U.parseImporto(f.importo);
        if (imp <= 0) return { errore: 'Inserisci un importo' };
        if (!t(f.causale)) return { errore: 'Inserisci la causale' };
        if (!f.data) return { errore: 'Inserisci la data' };
        return { dati: { data: f.data, importo: imp, causale: t(f.causale), cat: f.cat, metodo: f.metodo, commessa: t(f.commessa) } };
      case 'ore':
        if (!f.data || !f.oraInizio || !f.oraFine) return { errore: 'Inserisci data, ora inizio e ora fine' };
        return { dati: { data: f.data, oraInizio: f.oraInizio, oraFine: f.oraFine, minuti: U.minuti(f.oraInizio, f.oraFine), commessa: t(f.commessa), descrizione: t(f.descrizione) } };
    }
    return { errore: 'Tipo non valido' };
  }

  /* ---------- Apertura form (nuovo / modifica / duplica) ---------- */
  function apriForm(coll, id, duplica) {
    var item = id ? S.get(coll, id) : null;
    var base = item ? JSON.parse(JSON.stringify(item)) : null;
    if (duplica && base) {
      delete base.id; delete base.creato;
      if (coll === 'agenda') base.data = U.addDays(base.data, 7);
      if (coll === 'spese' || coll === 'ore') base.data = U.oggi();
      if (coll === 'todo') { base.fatto = false; }
    }
    var modifica = item && !duplica;
    UI.modale({
      titolo: (modifica ? 'Modifica ' : duplica ? 'Duplica ' : 'Nuovo/a ') + NOMI[coll],
      corpo: UI.form(coll, base),
      onSalva: function (body) {
        var r = leggi(coll, body.querySelector('form'));
        if (r.errore) { UI.toast(r.errore); return false; }
        if (modifica) S.update(coll, item.id, r.dati);
        else {
          if (coll === 'todo') r.dati.fatto = false;
          S.add(coll, r.dati);
        }
        UI.toast(modifica ? 'Modifica salvata' : 'Aggiunto');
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
  function righeGiorno(iso) {
    return S.lista('agenda').filter(function (x) { return x.data === iso; })
      .sort(function (a, b) { return (a.oraInizio || '') < (b.oraInizio || '') ? -1 : 1; })
      .map(function (x) {
        var m = U.minuti(x.oraInizio, x.oraFine);
        var ora = x.oraInizio ? x.oraInizio + (x.oraFine ? '–' + x.oraFine : '') : 'tutto il giorno';
        return '• ' + ora + (m != null ? ' (' + U.fmtDurata(m) + ')' : '') + ' – ' + x.titolo +
          ' [' + A.catById(x.cat).nome + ']' + (x.luogo ? ' – 📍 ' + x.luogo : '') + (x.note ? '\n   ' + x.note : '');
      });
  }
  function testoGiorno(iso) {
    var r = righeGiorno(iso);
    var t = '📅 ' + cap(U.fmtData(iso, true)) + '\n';
    return t + (r.length ? r.join('\n') : 'Nessun impegno.');
  }
  function testoSettimana(iso) {
    var w = U.settimana(iso);
    var t = '🗓️ Settimana dal ' + U.fmtDataBreve(w.dal) + ' al ' + U.fmtDataBreve(w.al) + '\n';
    var vuota = true;
    for (var i = 0; i < 7; i++) {
      var d = U.addDays(w.dal, i), r = righeGiorno(d);
      if (r.length) { vuota = false; t += '\n📅 ' + cap(U.fmtData(d, true)) + '\n' + r.join('\n') + '\n'; }
    }
    return vuota ? t + '\nNessun impegno in settimana.' : t.trim();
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
      case 'agenda-filtro': v.agendaFiltro = val; UI.render(); break;
      case 'agenda-cat': v.agendaCat = val; UI.render(); break;
      case 'todo-cat': v.todoCat = val; UI.render(); break;
      case 'todo-mostra-fatti': v.todoFatti = !v.todoFatti; UI.render(); break;
      case 'conti-sub': v.contSub = val; window.scrollTo(0, 0); UI.render(); break;
      case 'conti-stato': v.contStato = val; UI.render(); break;
      case 'edit': apriForm(coll, id, false); break;
      case 'dup': apriForm(coll, id, true); break;
      case 'del': elimina(coll, id); break;
      case 'todo-toggle':
        var x = S.get('todo', id);
        S.update('todo', id, { fatto: !x.fatto, completatoIl: x.fatto ? '' : new Date().toISOString() });
        break;
      case 'share-giorno': UI.modaleCondividi('Impegni del giorno', testoGiorno(v.agendaRef)); break;
      case 'share-settimana': UI.modaleCondividi('Impegni della settimana', testoSettimana(v.agendaRef)); break;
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
    if (coll) apriForm(coll);
  });

  /* Campi filtro (data / mese) */
  document.addEventListener('change', function (ev) {
    var t = ev.target, v = A.view;
    if (t.id === 'agenda-ref') { v.agendaRef = t.value || U.oggi(); }
    else if (t.id === 'spese-mese') { v.speseMese = t.value || U.meseCorrente(); UI.render(); }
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
