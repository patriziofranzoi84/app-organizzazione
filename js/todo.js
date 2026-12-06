/* todo.js - Scheda "Da fare": Lista (Scadenza) / Cronoprogramma, priorita' numerata e riordino con trascinamento
   (touch: touchstart/touchmove/touchend sulla maniglia; mouse: HTML5 Drag & Drop) + frecce ▲ ▼.
   Ideata e sviluppata dall'Ing. Patrizio Franzoi - Rev. 10 */
(function () {
  'use strict';
  window.App = window.App || {};
  var A = App, U = A.Util, S = A.State, UI = A.UI, e = U.esc;

  /* ---------- Dati ---------- */
  /* attivita' aperte (non fatte) filtrate per categoria, in ordine di priorita' */
  function visibili() {
    var c = A.view.todoCat;
    return S.todoAperte().filter(function (x) { return c === 'tutti' || x.cat === c; });
  }
  function giorniA(iso) {
    return Math.round((U.dataDa(iso) - U.dataDa(U.oggi())) / 86400000);
  }
  function testoGiorni(g) {
    if (g < 0) return 'scaduto da ' + (-g) + ' gg';
    if (g === 0) return 'oggi';
    if (g === 1) return 'domani';
    return 'tra ' + g + ' gg';
  }

  /* ---------- Parti comuni: maniglia + frecce + numero di priorita' ---------- */
  function lato(x, i, n) {
    var c = A.catById(x.cat);
    return '<button type="button" class="td-grip" aria-label="Trascina per riordinare" title="Trascina per riordinare">⋮⋮</button>' +
      '<div class="td-arrows">' +
      '<button type="button" class="td-arr" data-action="todo-su" data-id="' + x.id + '" aria-label="Piu urgente"' + (i === 0 ? ' disabled' : '') + '>▲</button>' +
      '<span class="td-num' + (c.chiaro ? ' amber' : '') + '" title="Priorita">' + x.ordine + '</span>' +
      '<button type="button" class="td-arr" data-action="todo-giu" data-id="' + x.id + '" aria-label="Meno urgente"' + (i === n - 1 ? ' disabled' : '') + '>▼</button></div>';
  }

  /* ---------- Vista 1: Lista (Scadenza) ---------- */
  function cardLista(x, i, n) {
    var c = A.catById(x.cat), t = A.byId(A.TODO_TIPI, x.tipo), u = A.byId(A.URGENZE, x.urgenza);
    var st = UI.statoScadenza(x);
    var scad = x.scadenza ? '<span class="' + (st === 'scaduto' ? 'err-txt' : st === 'oggi' ? 'warn-txt' : 'td-scad') + '">⏰ ' +
      U.fmtDataBreve(x.scadenza) + (st === 'scaduto' ? ' – SCADUTO' : st === 'oggi' ? ' – OGGI' : '') + '</span>' : '';
    return '<div class="card td-item ' + st + '" data-todo-id="' + x.id + '" style="--c:' + c.colore + '">' + lato(x, i, n) +
      '<div class="td-main"><div class="card-top">' +
      '<div style="flex:1;min-width:0"><div class="card-title">' + e(x.titolo) + '</div>' +
      '<div class="card-sub">' + t.icona + ' ' + e(t.nome) + '</div>' +
      (x.note ? '<div class="card-sub">' + e(x.note) + '</div>' : '') + '</div>' +
      '<button class="btn small primary" data-action="todo-toggle" data-id="' + x.id + '">✔ Fatto</button></div>' +
      '<div class="meta-row">' + UI.badge(x.cat) + '<span class="tag"><span class="dot" style="--c:' + u.colore + '"></span> ' + u.nome + '</span>' + scad + '</div>' +
      UI.azioniCard('todo', x.id) + '</div></div>';
  }

  function cardFatta(x) {
    var c = A.catById(x.cat), t = A.byId(A.TODO_TIPI, x.tipo);
    return '<div class="card done" style="--c:' + c.colore + '"><div class="card-top">' +
      '<div style="flex:1;min-width:0"><div class="card-title"><s>' + e(x.titolo) + '</s></div>' +
      '<div class="card-sub">' + t.icona + ' ' + e(t.nome) + '</div>' +
      (x.note ? '<div class="card-sub">' + e(x.note) + '</div>' : '') + '</div>' +
      '<button class="btn small" data-action="todo-toggle" data-id="' + x.id + '">↩︎ Riapri</button></div>' +
      '<div class="meta-row">' + UI.badge(x.cat) + '</div>' + UI.azioniCard('todo', x.id) + '</div>';
  }

  /* ---------- Vista 2: Cronoprogramma (barre da oggi alla scadenza) ---------- */
  function righeCrono(vis) {
    /* orizzonte: almeno 7 giorni, fino alla scadenza piu' lontana tra le attivita' mostrate */
    var T = 7;
    vis.forEach(function (x) { if (x.scadenza) T = Math.max(T, giorniA(x.scadenza)); });
    var mezzo = Math.round(T / 2);
    var h = '<div class="tl-axis"><span>Oggi</span><span>' + e(U.fmtDataBreve(U.addDays(U.oggi(), mezzo)).slice(0, 5)) + '</span>' +
      '<span>' + e(U.fmtDataBreve(U.addDays(U.oggi(), T)).slice(0, 5)) + '</span></div>';
    h += '<div class="td-list" id="td-list">';
    vis.forEach(function (x, i) {
      var c = A.catById(x.cat), g = x.scadenza ? giorniA(x.scadenza) : null, barra, etich, cls = '';
      if (g == null) { barra = '<span class="tl-none">senza scadenza</span>'; etich = 'senza scadenza'; }
      else if (g < 0) { barra = '<span class="tl-bar late" style="width:6%"></span>'; etich = '⏰ ' + U.fmtDataBreve(x.scadenza).slice(0, 5) + ' · ' + testoGiorni(g); cls = 'err-txt'; }
      else {
        var w = Math.max(4, Math.min(100, (g + 1) / (T + 1) * 100));
        barra = '<span class="tl-bar" style="width:' + w.toFixed(1) + '%"></span>';
        etich = '⏰ ' + U.fmtDataBreve(x.scadenza).slice(0, 5) + ' · ' + testoGiorni(g);
        if (g === 0) cls = 'warn-txt';
      }
      h += '<div class="card td-item tl-row" data-todo-id="' + x.id + '" style="--c:' + c.colore + '">' + lato(x, i, vis.length) +
        '<div class="td-main"><div class="tl-top">' +
        '<button type="button" class="tl-title" data-action="edit" data-coll="todo" data-id="' + x.id + '">' + e(x.titolo) + '</button>' +
        '<button type="button" class="tl-ok" data-action="todo-toggle" data-id="' + x.id + '" aria-label="Segna come fatto">✔</button></div>' +
        '<div class="tl-date ' + cls + '">' + e(etich) + '</div>' +
        '<div class="tl-track">' + barra + '</div></div></div>';
    });
    return h + '</div>';
  }

  /* ---------- Vista scheda ---------- */
  UI.vTodo = function () {
    var v = A.view, vis = visibili();
    var fatte = S.lista('todo').filter(function (x) { return x.fatto && (v.todoCat === 'tutti' || x.cat === v.todoCat); });
    var h = '<div class="segment td-seg">' +
      '<button data-action="todo-vista" data-val="lista" class="' + (v.todoVista === 'lista' ? 'active' : '') + '">Lista (Scadenza)</button>' +
      '<button data-action="todo-vista" data-val="crono" class="' + (v.todoVista === 'crono' ? 'active' : '') + '">Cronoprogramma</button></div>';
    h += UI.chipsCategorie('todo-cat', v.todoCat, true);
    h += '<div class="note">' + vis.length + ' da fare' + (fatte.length ? ' · ' + fatte.length + ' completate' : '') +
      ' · il numero indica la priorita (1 = piu urgente): trascina ⋮⋮ o usa ▲ ▼</div>';

    if (!vis.length) h += '<div class="empty">Niente da fare qui 🎉<br>Tocca <b>+</b> per aggiungere un\'attività.</div>';
    else if (v.todoVista === 'crono') h += righeCrono(vis);
    else h += '<div class="td-list" id="td-list">' + vis.map(function (x, i) { return cardLista(x, i, vis.length); }).join('') + '</div>';

    if (fatte.length) {
      h += '<div class="btn-row"><button class="btn small" data-action="todo-mostra-fatti">' + (v.todoFatti ? 'Nascondi' : 'Mostra') + ' completate (' + fatte.length + ')</button></div>';
      if (v.todoFatti) fatte.forEach(function (x) { h += cardFatta(x); });
    }
    return h;
  };

  /* frecce ▲ / ▼: scambio con la voce visibile precedente / successiva */
  UI.todoSposta = function (id, dir) {
    var vis = visibili(), i = -1;
    vis.forEach(function (x, k) { if (x.id === id) i = k; });
    var j = i + dir;
    if (i < 0 || j < 0 || j >= vis.length) return;
    S.riordinaTodo(id, vis[j].id, dir > 0);
  };

  /* ---------- Trascinamento ---------- */
  function righe(list, escludi) {
    return Array.prototype.filter.call(list.children, function (r) { return r !== escludi && r.classList.contains('td-item'); });
  }
  /* dove inserire: prima della prima riga il cui centro sta sotto "y", altrimenti dopo l'ultima */
  function calcola(list, row, y) {
    var rr = righe(list, row), ref = null, dopo = false;
    for (var i = 0; i < rr.length; i++) {
      var b = rr[i].getBoundingClientRect();
      if (y < b.top + b.height / 2) { ref = rr[i]; break; }
    }
    if (!ref && rr.length) { ref = rr[rr.length - 1]; dopo = true; }
    return { ref: ref ? ref.dataset.todoId : null, el: ref, dopo: dopo };
  }
  function pulisciSegni(list) {
    Array.prototype.forEach.call(list.querySelectorAll('.drop-before, .drop-after'), function (r) { r.classList.remove('drop-before', 'drop-after'); });
  }
  function segna(list, t) {
    pulisciSegni(list);
    if (t.el) t.el.classList.add(t.dopo ? 'drop-after' : 'drop-before');
  }

  /* --- Touch (smartphone): si trascina dalla maniglia, la pagina non scorre --- */
  var drag = null;

  function posiziona() {
    var d = drag;
    var layoutTop = d.top0 - (window.scrollY - d.scroll0);          /* posizione "a riposo" nella finestra */
    d.row.style.transform = 'translateY(' + (d.lastY - d.grab - layoutTop) + 'px)';
    var t = calcola(d.list, d.row, d.lastY - d.grab + d.h / 2);
    d.ref = t.ref; d.dopo = t.dopo;
    segna(d.list, t);
  }
  function tick() {
    if (!drag) return;
    var tb = document.getElementById('tabbar');
    var basso = window.innerHeight - (tb ? tb.offsetHeight : 58) - 70;
    if (drag.lastY < 90) window.scrollBy(0, -14);                    /* scorrimento automatico ai bordi */
    else if (drag.lastY > basso) window.scrollBy(0, 14);
    posiziona();
  }
  function fineTouch(applica) {
    if (!drag) return;
    var d = drag; drag = null;
    clearInterval(d.timer);
    d.row.style.transform = '';
    d.row.classList.remove('dragging');
    pulisciSegni(d.list);
    document.body.classList.remove('td-dragging');
    if (applica && d.ref && d.ref !== d.id) S.riordinaTodo(d.id, d.ref, d.dopo);
  }

  document.addEventListener('touchstart', function (ev) {
    var g = ev.target.closest && ev.target.closest('.td-grip');
    if (!g || ev.touches.length !== 1) return;
    var row = g.closest('.td-item'), list = row && row.parentNode;
    if (!row || !list || !list.classList.contains('td-list')) return;
    ev.preventDefault();                                              /* niente scorrimento mentre si trascina */
    var t = ev.touches[0], r = row.getBoundingClientRect();
    drag = { row: row, list: list, id: row.dataset.todoId, grab: t.clientY - r.top, h: r.height, top0: r.top,
             scroll0: window.scrollY, lastY: t.clientY, ref: null, dopo: false, timer: null };
    row.classList.add('dragging');
    document.body.classList.add('td-dragging');
    drag.timer = setInterval(tick, 16);
    if (navigator.vibrate) { try { navigator.vibrate(10); } catch (er) { /* non supportato */ } }
  }, { passive: false });

  document.addEventListener('touchmove', function (ev) {
    if (!drag) return;
    ev.preventDefault();
    drag.lastY = ev.touches[0].clientY;
    posiziona();
  }, { passive: false });

  document.addEventListener('touchend', function () { fineTouch(true); });
  document.addEventListener('touchcancel', function () { fineTouch(false); });

  /* --- Mouse (PC): HTML5 Drag & Drop; la riga diventa trascinabile solo mentre si preme la maniglia --- */
  var dnd = null;

  document.addEventListener('mousedown', function (ev) {
    var g = ev.target.closest && ev.target.closest('.td-grip');
    var row = g && g.closest('.td-item');
    if (row) row.draggable = true;
  });
  document.addEventListener('mouseup', function () {
    Array.prototype.forEach.call(document.querySelectorAll('.td-item[draggable="true"]'), function (r) { r.draggable = false; });
  });
  document.addEventListener('dragstart', function (ev) {
    var row = ev.target.closest && ev.target.closest('.td-item');
    if (!row || !row.draggable) return;
    dnd = { row: row, list: row.parentNode, id: row.dataset.todoId, ref: null, dopo: false };
    try { ev.dataTransfer.setData('text/plain', dnd.id); ev.dataTransfer.effectAllowed = 'move'; } catch (er) { /* noop */ }
    setTimeout(function () { if (dnd) dnd.row.classList.add('dragging'); }, 0);
  });
  document.addEventListener('dragover', function (ev) {
    if (!dnd) return;
    var list = ev.target.closest && ev.target.closest('.td-list');
    if (list !== dnd.list) return;
    ev.preventDefault();
    try { ev.dataTransfer.dropEffect = 'move'; } catch (er) { /* noop */ }
    var t = calcola(list, dnd.row, ev.clientY);
    dnd.ref = t.ref; dnd.dopo = t.dopo;
    segna(list, t);
    if (ev.clientY < 70) window.scrollBy(0, -12);
    else if (ev.clientY > window.innerHeight - 130) window.scrollBy(0, 12);
  });
  document.addEventListener('drop', function (ev) {
    if (!dnd) return;
    ev.preventDefault();
    var d = dnd;
    if (d.ref && d.ref !== d.id) { dnd = null; d.row.draggable = false; S.riordinaTodo(d.id, d.ref, d.dopo); }
  });
  document.addEventListener('dragend', function () {
    if (!dnd) return;
    dnd.row.classList.remove('dragging');
    dnd.row.draggable = false;
    pulisciSegni(dnd.list);
    dnd = null;
  });
})();
