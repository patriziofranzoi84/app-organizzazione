/* ui.js - Rendering delle viste, form, modali, filtri
   Rev. 13: spunta "Aggiungi anche in Da fare" / stato "Collegato a Da fare" nel modulo appuntamento.
   Rev. 14: 9 sottocategorie di Lavoro (nuova "Scadenze"); nota di versione.
   Rev. 15: campo "Ora (opz.)" accanto alla scadenza nel modulo Da fare.
   Rev. 16: nota di versione (scorrimento a rimbalzo nelle caselle giorno di Settimana e Mese).
   Ideata e sviluppata dall'Ing. Patrizio Franzoi - Rev. 16 */
(function () {
  'use strict';
  window.App = window.App || {};
  var A = App, U = A.Util, S = A.State, e = U.esc;

  var UI = A.UI = {};

  var TITOLI = {
    agenda: 'Agenda',
    todo: 'Cose da fare',
    conti: 'Contabilità & Spese',
    ore: 'Ore Ing. Massignan',
    impostazioni: 'Impostazioni & Sync'
  };

  /* ---------- Elementi base ---------- */
  /* Rev. 12: colore badge = colore sottocategoria (Lavoro + sottocategoria) altrimenti colore categoria, via App.stile() */
  UI.badge = function (catId, subId) {
    var s = A.stile(catId, subId);
    return '<span class="badge' + (s.chiaro ? ' amber' : '') + '" style="--c:' + s.colore + '">' + s.icona + ' ' + e(s.nome) + '</span>';
  };
  /* Rev. 11: badge compatto per le card "Da fare" (una riga, testo che si accorcia con ...) */
  UI.badgeSm = function (catId, subId) {
    var s = A.stile(catId, subId);
    return '<span class="badge sm' + (s.chiaro ? ' amber' : '') + '" style="--c:' + s.colore + '" title="' + e(s.nome) + '">' + e(s.nome) + '</span>';
  };

  UI.chip = function (azione, attrs, testo, attivo, colore, amber) {
    return '<button class="chip' + (attivo ? ' active' : '') + (amber ? ' amber' : '') + '" data-action="' + azione + '" ' + attrs +
      (colore ? ' style="--c:' + colore + '"' : '') + '>' + testo + '</button>';
  };

  UI.chipsCategorie = function (azione, corrente, soloFiltri) {
    var h = '<div class="chips cat-chips">' + UI.chip(azione, 'data-val="tutti"', 'Tutti', corrente === 'tutti');
    var ids = soloFiltri ? A.FILTRI_TODO.filter(function (i) { return i !== 'tutti'; }) : A.CATEGORIE.map(function (c) { return c.id; });
    ids.forEach(function (id) {
      var c = A.catById(id);
      /* Rev. 05: solo il nome (il colore e' nel bordino) per stare su max 2 righe */
      h += UI.chip(azione, 'data-val="' + c.id + '"', e(c.nome), corrente === c.id, c.colore, !!c.chiaro);
    });
    return h + '</div>';
  };

  /* Rev. 12: chip delle 8 sottocategorie di Lavoro, ognuna col proprio colore, in griglia compatta (stessa dei filtri categoria).
     selez = array degli id attivi ([] = "Tutte"). Agenda: multi-selezione; Da fare: un solo valore. */
  UI.chipsSub = function (azione, selez) {
    var h = '<div class="chips cat-chips sub-chips">' + UI.chip(azione, 'data-val="tutti"', 'Tutte', !selez.length, '#2563eb');
    A.SOTTOCAT_LAVORO.forEach(function (s) {
      h += UI.chip(azione, 'data-val="' + s.id + '"', e(s.nome), selez.indexOf(s.id) >= 0, s.colore, !!s.chiaro);
    });
    return h + '</div>';
  };

  UI.azioniCard = function (coll, id, extra) {
    return '<div class="card-actions">' + (extra || '') +
      '<button class="btn small" data-action="edit" data-coll="' + coll + '" data-id="' + id + '">✏️ Modifica</button>' +
      '<button class="btn small" data-action="dup" data-coll="' + coll + '" data-id="' + id + '">⧉ Duplica</button>' +
      '<button class="btn small danger" data-action="del" data-coll="' + coll + '" data-id="' + id + '">🗑 Elimina</button></div>';
  };

  UI.toast = function (msg) {
    var t = document.getElementById('toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(UI._tt);
    UI._tt = setTimeout(function () { t.classList.remove('show'); }, 2600);
  };

  /* ---------- Modale (bottom sheet) ---------- */
  UI.chiudiModale = function () {
    document.getElementById('modal-root').innerHTML = '';
  };

  /* opz: {titolo, corpo, salvaLabel, onSalva(root)->false per non chiudere, onElimina, extra:[{label,fn,cls}]} */
  UI.modale = function (opz) {
    var root = document.getElementById('modal-root');
    var haExtra = (opz.extra || []).length > 0;
    var h = '<div class="overlay" id="ovl"><div class="sheet' + (opz.compatta ? ' compact' : '') + '"><h2>' + e(opz.titolo || '') + '</h2>' +
      '<div id="modal-body">' + (opz.corpo || '') + '</div>';
    if (haExtra) {
      /* modali con molti pulsanti (condivisione): riga a capo automatico */
      h += '<div class="btn-row" id="modal-btns">';
      if (opz.onSalva) h += '<button class="btn primary" id="m-salva">' + e(opz.salvaLabel || 'Salva') + '</button>';
      opz.extra.forEach(function (x, i) {
        h += '<button class="btn ' + (x.cls || '') + '" data-extra="' + i + '">' + x.label + '</button>';
      });
      if (opz.onElimina) h += '<button class="btn danger" id="m-elimina">🗑 Elimina</button>';
      h += '<button class="btn" id="m-chiudi">' + (opz.chiudiLabel || 'Annulla') + '</button></div>';
    } else {
      /* Rev. 03: barra pulsanti - ANNULLA (✕ rosso) a sinistra, SALVA a destra, eventuale 🗑 al centro */
      h += '<div class="btn-bar" id="modal-btns">' +
        '<button type="button" class="btn cancel" id="m-chiudi">' + (opz.chiudiLabel || '<span class="x">✕</span> Annulla') + '</button>' +
        (opz.onElimina ? '<button type="button" class="btn danger icon" id="m-elimina" aria-label="Elimina" title="Elimina">🗑</button>' : '') +
        (opz.onSalva ? '<button type="button" class="btn primary" id="m-salva">' + e(opz.salvaLabel || 'Salva') + '</button>' : '') +
        '</div>';
    }
    h += '</div></div>';
    root.innerHTML = h;

    var body = document.getElementById('modal-body');
    document.getElementById('m-chiudi').onclick = UI.chiudiModale;
    document.getElementById('ovl').addEventListener('mousedown', function (ev) {
      if (ev.target.id === 'ovl') UI.chiudiModale();
    });
    var form = body.querySelector('form');
    if (form) form.addEventListener('submit', function (ev) { ev.preventDefault(); salva(); });
    function salva() {
      if (!opz.onSalva) return;
      if (opz.onSalva(body) !== false) UI.chiudiModale();
    }
    if (opz.onSalva) document.getElementById('m-salva').onclick = salva;
    if (opz.onElimina) document.getElementById('m-elimina').onclick = function () { UI.chiudiModale(); opz.onElimina(); };
    (opz.extra || []).forEach(function (x, i) {
      root.querySelector('[data-extra="' + i + '"]').onclick = function () { x.fn(body); };
    });
    /* eventuale calcolo durata live (ore) / calcolo bidirezionale (agenda) / note auto-espandibili */
    UI.aggiornaDurata(body);
    UI.initFormAgenda(body);
    UI.autoGrowTutti(body);
  };

  UI.conferma = function (messaggio, onSi, labelSi) {
    UI.modale({
      titolo: 'Conferma', corpo: '<p>' + e(messaggio) + '</p>', salvaLabel: labelSi || 'Conferma',
      onSalva: function () { setTimeout(onSi, 0); return true; }
    });
  };

  /* Apre un link esterno (dentro Telegram usa le API native) */
  function apriLink(url, telegram) {
    var tg = window.Telegram && Telegram.WebApp;
    if (tg && tg.initData) {
      if (telegram && tg.openTelegramLink) return tg.openTelegramLink(url);
      if (tg.openLink) return tg.openLink(url);
    }
    window.open(url, '_blank');
  }

  /* Pulsanti di condivisione comuni; getTesto() ritorna il testo corrente */
  UI.extraShare = function (getTesto) {
    function esito(ok) { UI.toast(ok ? 'Testo copiato negli appunti' : 'Copia non riuscita'); }
    return [
      { label: '✈️ Telegram', cls: 'primary', fn: function () {
        apriLink('https://t.me/share/url?url=%20&text=' + encodeURIComponent(getTesto()), true);
      } },
      { label: '💬 WhatsApp', fn: function () {
        apriLink('https://wa.me/?text=' + encodeURIComponent(getTesto()), false);
      } },
      { label: '📋 Copia testo', fn: function () {
        U.copia(getTesto()).then(function () { esito(true); }, function () { esito(false); });
      } },
      { label: '📤 Altro…', fn: function () {
        var t = getTesto();
        if (navigator.share) navigator.share({ text: t }).catch(function () {});
        else U.copia(t).then(function () { esito(true); }, function () { esito(false); });
      } }
    ];
  };

  /* Condivisione di un testo già pronto (es. riepilogo ore) */
  UI.modaleCondividi = function (titolo, testo) {
    UI.modale({
      titolo: titolo,
      corpo: '<textarea class="share-box" id="share-txt">' + e(testo) + '</textarea>',
      chiudiLabel: 'Chiudi',
      extra: UI.extraShare(function () { return document.getElementById('share-txt').value; })
    });
  };

  /* Pannello "Condividi & Riepiloghi" dell'agenda.
     genera(periodo, dal, al, categoria) -> testo (fornita da app.js) */
  UI.modaleShare = function (genera) {
    var periodi = [['oggi', 'Oggi'], ['domani', 'Domani'], ['settimana', 'Questa settimana'],
      ['prossima', 'Prossima settimana'], ['intervallo', 'Intervallo date']];
    var corpo = '<div class="grid2"><div class="field"><label>Periodo</label><select id="sh-periodo">' +
      periodi.map(function (p) { return '<option value="' + p[0] + '">' + p[1] + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label>Categoria</label><select id="sh-cat"><option value="tutti">Tutte</option>' +
      A.CATEGORIE.map(function (c) { return '<option value="' + c.id + '">' + c.icona + ' ' + e(c.nome) + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="grid2" id="sh-range" hidden><div class="field"><label>Dal</label><input type="date" id="sh-dal" value="' + U.oggi() + '"></div>' +
      '<div class="field"><label>Al</label><input type="date" id="sh-al" value="' + U.addDays(U.oggi(), 6) + '"></div></div>' +
      '<div class="field"><label>Anteprima messaggio (modificabile)</label><textarea class="share-box" id="share-txt"></textarea></div>';
    UI.modale({
      titolo: 'Condividi & Riepiloghi', corpo: corpo, chiudiLabel: 'Chiudi',
      extra: UI.extraShare(function () { return document.getElementById('share-txt').value; })
    });
    function val(id) { return document.getElementById(id).value; }
    function aggiorna() {
      var p = val('sh-periodo');
      document.getElementById('sh-range').hidden = p !== 'intervallo';
      document.getElementById('share-txt').value = genera(p, val('sh-dal'), val('sh-al'), val('sh-cat'));
    }
    ['sh-periodo', 'sh-cat', 'sh-dal', 'sh-al'].forEach(function (id) {
      document.getElementById(id).addEventListener('change', aggiorna);
    });
    aggiorna();
  };

  /* Durata live nel form agenda / ore */
  UI.aggiornaDurata = function (scope) {
    var box = scope.querySelector('#calc-durata');
    if (!box) return;
    var a = scope.querySelector('[name=oraInizio]'), b = scope.querySelector('[name=oraFine]');
    var m = U.minuti(a.value, b.value);
    box.innerHTML = m == null ? 'Durata: —' : 'Durata: <span class="ok-txt">' + U.fmtDurata(m) + '</span> (' + U.fmtOre(m) + ')';
  };

  /* ---------- Rev. 03: durata <-> ora fine (form agenda) e note auto-grow ---------- */
  /* Rev. 09: fino a 8 ore (480 min): 15m 30m 45m 1h, poi ogni 30 minuti. Altri valori (es. 2h 10m da Ora inizio/fine) diventano voce personalizzata. */
  UI.DURATE = [15, 30, 45, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330, 360, 390, 420, 450, 480];

  UI.optDurate = function () {
    return '<option value="">—</option>' + UI.DURATE.map(function (m) {
      return '<option value="' + m + '">' + U.fmtDurCompatta(m) + '</option>';
    }).join('');
  };

  UI.initFormAgenda = function (scope) {
    var sel = scope.querySelector('#ag-durata');
    if (!sel) return;
    var ini = scope.querySelector('[name=oraInizio]'), fin = scope.querySelector('[name=oraFine]');

    /* imposta la durata; se non è tra i valori standard aggiunge una voce "personalizzata" (es. 2h 30m) */
    function setDurata(min) {
      var vecchia = sel.querySelector('option[data-custom]');
      if (vecchia) vecchia.remove();
      if (!min) { sel.value = ''; return; }
      if (!sel.querySelector('option[value="' + min + '"]')) {
        var o = document.createElement('option');
        o.value = String(min); o.textContent = U.fmtDurCompatta(min); o.setAttribute('data-custom', '1');
        var dopo = null;
        Array.prototype.forEach.call(sel.options, function (x) {
          if (!dopo && x.value !== '' && +x.value > min) dopo = x;
        });
        sel.insertBefore(o, dopo);
      }
      sel.value = String(min);
    }
    /* Ora fine -> Durata */
    function daFine() {
      if (ini.value && fin.value) setDurata(U.minuti(ini.value, fin.value));
    }
    /* Ora inizio / Durata -> Ora fine */
    function daInizioDurata() {
      var m = +sel.value;
      if (ini.value && m) fin.value = U.aggiungiMinuti(ini.value, m);
    }

    ini.addEventListener('input', function () {
      if (!ini.value) return;
      if (+sel.value) daInizioDurata(); else daFine();
    });
    ini.addEventListener('change', function () {
      if (!ini.value) return;
      if (+sel.value) daInizioDurata(); else daFine();
    });
    fin.addEventListener('input', daFine);
    fin.addEventListener('change', daFine);
    sel.addEventListener('change', function () {
      if (!+sel.value) { fin.value = ''; return; }
      daInizioDurata();
    });

    daFine(); /* in modifica: calcola la durata dagli orari già salvati */
  };

  /* Textarea che cresce con il testo (parte da 1 riga) */
  UI.autoGrow = function (ta) {
    ta.style.height = 'auto';
    ta.style.height = (ta.scrollHeight + (ta.offsetHeight - ta.clientHeight)) + 'px';
  };
  UI.autoGrowTutti = function (scope) {
    Array.prototype.forEach.call(scope.querySelectorAll('textarea.autogrow'), function (ta) {
      UI.autoGrow(ta);
      ta.addEventListener('input', function () { UI.autoGrow(ta); });
    });
  };

  /* ---------- Campi form ---------- */
  var CAT_DEF = 'lavoro'; /* categoria predefinita (era "Miei" fino alla Rev. 02, "Lavori" fino alla Rev. 10) */
  function optCat(sel) {
    return A.CATEGORIE.map(function (c) {
      return '<option value="' + c.id + '"' + (c.id === sel ? ' selected' : '') + '>' + c.icona + ' ' + e(c.nome) + '</option>';
    }).join('');
  }
  /* Rev. 11: sottocategoria di Lavoro (campo visibile solo se la categoria e' Lavoro). Rev. 12: ogni voce ha il suo colore (pallino nel menu + campione accanto all'etichetta) */
  function campoSub(it) {
    var l = A.CAT_LEGACY[it.cat], cat = l ? l.cat : (it.cat || CAT_DEF), sub = it.sottocategoria || (l && l.sub) || '';
    var cur = A.subById(sub);
    return '<div class="field sub-wrap"' + (cat === 'lavoro' ? '' : ' hidden') + '><label>Sottocategoria (Lavoro) <i class="sub-sw" style="background:' + (cur ? cur.colore : 'transparent') + '"></i></label>' +
      '<select name="sottocategoria"><option value="" data-c="">— nessuna —</option>' + A.SOTTOCAT_LAVORO.map(function (s) {
        return '<option value="' + s.id + '" data-c="' + s.colore + '" style="color:' + s.colore + '"' + (s.id === sub ? ' selected' : '') + '>● ' + e(s.nome) + '</option>';
      }).join('') + '</select></div>';
  }
  /* mostra / nasconde la sottocategoria quando cambia la categoria (vale anche per il modulo rapido delle spese);
     aggiorna il campione colore quando cambia la sottocategoria */
  document.addEventListener('change', function (ev) {
    var t = ev.target;
    if (!t || !t.form) return;
    if (t.name === 'sottocategoria') {
      var sw = t.form.querySelector('.sub-sw'), o = t.options[t.selectedIndex];
      if (sw) sw.style.background = (o && o.getAttribute('data-c')) || 'transparent';
      return;
    }
    if (t.name !== 'cat') return;
    var w = t.form.querySelector('.sub-wrap');
    if (w) w.hidden = t.value !== 'lavoro';
  });
  function optLista(lista, sel, campoNome) {
    return lista.map(function (x) {
      return '<option value="' + x.id + '"' + (x.id === sel ? ' selected' : '') + '>' + (x.icona ? x.icona + ' ' : '') + e(x[campoNome || 'nome']) + '</option>';
    }).join('');
  }
  function fld(label, html) { return '<div class="field"><label>' + label + '</label>' + html + '</div>'; }
  function inp(name, tipo, val, extra) {
    return '<input name="' + name + '" type="' + tipo + '" value="' + e(val == null ? '' : val) + '" ' + (extra || '') + '>';
  }

  /* optCat riceve l'id gia' corretto: i vecchi id (multites...) vengono letti come Lavoro */
  function catSel(it) { var l = A.CAT_LEGACY[it.cat]; return l ? l.cat : (it.cat || CAT_DEF); }

  UI.campiSpesa = function (it) {
    it = it || {};
    var cents = Math.round((it.importo || 0) * 100);
    return fld('Data', inp('data', 'date', it.data || U.oggi(), 'required')) +
      fld('Importo (digita le cifre, i centesimi si compilano da soli)',
        '<input class="pos-input" name="importo" type="text" inputmode="numeric" autocomplete="off" placeholder="0,00" value="' + (cents ? U.fmtCentesimi(cents) : '') + '"> ') +
      fld('Causale / Descrizione', inp('causale', 'text', it.causale, 'required')) +
      '<div class="grid2">' +
      fld('Categoria', '<select name="cat">' + optCat(catSel(it)) + '</select>') +
      fld('Metodo pagamento', '<select name="metodo">' + A.METODI.map(function (m) {
        return '<option' + (m === (it.metodo || 'Carta') ? ' selected' : '') + '>' + m + '</option>';
      }).join('') + '</select>') + '</div>' + campoSub(it) +
      fld('Cliente / Commessa (facoltativo)', inp('commessa', 'text', it.commessa));
  };

  UI.form = function (coll, it) {
    it = it || {};
    var h = '<form autocomplete="off">';
    if (coll === 'agenda') {
      /* Rev. 03: modulo compatto - Titolo / Categoria+Data / Inizio+Fine+Durata / Note (1 riga, auto-grow).
         Il luogo non è più nel modulo: il valore già salvato viene conservato (campo nascosto). */
      var legato = !!(it.linked_id && S.get('todo', it.linked_id)); /* Rev. 13: impegno gia' collegato a una riga di "Da fare" */
      h = '<form autocomplete="off" class="f-agenda">' +
        fld('Titolo', inp('titolo', 'text', it.titolo, 'required')) +
        '<div class="grid2">' + fld('Categoria', '<select name="cat">' + optCat(catSel(it)) + '</select>') +
        fld('Data', inp('data', 'date', it.data || U.oggi(), 'required')) + '</div>' + campoSub(it) +
        '<div class="grid3">' + fld('Ora inizio', inp('oraInizio', 'time', it.oraInizio)) +
        fld('Ora fine', inp('oraFine', 'time', it.oraFine)) +
        fld('Durata', '<select name="durata" id="ag-durata">' + UI.optDurate() + '</select>') + '</div>' +
        '<input type="hidden" name="luogo" value="' + e(it.luogo || '') + '">' +
        fld('Note', '<textarea name="note" class="autogrow" rows="1">' + e(it.note || '') + '</textarea>') +
        '<div class="chk-row"><label class="check check-prov"><input type="checkbox" name="provvisorio" value="1"' + (it.provvisorio ? ' checked' : '') + '> ⏳ Non ancora confermato (tratteggiato)</label>' +
        (legato ? '<div class="check check-link linked">🔗 Collegato a "Da fare"</div>'
                : '<label class="check check-link"><input type="checkbox" name="creaTodo" value="1"> ➕ Aggiungi anche in "Da fare"</label>') + '</div>';
    } else if (coll === 'todo') {
      h += fld('Attività', inp('titolo', 'text', it.titolo, 'required')) +
        fld('Categoria', '<select name="cat">' + optCat(catSel(it)) + '</select>') + campoSub(it) +
        fld('Tipologia', '<select name="tipo">' + optLista(A.TODO_TIPI, it.tipo || 'generico') + '</select>') +
        '<div class="g-scad">' + /* Rev. 15: Urgenza | Scadenza | Ora (opz.) sulla stessa riga, colonne in frazioni (nessuno scorrimento laterale) */
        fld('Urgenza', '<select name="urgenza">' + optLista(A.URGENZE, it.urgenza || 'media') + '</select>') +
        fld('Scadenza', inp('scadenza', 'date', it.scadenza)) +
        fld('Ora (opz.)', inp('ora_scadenza', 'time', it.ora_scadenza)) + '</div>' +
        fld('Note', '<textarea name="note">' + e(it.note || '') + '</textarea>');
    } else if (coll === 'contabilita') {
      h += fld('Cliente / Commessa', inp('cliente', 'text', it.cliente, 'required')) +
        fld('Descrizione', inp('descrizione', 'text', it.descrizione)) +
        fld('Stato', '<select name="stato">' + optLista(A.CONTI_STATI, it.stato || 'preventivo') + '</select>') +
        '<div class="grid2">' + fld('Importo (€)', inp('importo', 'text', it.importo != null ? String(it.importo).replace('.', ',') : '', 'inputmode="decimal" placeholder="0,00"')) +
        fld('Data scadenza', inp('scadenza', 'date', it.scadenza)) + '</div>' +
        fld('Categoria', '<select name="cat">' + optCat(catSel(it)) + '</select>') + campoSub(it);
    } else if (coll === 'spese') {
      h += UI.campiSpesa(it);
    } else if (coll === 'ore') {
      h += fld('Data', inp('data', 'date', it.data || U.oggi(), 'required')) +
        '<div class="grid2">' + fld('Ora inizio', inp('oraInizio', 'time', it.oraInizio, 'required oninput="App.UI.aggiornaDurata(this.form)"')) +
        fld('Ora fine', inp('oraFine', 'time', it.oraFine, 'required oninput="App.UI.aggiornaDurata(this.form)"')) + '</div>' +
        '<div class="calc-box" id="calc-durata">Durata: —</div>' +
        fld('Commessa / Lavoro', inp('commessa', 'text', it.commessa, 'list="dl-commesse"')) +
        '<datalist id="dl-commesse">' + commesseNote().map(function (c) { return '<option value="' + e(c) + '">'; }).join('') + '</datalist>' +
        fld('Descrizione attività svolta', '<textarea name="descrizione">' + e(it.descrizione || '') + '</textarea>');
    }
    return h + '<button type="submit" hidden></button></form>';
  };

  function commesseNote() {
    var set = {};
    S.lista('ore').forEach(function (o) { if (o.commessa) set[o.commessa] = 1; });
    return Object.keys(set).sort();
  }

  /* La vista AGENDA (Elenco / Settimana / Mese) è in js/agenda.js */

  /* La vista "DA FARE" (Lista / Cronoprogramma, priorita', trascinamento) e' in js/todo.js (Rev. 10) */
  UI.statoScadenza = function (x) {
    if (x.fatto || !x.scadenza) return '';
    var o = U.oggi();
    return x.scadenza < o ? 'scaduto' : (x.scadenza === o ? 'oggi' : '');
  };

  /* ---------- Vista CONTABILITA' & SPESE ---------- */
  UI.vConti = function () {
    var v = A.view;
    /* Rev. 10: "Spese fatte" e' la prima voce (e la schermata predefinita), "Libera professione" subito accanto */
    var h = '<div class="segment">' +
      '<button data-action="conti-sub" data-val="spese" class="' + (v.contSub === 'spese' ? 'active' : '') + '">Spese fatte</button>' +
      '<button data-action="conti-sub" data-val="conti" class="' + (v.contSub === 'conti' ? 'active' : '') + '">Libera professione</button></div>';
    return h + (v.contSub === 'conti' ? UI.vContabilita() : UI.vSpese());
  };

  UI.vContabilita = function () {
    var v = A.view, oggi = U.oggi();
    var tutte = S.lista('contabilita');
    var aperti = 0, chiusi = 0, scaduti = 0;
    tutte.forEach(function (x) {
      if (x.stato === 'completato') chiusi += x.importo || 0;
      else { aperti += x.importo || 0; if (x.scadenza && x.scadenza < oggi) scaduti += x.importo || 0; }
    });
    var h = '<div class="summary"><div class="stat"><div class="lbl">Da gestire / incassare</div><div class="val">' + U.fmtEuro(aperti) + '</div></div>' +
      '<div class="stat"><div class="lbl">Completato / incassato</div><div class="val ok-txt">' + U.fmtEuro(chiusi) + '</div></div>' +
      (scaduti ? '<div class="stat wide"><div class="lbl">Di cui scaduto</div><div class="val err-txt">' + U.fmtEuro(scaduti) + '</div></div>' : '') + '</div>';

    h += '<div class="chips">' + UI.chip('conti-stato', 'data-val="tutti"', 'Tutti', v.contStato === 'tutti') +
      A.CONTI_STATI.map(function (s) {
        return UI.chip('conti-stato', 'data-val="' + s.id + '"', s.icona + ' ' + e(s.nome.split(' / ')[0]), v.contStato === s.id, s.colore);
      }).join('') + '</div>';

    var lista = tutte.filter(function (x) { return v.contStato === 'tutti' || x.stato === v.contStato; });
    lista.sort(function (a, b) {
      var ca = a.stato === 'completato' ? 1 : 0, cb = b.stato === 'completato' ? 1 : 0;
      if (ca !== cb) return ca - cb;
      return (a.scadenza || '9999') < (b.scadenza || '9999') ? -1 : 1;
    });
    if (!lista.length) return h + '<div class="empty">Nessuna voce.<br>Tocca <b>+</b> per aggiungerne una.</div>';

    lista.forEach(function (x) {
      var s = A.byId(A.CONTI_STATI, x.stato);
      var scad = x.scadenza && x.stato !== 'completato' && x.scadenza < oggi;
      h += '<div class="card ' + (x.stato === 'completato' ? 'done ' : '') + (scad ? 'scaduto' : '') + '" style="--c:' + s.colore + '"><div class="card-top">' +
        '<div><div class="card-title">' + e(x.cliente) + '</div>' + (x.descrizione ? '<div class="card-sub">' + e(x.descrizione) + '</div>' : '') + '</div>' +
        '<div class="card-time">' + U.fmtEuro(x.importo) + '</div></div>' +
        '<div class="meta-row"><span class="badge" style="--c:' + s.colore + '">' + s.icona + ' ' + e(s.nome) + '</span>' +
        (x.cat ? UI.badge(x.cat, x.sottocategoria) : '') +
        (x.scadenza ? '<span class="' + (scad ? 'err-txt' : 'card-sub') + '">⏰ ' + U.fmtDataBreve(x.scadenza) + (scad ? ' – SCADUTA' : '') + '</span>' : '') + '</div>' +
        UI.azioniCard('contabilita', x.id) + '</div>';
    });
    return h;
  };

  UI.vSpese = function () {
    var v = A.view;
    var h = '<div class="card plain"><div class="section-title" style="margin-top:0">⚡ Inserimento veloce</div>' +
      '<form id="form-spesa-rapida" autocomplete="off">' + UI.campiSpesa(null) +
      '<button type="submit" class="btn primary block" data-action="spesa-rapida">Salva spesa</button></form></div>';

    h += '<div class="field"><label>Mese</label><input type="month" id="spese-mese" value="' + v.speseMese + '"></div>';
    var lista = S.lista('spese').filter(function (x) { return (x.data || '').slice(0, 7) === v.speseMese; });
    lista.sort(function (a, b) { return a.data < b.data ? 1 : -1; });
    var tot = lista.reduce(function (s, x) { return s + (x.importo || 0); }, 0);
    h += '<div class="summary"><div class="stat wide"><div class="lbl">Totale spese – ' + e(U.fmtMese(v.speseMese)) + ' (' + lista.length + ' voci)</div><div class="val">' + U.fmtEuro(tot) + '</div></div></div>';

    if (!lista.length) return h + '<div class="empty">Nessuna spesa in questo mese.</div>';

    var perCat = {};
    lista.forEach(function (x) { perCat[x.cat] = (perCat[x.cat] || 0) + (x.importo || 0); });
    h += '<div class="meta-row" style="margin-bottom:10px">' + Object.keys(perCat).map(function (k) {
      var c = A.catById(k);
      return '<span class="badge' + (c.chiaro ? ' amber' : '') + '" style="--c:' + c.colore + '">' + c.icona + ' ' + U.fmtEuro(perCat[k]) + '</span>';
    }).join('') + '</div>';

    lista.forEach(function (x) {
      var c = A.stile(x.cat, x.sottocategoria);
      h += '<div class="card" style="--c:' + c.colore + '"><div class="card-top"><div><div class="card-title">' + e(x.causale) + '</div>' +
        '<div class="card-sub">' + U.fmtDataBreve(x.data) + ' · ' + e(x.metodo || '') + (x.commessa ? ' · ' + e(x.commessa) : '') + '</div></div>' +
        '<div class="card-time">' + U.fmtEuro(x.importo) + '</div></div>' +
        '<div class="meta-row">' + UI.badge(x.cat, x.sottocategoria) + '</div>' + UI.azioniCard('spese', x.id) + '</div>';
    });
    return h;
  };

  /* ---------- Vista ORE MASSIGNAN ---------- */
  UI.oreDelMese = function () {
    var ym = A.view.oreMese;
    var l = S.lista('ore').filter(function (x) { return (x.data || '').slice(0, 7) === ym; });
    l.sort(function (a, b) { return (a.data + (a.oraInizio || '')) < (b.data + (b.oraInizio || '')) ? 1 : -1; });
    return l;
  };

  UI.vOre = function () {
    var v = A.view, lista = UI.oreDelMese();
    var min = lista.reduce(function (s, x) { return s + (x.minuti || 0); }, 0);
    var giorni = {}; lista.forEach(function (x) { giorni[x.data] = 1; });
    var h = '<div class="field"><label>Mese</label><input type="month" id="ore-mese" value="' + v.oreMese + '"></div>' +
      '<div class="summary"><div class="stat wide"><div class="lbl">Totale ore – ' + e(U.fmtMese(v.oreMese)) + '</div><div class="val ok-txt">' + U.fmtOre(min) + '</div>' +
      '<div class="card-sub">' + U.fmtDurata(min) + ' · ' + Object.keys(giorni).length + ' giorni · ' + lista.length + ' registrazioni</div></div></div>' +
      '<div class="btn-row"><button class="btn" data-action="ore-export-txt">📄 Riepilogo testo</button>' +
      '<button class="btn" data-action="ore-export-csv">📊 Esporta CSV</button></div>';

    if (!lista.length) return h + '<div class="empty">Nessuna ora registrata in questo mese.<br>Tocca <b>+</b> per aggiungerne.</div>';
    lista.forEach(function (x) {
      /* Rev. 07: le ore sono di Massignan -> bordo colore Massignan (Rev. 11: costante App.COLORE_ORE, Massignan e' ora una sottocategoria di Lavoro) */
      h += '<div class="card" style="--c:' + A.COLORE_ORE + '"><div class="card-top"><div><div class="card-title">' + e(x.commessa || 'Senza commessa') + '</div>' +
        '<div class="card-sub">' + e(U.fmtData(x.data)) + ' · ' + x.oraInizio + '–' + x.oraFine + '</div>' +
        (x.descrizione ? '<div class="card-sub">' + e(x.descrizione) + '</div>' : '') + '</div>' +
        '<div class="card-time">' + U.fmtOre(x.minuti) + '</div></div>' + UI.azioniCard('ore', x.id) + '</div>';
    });
    return h;
  };

  /* ---------- Vista IMPOSTAZIONI ---------- */
  /* Rev. 06: sezione "Dimensione Caratteri (Zoom Testo)" - 8 step + A-/A+ + anteprima; salvata per dispositivo (App.Scala) */
  function sezioneFont() {
    var Sc = A.Scala, p = Sc.get();
    return '<div class="section-title" style="margin-top:4px">Dimensione Caratteri (Zoom Testo)</div><div class="card plain">' +
      '<div class="fs-row"><button class="btn small" data-action="font-step" data-val="-1" aria-label="Riduci caratteri">A−</button>' +
      '<div class="fs-cur">Attuale: <b id="fs-val">' + (p === 0 ? '0% (Standard)' : Sc.etichetta(p)) + '</b></div>' +
      '<button class="btn small" data-action="font-step" data-val="1" aria-label="Aumenta caratteri">A+</button></div>' +
      '<div class="fs-grid">' + Sc.VALORI.map(function (v) {
        return '<button class="chip' + (v === p ? ' active' : '') + '" data-action="font-scala" data-val="' + v + '">' + (v === 0 ? '0% Std' : Sc.etichetta(v)) + '</button>';
      }).join('') + '</div>' +
      '<div class="fs-preview">Anteprima testo: Sopralluogo cantiere ore 09:30</div>' +
      '<div class="note">La dimensione vale solo per questo dispositivo (non viene sincronizzata su GitHub): puoi usarne una diversa su smartphone e su PC.</div></div>';
  }
  /* aggiorna pulsanti attivi ed etichetta senza ridisegnare la scheda (i campi GitHub non salvati restano) */
  UI.aggiornaScala = function () {
    var p = A.Scala.get();
    Array.prototype.forEach.call(document.querySelectorAll('[data-action="font-scala"]'), function (b) {
      b.classList.toggle('active', +b.dataset.val === p);
    });
    var l = document.getElementById('fs-val');
    if (l) l.textContent = p === 0 ? '0% (Standard)' : A.Scala.etichetta(p);
  };

  UI.vImpostazioni = function () {
    var c = A.GH.cfg;
    var h = sezioneFont() + (UI.sezioneScorri ? UI.sezioneScorri() : '') + '<div class="section-title">Connessione GitHub</div><div class="card plain">' +
      '<div class="grid2">' + fld('Owner (username)', '<input id="gh-owner" value="' + e(c.owner) + '" autocapitalize="off" autocomplete="off">') +
      fld('Repository', '<input id="gh-repo" value="' + e(c.repo) + '" autocapitalize="off" autocomplete="off">') + '</div>' +
      '<div class="grid2">' + fld('Branch', '<input id="gh-branch" value="' + e(c.branch) + '" autocapitalize="off">') +
      fld('Percorso file dati', '<input id="gh-path" value="' + e(c.path) + '" autocapitalize="off">') + '</div>' +
      fld('Personal Access Token (solo su questo dispositivo)', '<input id="gh-token" type="password" value="' + e(c.token) + '" autocomplete="off" autocapitalize="off">') +
      '<label class="check"><input type="checkbox" id="gh-auto"' + (c.autoSync ? ' checked' : '') + '> Salvataggio automatico ad ogni modifica</label>' +
      '<label class="check"><input type="checkbox" id="gh-avvio"' + (c.scaricaAvvio ? ' checked' : '') + '> Scarica da GitHub all\'avvio (se non ci sono modifiche locali)</label>' +
      '<div class="note">Il token (PAT) richiede permesso <b>Contents: Read and write</b> sul repository. Resta solo nel localStorage del dispositivo.</div>' +
      '<button class="btn primary block" data-action="gh-salva-cfg">💾 Salva configurazione</button></div>';

    h += '<div class="section-title">Stato sincronizzazione</div><div class="card plain"><div id="gh-stato" class="card-title"></div>' +
      '<div id="gh-msg" class="card-sub"></div>' +
      '<div class="btn-row"><button class="btn" data-action="gh-scarica">⬇️ Scarica da GitHub</button>' +
      '<button class="btn primary" data-action="gh-salva">⬆️ Salva su GitHub</button></div></div>';

    h += '<div class="section-title">Backup di emergenza</div><div class="card plain"><div class="btn-row">' +
      '<button class="btn" data-action="bk-scarica">📥 Scarica backup JSON locale</button>' +
      '<button class="btn" data-action="bk-copia">📋 Copia JSON negli appunti</button>' +
      '<button class="btn" data-action="bk-ripristina">♻️ Ripristina da JSON locale</button></div>' +
      '<div class="note">Il ripristino sostituisce tutti i dati attuali con quelli del file scelto.</div></div>';

    h += '<div class="section-title">Informazioni</div><div class="version-box"><b>Organizzazione &amp; Studio</b> – ' + A.Cfg.VERSIONE +
      '<ul><li><b>Rev. 16</b>: lo scorrimento delle attività nelle caselle giorno di Settimana e Mese è ora <b>a rimbalzo</b> (avanti e indietro) e si adatta al contenuto: una casella <b>vuota</b> o con <b>un solo impegno breve</b> che entra per intero resta <b>ferma</b>; con <b>un solo impegno lungo</b> che sborda scorre fino alla fine del testo, si ferma circa 0,8 secondi e torna indietro; con <b>due o più impegni</b> scorre in verticale fino a mostrare per intero l\'ultimo, si ferma circa 0,8 secondi e torna al primo. Restano invariati il doppio clic, il tasto <b>▶ Scorri</b> accanto al "+" e le 5 velocità; le caselle non fanno mai uscire il testo né scorrere la pagina in orizzontale.</li>' +
      '<li><b>Rev. 15</b>: nelle viste Settimana e Mese le attività possono <b>scorrere</b> dentro le caselle (orario, Categoria · Sottocategoria, titolo): doppio clic sul giorno per avviare, clic singolo per fermare; pulsante <b>▶ Scorri</b> accanto al "+" per tutti i giorni o solo quello selezionato; 5 velocità ricordate sul dispositivo. Il giorno ingrandito si apre con la pressione prolungata o con <b>⤢ Ingrandisci</b>.</li>' +
      '<li><b>Rev. 15</b>: in "Da fare" accanto alla scadenza c\'è l\'<b>Ora (opz.)</b>: compare in Lista e Cronoprogramma (es. ⏰ 15/12/2026 · 14:30) e viene sincronizzata con l\'<b>ora di inizio</b> dell\'evento collegato in Agenda (durata predefinita 30 min, oppure quella già presente); senza ora resta un promemoria senza orario. Nei due sensi: cambiando data o ora di inizio in Agenda si aggiornano scadenza e ora della riga; la spunta "Aggiungi anche in Da fare" copia data e ora di inizio.</li>' +
      '<li><b>Rev. 14</b>: nuova 9ª sottocategoria di Lavoro <b>Scadenze</b> (verde lime) in Agenda e Da fare (moduli, sotto-filtri, badge e campiture del calendario); <b>Verbale</b> passa a rosa luminoso, ben distinto dal viola di Riunione. I sotto-filtri (Tutte + 9) stanno in 2 righe da 5, senza scorrimento orizzontale.</li>' +
      '<li><b>Rev. 13</b>: <b>Agenda ⇄ Da fare collegate</b>: nel modulo appuntamento la spunta <b>➕ Aggiungi anche in "Da fare"</b> crea la riga collegata (stessi titolo, categoria, sottocategoria e note, scadenza = data dell\'evento); una nuova attività con <b>scadenza</b> compare in automatico in Agenda (tutto il giorno, etichetta 📌 Scadenza); la <b>data</b> si sincronizza nei due sensi, tutto il resto resta indipendente. Spuntare o eliminare l\'attività NON cancella mai l\'evento in Agenda (resta a storico con ✔ Eseguita). In Agenda nuova casella <b>Mostra trascorsi</b> (Elenco: nasconde i giorni passati; Settimana/Mese: li attenua), ricordata sul dispositivo. Collegamenti salvati nel JSON (linked_id, source) e sincronizzati su GitHub.</li>' +
      '<li><b>Rev. 12</b>: ogni sottocategoria di Lavoro ha il suo colore (Preventivo giallo, Fattura verde, Contabilità azzurro, Sopralluogo rosso, Riunione viola, Multites arancione, Massignan ciano, Verbale magenta) usato per badge, bordo delle card e campiture di Settimana/Mese; in Agenda, cliccando "Lavoro", compaiono le 8 sottocategorie con <b>selezione multipla</b> (più sottocategorie insieme, valida in Elenco, Settimana e Mese); ADS passa a petrolio.</li>' +
      '<li><b>Rev. 11</b>: categorie ristrutturate: <b>Lavori</b> diventa <b>Lavoro</b> con 8 sottocategorie (Preventivo, Contabilità, Fattura, Massignan, Sopralluogo, Riunione, Verbale, Multites; sotto-filtro rapido in "Da fare"); Sopralluoghi, Multites e Massignan non sono più categorie principali (i dati esistenti passano automaticamente a Lavoro + sottocategoria); nuova categoria <b>ADS</b>; card "Da fare" compatte su 3 righe con numero di priorità e maniglia ≡ a sinistra (frecce ▲ ▼ rimosse).</li>' +
      '<li><b>Rev. 10</b>: "Da fare" con doppia vista <b>Lista (Scadenza)</b> / <b>Cronoprogramma</b> (barre da oggi alla scadenza); priorità numerata 1, 2, 3... ricalcolata in automatico e salvata (sincronizzata su GitHub); riordino con trascinamento della maniglia ⋮⋮ (touch e mouse) o con le frecce ▲ ▼; scheda Ore prima di Conti; Conti si apre su "Spese fatte".</li>' +
      '<li><b>Rev. 09</b> (aggiornamento): nuova categoria <b>Mediche</b> in rosso; Famiglia rosa; Multites arancione; l\'Agenda si apre sulla vista Mese (oggi selezionato); negli impegni nuovo flag <b>⏳ Non ancora confermato</b>: card, popup e calendario in versione tratteggiata. Le categorie sono 9 (Tutti + 9 = 10 filtri, sempre 5 colonne x 2 righe).</li><li><b>Rev. 09</b>: "Duplica impegno" propone il giorno successivo (+1, anche a cavallo di mese/anno) con tutti i dati già compilati; menu Durata esteso fino a 8 ore (15m, 30m, 45m, 1h, poi ogni 30 minuti), con calcolo Ora inizio / Ora fine / Durata valido su tutto l\'intervallo.</li>' +
      '<li><b>Rev. 08</b>: vista Mese: tenendo premuto (circa mezzo secondo) o con doppio clic su un giorno si apre un riquadro ingrandito con tutti gli impegni, le ore impegnate, Modifica/Duplica e "+ Nuovo impegno"; si chiude toccando un altro giorno, fuori dal riquadro, con la ✕ o con Esc.</li>' +
      '<li><b>Rev. 07</b>: palette categorie senza colori doppi: Sopralluoghi ciano, Multites giallo sabbia, Massignan marrone (testo scuro sui colori chiari); applicata a filtri, badge, bordi card, campiture calendario e menu categoria.</li>' +
      '<li><b>Rev. 06</b>: nuova sezione "Dimensione Caratteri (Zoom Testo)" in Impostazioni: da -20% a +15% con A-/A+ e anteprima, salvata solo sul dispositivo (localStorage), applicata all\'avvio prima del rendering.</li>' +
      '<li><b>Rev. 05</b>: barra titolo superiore rimossa, 📤 Condividi nella barra in basso, Sync compatto accanto a Elenco/Settimana/Mese, categorie compatte su 2 righe, calendari con campiture colorate proporzionali alla durata e orario di inizio, Oggi in azzurro e giorno selezionato con bordo rosso.</li>' +
      '<li><b>Rev. 04</b>: nessuno scorrimento orizzontale in nessuna schermata, filtri a capo automatico, pulsanti Modifica/Duplica/Elimina compatti su una riga, Agenda Settimana e Mese uniformate (tocco su un giorno = appuntamenti subito sotto, oggi selezionato di default).</li>' +
      '<li><b>Rev. 03</b>: nuovo modulo Appuntamento compatto (tutto visibile senza scorrere), 8 categorie aggiornate, calcolo automatico Ora fine ⇄ Durata, Note auto-espandibili, pulsanti Annulla (sinistra) / Salva (destra).</li>' +
      '<li><b>Rev. 02</b>: nuova Agenda con viste Elenco / Settimana / Mese, pannello "Condividi &amp; Riepiloghi" (icona in alto), card più compatte.</li>' +
      '<li><b>Rev. 01</b>: struttura base – Agenda, Cose da fare, Contabilità &amp; Spese, Ore Massignan, Sync GitHub, backup JSON.</li></ul></div>' +
      '<div class="footer-credit">' + e(A.Cfg.CREDITI) + '</div>';
    return h;
  };

  UI.aggiornaSync = function () {
    var G = A.GH;
    var pill = document.getElementById('sync-pill');
    if (pill) {
      var lbl = { off: 'Sync off', dirty: '● Da salvare', busy: '⟳ Sync…', ok: '✓ Sync OK', err: '⚠ Errore' }[G.stato];
      pill.textContent = lbl; pill.className = 'pill pill-' + G.stato + ' sync-mini';
    }
    var s = document.getElementById('gh-stato'), m = document.getElementById('gh-msg');
    if (s) s.textContent = { off: 'Non configurato', dirty: 'Modifiche da salvare', busy: 'Operazione in corso…', ok: 'Sincronizzato', err: 'Errore' }[G.stato];
    if (m) m.textContent = G.messaggio || '';
  };

  /* ---------- Render principale ---------- */
  UI.render = function () {
    var v = A.view;
    var fn = { agenda: UI.vAgenda, todo: UI.vTodo, conti: UI.vConti, ore: UI.vOre, impostazioni: UI.vImpostazioni }[v.tab];
    var y = window.scrollY;
    document.getElementById('vista').innerHTML = fn();
    document.querySelectorAll('.tab').forEach(function (b) { b.classList.toggle('active', b.dataset.tab === v.tab); });
    document.getElementById('fab').style.display = v.tab === 'impostazioni' ? 'none' : '';
    if (UI.aggiornaTick) UI.aggiornaTick(); /* Rev. 15: pulsanti scorrimento (solo Agenda Settimana / Mese) */
    window.scrollTo(0, y);
    UI.aggiornaSync();
  };
})();
