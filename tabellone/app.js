(function () {
  'use strict';
  var DB = 'https://tavolo-poker-e3ba5-default-rtdb.europe-west1.firebasedatabase.app';
  var LS = 'tabellone-v1';
  var app = document.getElementById('app'), nav = document.getElementById('nav'), who = document.getElementById('who');
  var session = null, db = {}, seen = '', loaded = false, offline = false;
  var ui = { view: 'serata', sort: 'net', closing: false, order: [], prizes: {}, note: '', admin: '', open: { d: today(), where: '', buyin: '', bounty: '' }, hu: { w: [], l: [], b: [] }, slot: 'w', rank: '', newName: '', login: { name: '', pw: '' }, merge: { a: '', b: '' }, rename: { a: '', b: '' }, error: '', pick: null, confirm: '', sel: null, busy: false, ask: null };
  var opsData = null, opsLimit = 200, opsBusy = false, opsBlocked = false;

  // ---------- utilità ----------
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function today() { var d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
  function itDate(s) { var p = String(s).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : String(s); }
  function eur(c) { return (c / 100).toLocaleString('it-IT', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 }) + ' €'; }
  function signed(c) { return (c > 0 ? '+' : c < 0 ? '−' : '') + eur(Math.abs(c)); }
  function cls(c) { return c > 0 ? 'up' : c < 0 ? 'down' : ''; }
  function cents(v) { var n = Number(String(v).trim().replace(',', '.')); return String(v).trim() && isFinite(n) && n >= 0 ? Math.round(n * 100) : null; }
  function newId() { var a = new Uint8Array(12); crypto.getRandomValues(a); return Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function safeId(k) { return String(k).replace(/[^A-Za-z0-9_-]/g, ''); }
  function chip(id, name, small) {
    var colors = ['#c93631', '#2464b6', '#2c8a4e', '#1c1c22', '#7b3fa0', '#b5651d', '#0f7c8c', '#a8326b'], h = 0;
    String(id).split('').forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) >>> 0; });
    return '<span class="chip' + (small ? ' s' : '') + '" style="--c:' + colors[h % colors.length] + '" aria-hidden="true">' + esc(String(name).slice(0, 2).toUpperCase()) + '</span>';
  }
  var toastT;
  function toast(t) { var el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { el.hidden = true; }, 4500); }
  function whenIt(t) { return new Date(+t).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
  function store(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function read(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }

  // ---------- rete ----------
  function req(method, path, body, query) {
    var o = { method: method, cache: 'no-store' };
    if (body !== undefined) o.body = JSON.stringify(body);
    return fetch(DB + '/' + path + '.json' + (query ? '?' + query : ''), o).then(function (r) {
      if (!r.ok) { var e = new Error('HTTP ' + r.status); e.status = r.status; e.denied = r.status === 401 || r.status === 403; throw e; }
      return r.json();
    });
  }
  function root() { return 'boccio/' + session.key; }
  function put(path, body) { return req('PUT', root() + '/' + path, body); }
  function fail(e) { toast(e && e.denied ? 'Il database ha rifiutato il salvataggio.' : 'Nessuna connessione: riprova tra poco.'); }

  // Le operazioni si leggono a parte e solo le ultime, per non appesantire gli aggiornamenti.
  function fetchData(key) {
    var parts = ['players', 'games', 'pays', 'mods', 'live'];
    return Promise.all(parts.map(function (p) { return req('GET', 'boccio/' + key + '/' + p); })).then(function (v) {
      var d = {};
      parts.forEach(function (p, i) { if (v[i]) d[p] = v[i]; });
      return TB.withRoster(d);
    });
  }
  function fetchOps() {
    if (!session) return Promise.resolve();
    return req('GET', root() + '/ops', undefined, 'orderBy=%22%24key%22&limitToLast=' + opsLimit).then(function (v) { opsData = v || {}; update(); }).catch(function () {});
  }

  // ---------- registro delle operazioni ----------
  var opsQueue = read(LS + '-ops') || [];
  function stamp(t) { return ('0000000000000' + t).slice(-13); }
  function logOp(text, o) {
    o = o || {};
    var t = Date.now();
    var item = { key: o.key || session.key, id: o.id || stamp(t) + '-' + newId().slice(0, 8), op: { by: o.by || session.pid, n: o.n || session.name, t: t, m: text } };
    opsQueue = opsQueue.filter(function (x) { return x.id !== item.id; }).concat(item).slice(-500);
    store(LS + '-ops', opsQueue);
    flushOps();
  }
  function flushOps() {
    if (opsBusy || !session) return;
    var item = opsQueue.filter(function (x) { return x.key === session.key; })[0];
    if (!item) return;
    opsBusy = true;
    var url = 'boccio/' + item.key + '/ops/' + item.id;
    function sent() {
      opsQueue = opsQueue.filter(function (x) { return x.id !== item.id; });
      store(LS + '-ops', opsQueue);
      (opsData = opsData || {})[item.id] = item.op;
      opsBusy = false; opsBlocked = false; update(); flushOps();
    }
    req('PUT', url, item.op).then(sent).catch(function (e) {
      if (!e.denied) { opsBusy = false; return; }
      req('GET', url).then(function (x) {
        if (x) return sent();
        opsBusy = false; opsBlocked = true; update();
      }).catch(function () { opsBusy = false; });
    });
  }

  function refresh(onlyLive) {
    if (!session) return Promise.resolve();
    return (onlyLive ? req('GET', root() + '/live') : fetchData(session.key)).then(function (d) {
      if (onlyLive) {
        db.live = d;
        if (d && Object.keys(d.s || {}).some(function (id) { return !(db.players && db.players[id]); })) return refresh();
      } else { db = d; loaded = true; if (ui.view === 'operazioni') fetchOps(); }
      offline = false; update();
    }).catch(function (e) {
      if (e.denied) { logout(); ui.error = 'Accesso rifiutato: password sbagliata o database non ancora attivato.'; render(); }
      else { offline = true; update(); }
    });
  }
  // Ridisegna solo se i dati sono cambiati e nessuno sta scrivendo in un campo.
  function signature() { return JSON.stringify(db) + JSON.stringify(opsData) + offline + loaded + opsBlocked; }
  function update() {
    var now = signature();
    var f = document.activeElement;
    if (now === seen || (f && /^(INPUT|SELECT|TEXTAREA)$/.test(f.tagName))) return;
    render();
  }
  // Partite chiuse senza rete: restano sul telefono e partono appena possibile.
  function flush() {
    flushOps();
    var box = read(LS + '-outbox') || [];
    if (!session || !box.length) return;
    var item = box[0];
    function record() { if (item.text) logOp(item.text, { key: item.key, id: stamp(item.game.t) + '-' + item.id, by: item.who.by, n: item.who.n }); }
    function done(msg) {
      store(LS + '-outbox', (read(LS + '-outbox') || []).filter(function (x) { return x.id !== item.id; }));
      clearLive(item.id); toast(msg); refresh().then(flush);
    }
    req('PUT', 'boccio/' + item.key + '/games/' + item.id, item.game).then(function () { record(); done('Partita salvata.'); }).catch(function (e) {
      if (!e.denied) return;
      req('GET', 'boccio/' + item.key + '/games/' + item.id).then(function (g) { if (!g) return; if (g.t === item.game.t && g.by === item.game.by) record(); done('La partita era già stata salvata.'); }).catch(function () {});
    });
  }
  function clearLive(id) { req('GET', root() + '/live').then(function (l) { if (l && l.id === id) return req('DELETE', root() + '/live'); }).then(function () { return refresh(true); }).catch(function () {}); }

  // ---------- accesso ----------
  function logout() { session = null; db = {}; loaded = false; store(LS, null); ui.pick = null; ui.admin = ''; ui.ask = null; ui.login.pw = ''; ui.sel = null; opsData = null; opsBlocked = false; }
  function findByName(data, name) {
    var m = TB.mods(data), n = name.toLowerCase();
    var hit = Object.keys(data.players || {}).filter(function (id) {
      return String(data.players[id].n).toLowerCase() === n || TB.nameOf(data, m, id).toLowerCase() === n;
    })[0];
    return hit ? TB.resolve(m, hit) : null;
  }
  function login() {
    var name = ui.login.name.replace(/\s+/g, ' ').trim().slice(0, 16), pw = ui.login.pw;
    if (!name || !pw) { ui.error = 'Scrivi il tuo nome e la password del gruppo.'; return render(); }
    TBR.groupKey(pw).then(function (key) {
      return fetchData(key).then(function (data) {
        ui.error = '';
        var pid = findByName(data, name);
        session = { key: key, name: name, pid: pid }; db = data; loaded = true;
        if (pid) return enter(pid);
        if (Object.keys(data.players || {}).length) { ui.pick = name; render(); }
        else return createPlayer(name).then(enter);
      });
    }).catch(function (e) {
      session = null;
      ui.error = e.denied ? 'Password sbagliata, oppure il database non è ancora attivato.' : 'Nessuna connessione: riprova.';
      render();
    });
  }
  function enter(pid) { session.pid = pid; ui.pick = null; store(LS, session); render(); flush(); }
  function createPlayer(name) {
    var id = newId(), p = { n: name, t: Date.now() };
    return put('players/' + id, p).then(function () { (db.players = db.players || {})[id] = p; return id; });
  }

  // ---------- serata ----------
  function live() { var l = db.live; return l && l.id && l.buyin >= 0 ? l : null; }
  function pn(id) { var m = TB.mods(db); return TB.nameOf(db, m, TB.resolve(m, id)); }
  function mine() { return TB.resolve(TB.mods(db), session.pid); }
  function crowd(ids) { return ids.length + (ids.length === 1 ? ' giocatore' : ' giocatori'); }
  function stakes(o) { return 'buy-in ' + eur(+o.buyin) + (+o.bounty > 0 ? ', taglia ' + eur(+o.bounty) : ', senza taglie'); }
  function nightOf(o) { return 'partita del ' + itDate(o.d); }
  function selected() {
    var m = TB.mods(db);
    return Object.keys(ui.sel || {}).filter(function (id) { return ui.sel[id] && db.players && db.players[id] && TB.resolve(m, id) === id; });
  }
  function openNight() {
    var buyin = cents(ui.open.buyin || String(lastBuyin() / 100));
    if (!buyin) return toast('Inserisci la quota di iscrizione.');
    if (!ui.open.d) return toast('Scegli la data.');
    var bounty = cents(ui.open.bounty || String(lastBounty() / 100));
    if (bounty === null || bounty >= buyin) return toast('La taglia deve essere più bassa della quota (0 = senza taglie).');
    var ids = selected();
    if (ids.length < 2) return toast('Scegli almeno due giocatori.');
    if (ui.busy) return;
    ui.busy = true;
    req('GET', root() + '/live').then(function (l) {
      if (l && l.id) { toast('C\'è già una serata aperta.'); return refresh(); }
      var s = {}; ids.forEach(function (id) { s[id] = { r: 0 }; });
      var night = { id: newId(), d: ui.open.d, where: ui.open.where.trim().slice(0, 30), buyin: buyin, bounty: bounty, s: s };
      return put('live', night).then(function () {
        logOp('ha avviato una partita il ' + itDate(night.d) + (night.where ? ' a casa di ' + night.where : '') + ' con ' + crowd(ids) + ' (' + ids.map(pn).join(', ') + '; ' + stakes(night) + ')');
        ui.open = { d: today(), where: '', buyin: '', bounty: '' }; ui.sel = null; ui.newName = ''; resetClose(); return refresh();
      });
    }).catch(fail).then(function () { ui.busy = false; });
  }
  function addPick() {
    var name = ui.newName.replace(/\s+/g, ' ').trim().slice(0, 16);
    if (!name) return toast('Scrivi il nome.');
    var pid = findByName(db, name);
    (pid ? Promise.resolve(pid) : createPlayer(name).then(function (id) { logOp('ha aggiunto il nuovo giocatore ' + name); return id; })).then(function (id) {
      ui.newName = ''; ui.sel = ui.sel || {}; ui.sel[id] = true; render();
    }).catch(fail);
  }
  function lastBuyin() { var g = TB.games(db, TB.mods(db)); return g.length ? g[g.length - 1].buyin : 500; }
  function lastBounty() { var g = TB.games(db, TB.mods(db)); return g.length ? +g[g.length - 1].bounty || 0 : 0; }
  function resetClose() { ui.closing = false; ui.order = []; ui.prizes = {}; ui.note = ''; ui.hu = { w: [], l: [], b: [] }; ui.slot = 'w'; ui.rank = ''; }
  function entries(l) { return Object.keys(l.s || {}).reduce(function (a, k) { return a + 1 + (+l.s[k].r || 0); }, 0); }
  function koSum(l) { return Object.keys(l.s || {}).reduce(function (a, k) { return a + (+l.s[k].k || 0); }, 0); }
  function seatIds() { var l = live(); return l ? Object.keys(l.s || {}).map(safeId) : []; }
  function sit(pid) {
    var l = live(); if (!l || (l.s && l.s[pid])) return;
    ui.order = []; ui.prizes = {};
    (l.s = l.s || {})[pid] = { r: 0 }; render();
    put('live/s/' + pid, { r: 0 }).then(function () {
      logOp(pid === mine() ? 'si è seduto al tavolo della ' + nightOf(l) : 'ha aggiunto ' + pn(pid) + ' alla ' + nightOf(l));
      return refresh(true);
    }).catch(function (e) { fail(e); refresh(true); });
  }
  function addName() {
    var name = ui.newName.replace(/\s+/g, ' ').trim().slice(0, 16);
    if (!name) return toast('Scrivi il nome.');
    var pid = findByName(db, name);
    (pid ? Promise.resolve(pid) : createPlayer(name).then(function (id) { logOp('ha aggiunto il nuovo giocatore ' + name); return id; })).then(function (id) {
      ui.newName = '';
      if (seatIds().indexOf(id) >= 0) { toast(name + ' è già seduto.'); return render(); }
      sit(id);
    }).catch(fail);
  }
  function potOf(l) { return (l.buyin - (+l.bounty || 0)) * entries(l); }
  function prizeValues(l) {
    var def = TB.prizes(potOf(l), seatIds().length);
    var len = Math.min(3, ui.order.length);
    var out = [];
    for (var i = 0; i < len; i++) {
      var typed = ui.prizes[i];
      out.push(typed === undefined ? (def[i] || 0) : (cents(typed) === null ? 0 : cents(typed)));
    }
    return out;
  }
  function saveGame() {
    var l = live(); if (!l) return;
    var pot = potOf(l), pv = prizeValues(l), need = TB.prizes(pot, seatIds().length).length;
    if (ui.order.length < need) return toast('Indica almeno ' + (need === 1 ? 'il vincitore.' : 'i primi ' + need + ' classificati.'));
    if (pv.reduce(function (a, b) { return a + b; }, 0) !== pot) return toast('I premi devono fare in tutto ' + eur(pot) + '.');
    var missing = entries(l) - 1 - koSum(l);
    if (l.bounty > 0 && missing) return toast(missing > 0 ? 'Mancano ' + missing + ' eliminazioni: assegnale qui sotto.' : 'Ci sono ' + -missing + ' eliminazioni di troppo.');
    var h = ui.hu, bad = TB.handError(h.w, h.l, h.b);
    if (bad) return toast(bad);
    var s = {};
    seatIds().forEach(function (id) {
      var i = ui.order.indexOf(id), seat = { r: +l.s[id].r || 0, prize: i >= 0 && i < pv.length ? pv[i] : 0 };
      if (i >= 0) seat.pos = i + 1;
      if (l.bounty > 0) seat.k = +l.s[id].k || 0;
      s[id] = seat;
    });
    var game = { d: l.d, where: l.where || '', buyin: l.buyin, bounty: +l.bounty || 0, note: ui.note.trim().slice(0, 140), by: session.name, t: Date.now(), s: s };
    if (h.w.length) game.hu = { w: h.w.join(''), l: h.l.join(''), b: h.b.join('') };
    var box = (read(LS + '-outbox') || []).filter(function (x) { return x.id !== l.id; });
    var ids = seatIds(), rebuys = entries(l) - ids.length;
    var text = 'ha chiuso la ' + nightOf(l) + ' con ' + crowd(ids) + ' (' + ids.map(pn).join(', ') + '; ' + stakes(l) + (rebuys ? ', rientri: ' + rebuys : '') + '). Vincitore: ' + pn(ui.order[0]) + ', premio ' + eur(pv[0] || 0);
    box.push({ key: session.key, id: l.id, game: game, text: text, who: { by: session.pid, n: session.name } });
    store(LS + '-outbox', box);
    resetClose(); ui.view = 'classifica';
    render(); toast('Salvataggio in corso…'); flush();
  }

  // ---------- amministratore ----------
  function admin(mod, text) {
    if (!ui.admin) return toast('Scrivi prima il codice amministratore.');
    TBR.adminKey(ui.admin).then(function (A) {
      return req('PUT', 'boccioUnlock/' + A, { '.sv': 'timestamp' }).then(function () {
        mod.t = Date.now(); mod.by = session.name;
        return put('mods/' + newId(), mod);
      }).then(function () { logOp(text); toast('Fatto.'); ui.confirm = ''; ui.ask = null; return refresh().then(render); });
    }).catch(function (e) { toast(e.denied ? 'Codice amministratore sbagliato.' : 'Nessuna connessione.'); });
  }

  function erase(id) {
    var g = (db.games || {})[id], p = (db.pays || {})[id], text = 'ha cancellato una registrazione';
    if (g) {
      var ids = Object.keys(g.s || {}), win = ids.filter(function (x) { return +g.s[x].pos === 1; })[0];
      text = 'ha cancellato la ' + nightOf(g) + ' (' + crowd(ids) + (win ? ', vinta da ' + pn(win) : '') + ')';
    } else if (p) text = 'ha annullato il pagamento ' + pn(p.f) + ' → ' + pn(p.to) + ' di ' + eur(+p.c);
    admin({ k: 'void', a: id }, text);
  }

  // ---------- disegno ----------
  var VIEWS = [['serata', '♠', 'Serata'], ['classifica', '♛', 'Classifica'], ['cassa', '€', 'Cassa'], ['storico', '♣', 'Storico'], ['profili', '♦', 'Profili'], ['operazioni', '✎', 'Operazioni']];
  function render() {
    seen = signature();
    var logged = !!(session && session.pid);
    nav.hidden = who.hidden = !logged;
    if (/[?&]setup/.test(location.search)) { nav.hidden = who.hidden = true; return renderSetup(); }
    if (!logged) return ui.pick ? renderPick() : renderLogin();
    var m = TB.mods(db), me = TB.resolve(m, session.pid);
    session.name = db.players && db.players[me] ? TB.nameOf(db, m, me) : session.name;
    if (!who.dataset.sure) who.textContent = session.name + ' · esci';
    nav.innerHTML = VIEWS.map(function (v) { return '<button type="button" data-act="view" data-v="' + v[0] + '"' + (ui.view === v[0] ? ' aria-current="page"' : '') + '><b aria-hidden="true">' + v[1] + '</b>' + v[2] + '</button>'; }).join('');
    var st = TB.stats(db), pending = (read(LS + '-outbox') || []).length;
    var warn = (offline ? '<div class="box"><p class="err">Sei senza rete: i dati potrebbero non essere aggiornati.</p></div>' : '') +
      (pending ? '<div class="box"><p class="err">' + pending + ' partita salvata sul telefono e non ancora inviata. Tieni aperta questa pagina.</p><button class="btn" data-act="flush">Riprova ora</button></div>' : '');
    app.innerHTML = warn + (!loaded ? '<div class="box"><p class="sub">Carico i dati…</p></div>' : ({ serata: vNight, classifica: vRank, cassa: vCash, storico: vHistory, profili: vProfiles, operazioni: vOps })[ui.view](st, m));
  }

  function renderLogin() {
    app.innerHTML = '<div class="box"><h2>Siediti al tavolo</h2><p class="sub">Usa sempre lo stesso nome.</p>' +
      '<label class="lbl">Il tuo nome<input data-f="login.name" maxlength="16" autocomplete="nickname" value="' + esc(ui.login.name) + '"></label>' +
      '<label class="lbl">Password del gruppo<input data-f="login.pw" type="password" autocomplete="current-password" value="' + esc(ui.login.pw) + '"></label>' +
      '<p class="err">' + esc(ui.error) + '</p><button class="btn gold big" data-act="login">Entra</button></div>';
  }
  function renderPick() {
    var m = TB.mods(db), ids = Object.keys(db.players || {}).map(safeId).filter(function (id) { return TB.resolve(m, id) === id; })
      .sort(function (a, b) { return TB.nameOf(db, m, a).localeCompare(TB.nameOf(db, m, b)); });
    app.innerHTML = '<div class="box"><h2>Nome nuovo: ' + esc(ui.pick) + '</h2><p class="sub">Se hai già giocato con un altro nome, tocca il tuo.</p>' +
      ids.map(function (id) { var n = TB.nameOf(db, m, id); return '<button class="btn row" data-act="iam" data-id="' + id + '">' + chip(id, n, true) + '<span>' + esc(n) + '</span></button>'; }).join('') +
      '<button class="btn gold big" data-act="imnew">No, sono un giocatore nuovo</button></div>';
  }

  function vNight(st, m) {
    var l = live(), name = function (id) { return TB.nameOf(db, m, TB.resolve(m, id)); };
    if (!l) {
      ui.closing = false;
      if (!ui.sel) { ui.sel = {}; ui.sel[TB.resolve(m, session.pid)] = true; }
      var all = Object.keys(db.players || {}).map(safeId).filter(function (id) { return TB.resolve(m, id) === id; })
        .sort(function (a, b) { return name(a).localeCompare(name(b)); });
      var n = selected().length;
      return '<div class="box"><h2>Nuova serata</h2><p class="sub">Per una partita già giocata, cambia la data.</p><div class="two">' +
        '<label class="lbl">Data<input type="date" data-f="open.d" value="' + esc(ui.open.d) + '"></label>' +
        '<label class="lbl">Quota (€)<input inputmode="decimal" data-f="open.buyin" value="' + esc(ui.open.buyin || String(lastBuyin() / 100)) + '"></label></div>' +
        '<div class="two"><label class="lbl">Taglia (€)<input inputmode="decimal" data-f="open.bounty" value="' + esc(ui.open.bounty || String(lastBounty() / 100)) + '"></label>' +
        '<label class="lbl">A casa di<input maxlength="30" data-f="open.where" value="' + esc(ui.open.where) + '"></label></div>' +
        '<p class="sub">Taglia: la parte di quota che va a chi elimina. 0 = senza taglie.</p>' +
        '</div><div class="box"><h2>Chi gioca</h2><p class="sub">Tocca i nomi di chi è al tavolo.</p><div class="picks">' +
        all.map(function (id) { return '<button type="button" class="btn small" data-act="pick" data-id="' + id + '" aria-pressed="' + !!ui.sel[id] + '">' + esc(name(id)) + '</button>'; }).join('') + '</div>' +
        '<div class="row"><input class="grow" style="width:auto" data-f="newName" maxlength="16" placeholder="Nome nuovo" aria-label="Nome nuovo" value="' + esc(ui.newName) + '"><button class="btn" data-act="addpick">Aggiungi</button></div></div>' +
        '<button class="btn gold big" data-act="open"' + (n < 2 ? ' disabled' : '') + '>Avvia partita (' + n + (n === 1 ? ' giocatore)' : ' giocatori)') + '</button>';
    }
    var ids = seatIds(), pot = potOf(l);
    if (ui.closing) return vClose(l, ids, pot, name);
    var seats = ids.map(function (id, i) {
      var a = Math.PI / 2 + 2 * Math.PI * i / ids.length;
      return '<div class="seat" style="left:' + (50 + 39 * Math.cos(a)).toFixed(1) + '%;top:' + (50 + 37 * Math.sin(a)).toFixed(1) + '%">' + chip(id, name(id), true) + '<span>' + esc(name(id)) + '</span></div>';
    }).join('');
    var seatedPeople = ids.map(function (id) { return TB.resolve(m, id); });
    var others = Object.keys(db.players || {}).map(safeId).filter(function (id) { return TB.resolve(m, id) === id && seatedPeople.indexOf(id) < 0; })
      .sort(function (a, b) { return name(a).localeCompare(name(b)); });
    var meSeated = seatedPeople.indexOf(TB.resolve(m, session.pid)) >= 0;
    return '<div class="box"><h2>Serata del ' + itDate(l.d) + '</h2><p class="sub">' + (l.where ? 'A casa di ' + esc(l.where) + ' · ' : '') + 'quota e rientro ' + eur(l.buyin) + (l.bounty > 0 ? ', di cui taglia ' + eur(l.bounty) : '') + '</p>' +
      '<div class="table"><div class="oval"></div><div class="pot"><small>Montepremi</small><b>' + eur(pot) + '</b><small>' + ids.length + ' al tavolo</small>' + (l.bounty > 0 ? '<small>+ taglie ' + eur(l.bounty * entries(l)) + '</small>' : '') + '</div>' + seats + '</div>' +
      (meSeated ? '' : '<button class="btn gold big" data-act="sit" data-id="' + TB.resolve(m, session.pid) + '">Mi siedo</button>') + '</div>' +
      '<div class="box"><h2>' + (l.bounty > 0 ? 'Rientri ed eliminazioni' : 'Rientri') + '</h2><div>' + ids.map(function (id) {
        var r = +l.s[id].r || 0;
        return '<div class="line col"><div class="row"><span class="grow nm">' + esc(name(id)) + '<span class="meta">ha messo ' + eur(l.buyin * (1 + r)) + '</span></span>' +
          '<button class="btn step danger" data-act="stand" data-id="' + id + '" aria-label="Togli ' + esc(name(id)) + ' dal tavolo">×</button></div>' +
          '<div class="row">' + stepper(id, name(id), 'r', 'Rientri', r) + (l.bounty > 0 ? stepper(id, name(id), 'k', 'Eliminati', +l.s[id].k || 0) : '') + '</div></div>';
      }).join('') + '</div></div>' +
      '<div class="box"><h2>Aggiungi al tavolo</h2>' + (others.length ? '<div class="row">' + others.map(function (id) { return '<button class="btn small" data-act="sit" data-id="' + id + '">+ ' + esc(name(id)) + '</button>'; }).join('') + '</div>' : '') +
      '<div class="row"><input class="grow" style="width:auto" data-f="newName" maxlength="16" placeholder="Nome nuovo" aria-label="Nome nuovo" value="' + esc(ui.newName) + '"><button class="btn" data-act="addname">Aggiungi</button></div></div>' +
      '<button class="btn gold big" data-act="closing"' + (ids.length < 2 ? ' disabled' : '') + '>Chiudi la partita</button>' +
      '<button class="btn danger" data-act="drop">' + (ui.confirm === 'drop' ? 'Tocca ancora per annullare la serata' : 'Annulla la serata') + '</button>';
  }
  function stepper(id, name, field, label, v) {
    function b(d, sign, off) { return '<button class="btn step" data-act="count" data-id="' + id + '" data-k="' + field + '" data-d="' + d + '" aria-label="' + label + ' di ' + esc(name) + ': ' + sign + '"' + (off ? ' disabled' : '') + '>' + sign + '</button>'; }
    return '<span class="counter"><small>' + label + '</small>' + b(-1, '−', !v) + '<span class="money">' + v + '</span>' + b(1, '+') + '</span>';
  }
  var RANKS = 'AKQJT98765432', SUITS = { s: '♠', h: '♥', d: '♦', c: '♣' };
  function card(c) { return '<span class="pc' + (c[1] === 'h' || c[1] === 'd' ? ' red' : '') + '">' + (c[0] === 'T' ? '10' : c[0]) + SUITS[c[1]] + '</span>'; }
  function cardsHtml(str) { return str.match(/../g).map(card).join(''); }
  function vHands() {
    var h = ui.hu, used = h.w.concat(h.l, h.b);
    function row(k, label, max) {
      var slots = '';
      for (var i = 0; i < max; i++) slots += h[k][i] ? '<button type="button" class="slot" data-act="uncard" data-k="' + k + '" data-i="' + i + '" aria-label="Togli carta">' + card(h[k][i]) + '</button>' : '<button type="button" class="slot empty" data-act="slot" data-k="' + k + '" aria-label="Scegli carta: ' + label + '"></button>';
      return '<div class="hand' + (ui.slot === k ? ' on' : '') + '"><button type="button" class="handname" data-act="slot" data-k="' + k + '">' + label + '</button><span class="slots">' + slots + '</span></div>';
    }
    return '<div class="box"><h2>Ultima mano del testa a testa</h2><p class="sub">Facoltativa. Scegli la riga, poi il valore e il seme.</p>' +
      row('w', 'Vincente', 2) + row('l', 'Perdente', 2) + row('b', 'Tavolo', 5) +
      '<div class="ranks">' + RANKS.split('').map(function (r) { return '<button type="button" class="btn small" data-act="rank" data-v="' + r + '" aria-pressed="' + (ui.rank === r) + '">' + (r === 'T' ? '10' : r) + '</button>'; }).join('') + '</div>' +
      '<div class="seg">' + Object.keys(SUITS).map(function (s) { return '<button type="button" class="suit' + (s === 'h' || s === 'd' ? ' red' : '') + '" data-act="suit" data-v="' + s + '" aria-label="' + { s: 'picche', h: 'cuori', d: 'quadri', c: 'fiori' }[s] + '"' + (!ui.rank || used.indexOf(ui.rank + s) >= 0 ? ' disabled' : '') + '>' + SUITS[s] + '</button>'; }).join('') + '</div></div>';
  }
  function vClose(l, ids, pot, name) {
    ui.order = ui.order.filter(function (id) { return ids.indexOf(id) >= 0; });
    var pv = prizeValues(l), sum = pv.reduce(function (a, b) { return a + b; }, 0);
    var missing = entries(l) - 1 - koSum(l);
    var koBox = l.bounty > 0 ? '<div class="box"><h2>Chi ha eliminato</h2><p class="sub">' + (missing > 0 ? 'Mancano ' + missing + ' eliminazioni.' : missing < 0 ? 'Ci sono ' + -missing + ' eliminazioni di troppo.' : 'Tutte assegnate. Al vincitore va anche la propria taglia.') + '</p><div>' +
      ids.map(function (id) { return '<div class="line"><span class="grow nm">' + esc(name(id)) + '</span>' + stepper(id, name(id), 'k', 'Eliminati', +l.s[id].k || 0) + '</div>'; }).join('') + '</div></div>' : '';
    return '<div class="box"><h2>Ordine di arrivo</h2><p class="sub">Tocca i nomi: prima il vincitore, poi il secondo e così via.</p>' +
      ids.map(function (id) {
        var i = ui.order.indexOf(id);
        return '<button class="btn row" data-act="place" data-id="' + id + '" aria-pressed="' + (i >= 0) + '"><span class="pos">' + (i >= 0 ? (i + 1) + '°' : '·') + '</span>' + chip(id, name(id), true) + '<span>' + esc(name(id)) + '</span></button>';
      }).join('') + '<button class="btn small" data-act="reorder">Ricomincia l\'ordine</button></div>' +
      koBox + '<div class="box"><h2>Premi</h2><p class="sub">Montepremi ' + eur(pot) + (l.bounty > 0 ? ', taglie a parte' : '') + '. Puoi cambiare gli importi.</p>' +
      pv.map(function (v, i) { return '<label class="lbl">' + (i + 1) + '° · ' + esc(name(ui.order[i])) + ' (€)<input inputmode="decimal" data-f="prize.' + i + '" data-re="1" value="' + esc(ui.prizes[i] !== undefined ? ui.prizes[i] : String(v / 100)) + '"></label>'; }).join('') +
      (pv.length ? '<p class="err">' + (sum === pot ? '' : 'Ora i premi fanno ' + eur(sum) + ' invece di ' + eur(pot) + '.') + '</p>' : '') +
      '</div>' + vHands() + '<div class="box"><label class="lbl">Note sulla serata (facoltative)<input maxlength="140" data-f="note" value="' + esc(ui.note) + '"></label>' +
      '<button class="btn gold big" data-act="save">Salva la partita</button><button class="btn" data-act="back">Torna al tavolo</button></div>';
  }

  function vRank(st, m) {
    var rows = TB.rank(st.players, ui.sort), games = TB.games(db, m);
    if (!rows.length) return '<div class="box"><h2>Classifica</h2><p class="sub">Nessuna partita salvata. La classifica nasce alla prima serata chiusa.</p></div>';
    var q = rows.filter(function (p) { return p.qualified; });
    var best = q.slice().sort(function (a, b) { return b.net - a.net; })[0], worst = q.slice().sort(function (a, b) { return a.net - b.net; })[0];
    var reb = rows.slice().sort(function (a, b) { return b.rebuys - a.rebuys; })[0];
    function award(pip, red, title, p, detail) { return '<div class="playcard' + (red ? ' red' : '') + '"><span class="pip" aria-hidden="true">' + pip + '</span><small>' + title + '</small><b>' + (p ? esc(p.name) : '—') + '</b><small>' + (p ? detail : 'da assegnare') + '</small></div>'; }
    var sharkOk = q.length >= 2 && best.net > 0, fishOk = q.length >= 2 && worst.net < 0;
    var hunter = rows.slice().sort(function (a, b) { return b.kos - a.kos; })[0];
    var max = Math.max.apply(null, rows.map(function (p) { return Math.abs(p.net); })) || 1;
    var pos = 0, dec = rows.some(function (p) { return p.net % 100; }) ? 2 : 0;
    var bal = function (c) { return (c > 0 ? '+' : c < 0 ? '−' : '') + (Math.abs(c) / 100).toLocaleString('it-IT', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + ' €'; };
    return '<div class="awards">' + award('♠', false, 'Lo squalo', sharkOk ? best : null, sharkOk ? signed(best.net) : '') +
      award('♥', true, 'Il pollo', fishOk ? worst : null, fishOk ? signed(worst.net) : '') +
      award('♦', true, 'Re dei rientri', reb.rebuys ? reb : null, reb.rebuys + (reb.rebuys === 1 ? ' rientro' : ' rientri')) +
      award('♣', false, 'Il cacciatore', hunter.kos ? hunter : null, hunter.kos + (hunter.kos === 1 ? ' eliminato' : ' eliminati')) + '</div>' +
      (q.length < 2 ? '<p class="sub">Squalo e pollo si assegnano quando almeno due giocatori arrivano a ' + TB.MIN_GAMES + ' partite.</p>' : '') +
      '<div class="box"><h2>Chi è sopra e chi è sotto</h2><p class="sub">Saldo in € = premi e taglie − quote e rientri. Fonte: partite salvate nel tabellone, ' + games.length + (games.length === 1 ? ' partita, ' : ' partite, ') + (games[0].d === games[games.length - 1].d ? 'il ' + itDate(games[0].d) : 'dal ' + itDate(games[0].d) + ' al ' + itDate(games[games.length - 1].d)) + '.</p>' +
      '<div class="seg" role="group" aria-label="Ordina per">' + [['net', 'Saldo'], ['roi', 'Resa'], ['wins', 'Vittorie']].map(function (s) { return '<button class="btn small" data-act="sort" data-v="' + s[0] + '" aria-pressed="' + (ui.sort === s[0]) + '">' + s[1] + '</button>'; }).join('') + '</div><div>' +
      rows.map(function (p) {
        var w = (Math.abs(p.net) / max * 50).toFixed(1);
        var extra = ui.sort === 'roi' ? 'resa ' + Math.round(p.roi * 100) + '% · ' : '';
        var streak = Math.abs(p.streak) >= 2 ? ' · ' + Math.abs(p.streak) + (p.streak > 0 ? ' serate in utile' : ' serate in perdita') : '';
        return '<div class="line"><span class="pos">' + (p.qualified ? ++pos : '·') + '</span>' + chip(p.id, p.name, true) + '<span class="grow"><span class="row"><span class="grow nm">' + esc(p.name) + '</span><span class="money ' + cls(p.net) + '">' + bal(p.net) + '</span></span>' +
          '<div class="bar" aria-hidden="true"><u></u>' + (p.net ? '<i class="' + (p.net > 0 ? 'p' : 'n') + '" style="width:' + w + '%"></i>' : '') + '</div>' +
          '<span class="meta">' + extra + p.games + (p.games === 1 ? ' partita' : ' partite') + ' · ' + p.wins + (p.wins === 1 ? ' vittoria' : ' vittorie') + streak + (p.qualified ? '' : ' · in rodaggio ' + p.games + '/' + TB.MIN_GAMES) + '</span></span></div>';
      }).join('') + '</div><p class="sub">Fonte: partite salvate in questo tabellone.</p>' +
      '<details><summary>Tutti i numeri</summary><div class="scroll"><table><tr><th>Nome</th><th>Speso</th><th>Vinto</th><th>Resa</th><th>A premio</th><th>Posto medio</th><th>Rientri</th><th>Eliminati</th></tr>' +
      rows.map(function (p) { return '<tr><td>' + esc(p.name) + '</td><td>' + eur(p.spent) + '</td><td>' + eur(p.won) + '</td><td>' + Math.round(p.roi * 100) + '%</td><td>' + p.itm + '/' + p.games + '</td><td>' + (p.avgPos ? p.avgPos.toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '—') + '</td><td>' + p.rebuys + '</td><td>' + p.kos + '</td></tr>'; }).join('') +
      '</table></div><p class="sub">Resa = saldo diviso soldi spesi. Posto medio solo sulle partite con piazzamento indicato.</p></details></div>';
  }

  function vCash(st, m) {
    var list = TB.settle(st.players), name = function (id) { return TB.nameOf(db, m, TB.resolve(m, id)); };
    var done = TB.pays(db, m).slice().reverse();
    return '<div class="box"><h2>Chi deve pagare chi</h2><p class="sub">Somma di tutte le serate, con il minor numero di passaggi.</p>' +
      (list.length ? list.map(function (x, i) {
        var k = 'pay' + x.f + x.to + x.c;
        return '<div class="line"><span class="grow"><span class="nm">' + esc(name(x.f)) + ' → ' + esc(name(x.to)) + '</span><span class="meta money">' + eur(x.c) + '</span></span><button class="btn small" data-act="pay" data-i="' + i + '" data-k="' + k + '">' + (ui.confirm === k ? 'Confermi?' : 'Segna pagato') + '</button></div>';
      }).join('') : '<p class="sub">Tutti in pari.</p>') + '</div>' +
      (done.length ? '<div class="box"><h2>Già saldato</h2>' + done.map(function (p) {
        return '<div class="line"><span class="grow"><span class="nm">' + esc(name(p.f)) + ' → ' + esc(name(p.to)) + '</span><span class="meta">' + itDate(p.d) + ' · segnato da ' + esc(p.by || '?') + '</span></span><span class="money">' + eur(+p.c) + '</span>' +
          (ui.admin ? '<button class="btn small danger" data-act="void" data-id="' + safeId(p.id) + '">' + (ui.confirm === p.id ? 'Confermi?' : 'Annulla') + '</button>' : '') + '</div>';
      }).join('') + '</div>' : '');
  }

  function vHistory(st, m) {
    var games = TB.games(db, m).slice().reverse(), name = function (id) { return TB.nameOf(db, m, TB.resolve(m, id)); };
    if (!games.length) return '<div class="box"><h2>Storico</h2><p class="sub">Nessuna partita salvata.</p></div>';
    return games.map(function (g) {
      var ids = Object.keys(g.s || {}).sort(function (a, b) { return (g.s[a].pos || 99) - (g.s[b].pos || 99) || name(a).localeCompare(name(b)); });
      var win = ids.filter(function (id) { return +g.s[id].pos === 1; })[0];
      var pot = ids.reduce(function (a, id) { return a + (g.buyin - (+g.bounty || 0)) * (1 + (+g.s[id].r || 0)); }, 0);
      var hu = g.hu && TB.isCards(g.hu.w, 2) && TB.isCards(g.hu.l, 2) ? g.hu : null;
      return '<div class="box"><h2>' + itDate(g.d) + (win ? ' · ♛ ' + esc(name(win)) : '') + '</h2><p class="sub">' + (g.where ? 'A casa di ' + esc(g.where) + ' · ' : '') + 'montepremi ' + eur(pot) + (g.bounty > 0 ? ' + taglie da ' + eur(+g.bounty) : '') + ' · salvata da ' + esc(g.by || '?') + '</p><div>' +
        ids.map(function (id) {
          var s = g.s[id], net = TB.seatNet(g, s);
          return '<div class="line"><span class="pos">' + (s.pos ? +s.pos + '°' : '·') + '</span><span class="grow nm">' + esc(name(id)) + (+s.r ? '<span class="meta">rientri: ' + (+s.r) + '</span>' : '') + (TB.seatBounty(g, s) ? '<span class="meta">eliminati: ' + (+s.k || 0) + ' · taglie ' + eur(TB.seatBounty(g, s)) + '</span>' : '') + '</span><span class="money ' + cls(net) + '">' + signed(net) + '</span></div>';
        }).join('') + '</div>' + (hu ? '<div class="final"><span><small>Mano vincente</small>' + cardsHtml(hu.w) + '</span><span><small>Mano perdente</small>' + cardsHtml(hu.l) + '</span>' + (hu.b && TB.isCards(hu.b, hu.b.length / 2) ? '<span><small>Tavolo</small>' + cardsHtml(hu.b) + '</span>' : '') + '</div>' : '') +
        (g.note ? '<p class="sub">Note: ' + esc(g.note) + '</p>' : '') +
        (ui.ask === g.id
          ? '<label class="lbl">Codice amministratore<input type="password" autocomplete="off" data-f="admin" value="' + esc(ui.admin) + '"></label>' +
            '<button class="btn danger" data-act="voidnow" data-id="' + safeId(g.id) + '">Cancella definitivamente</button><button class="btn" data-act="keep">Tieni la partita</button>'
          : '<button class="btn small danger" data-act="void" data-id="' + safeId(g.id) + '">' + (ui.confirm === g.id ? 'Tocca ancora per cancellare' : 'Cancella partita') + '</button>') + '</div>';
    }).join('');
  }

  function vProfiles(st, m) {
    var all = Object.keys(db.players || {}).map(safeId), name = function (id) { return TB.nameOf(db, m, id); };
    var mains = all.filter(function (id) { return TB.resolve(m, id) === id; }).sort(function (a, b) { return name(a).localeCompare(name(b)); });
    function options(sel, empty) { return '<option value="">' + empty + '</option>' + mains.map(function (id) { return '<option value="' + id + '"' + (sel === id ? ' selected' : '') + '>' + esc(name(id)) + '</option>'; }).join(''); }
    return '<div class="box"><h2>Giocatori</h2><div>' + mains.map(function (id) {
      var alias = all.filter(function (x) { return x !== id && TB.resolve(m, x) === id; });
      return '<div class="line">' + chip(id, name(id), true) + '<span class="grow nm">' + esc(name(id)) + (alias.length ? '<span class="meta">anche: ' + alias.map(function (a) { return esc(name(a)); }).join(', ') + '</span>' : '') + '</span>' +
        (ui.admin ? alias.map(function (a) { return '<button class="btn small" data-act="unmerge" data-id="' + a + '">Separa ' + esc(name(a)) + '</button>'; }).join('') : '') + '</div>';
    }).join('') + '</div></div>' +
      '<div class="box"><h2>Amministratore</h2><p class="sub">Serve per unire profili, cambiare nomi e cancellare partite o pagamenti.</p>' +
      '<label class="lbl">Codice amministratore<input type="password" autocomplete="off" data-f="admin" data-re="1" value="' + esc(ui.admin) + '"></label>' +
      (ui.admin ? '<label class="lbl">Profilo doppio<select data-f="merge.a">' + options(ui.merge.a, 'Scegli…') + '</select></label><label class="lbl">Confluisce in<select data-f="merge.b">' + options(ui.merge.b, 'Scegli…') + '</select></label><button class="btn gold" data-act="merge">Unisci i due profili</button>' +
        '<label class="lbl">Cambia nome a<select data-f="rename.a">' + options(ui.rename.a, 'Scegli…') + '</select></label><div class="row"><input class="grow" style="width:auto" maxlength="16" placeholder="Nuovo nome" aria-label="Nuovo nome" data-f="rename.b" value="' + esc(ui.rename.b) + '"><button class="btn" data-act="rename">Cambia</button></div>' : '') + '</div>' +
      '<div class="box"><h2>Copia di sicurezza</h2><button class="btn" data-act="csv">Scarica tutte le partite (CSV)</button></div>';
  }

  function vOps() {
    var waiting = opsQueue.filter(function (x) { return x.key === session.key; });
    var all = {};
    Object.keys(opsData || {}).forEach(function (k) { all[k] = opsData[k]; });
    waiting.forEach(function (x) { all[x.id] = x.op; });
    var ids = Object.keys(all).sort().reverse();
    var note = waiting.length ? '<p class="err">' + (waiting.length === 1 ? '1 operazione è' : waiting.length + ' operazioni sono') + ' solo su questo telefono: ' + (opsBlocked ? 'le regole Firebase vanno aggiornate.' : 'in attesa di invio.') + '</p>' : '';
    return '<div class="box"><h2>Operazioni giocatori</h2><p class="sub">Le più recenti in alto. Dal sito non si possono modificare né cancellare.</p>' + note +
      (ids.length ? '<div>' + ids.map(function (k) {
        var o = all[k];
        return '<div class="line col op"><span><b>' + esc(o.n) + '</b> ' + esc(o.m) + '</span><span class="meta">' + whenIt(o.t) + '</span></div>';
      }).join('') + '</div>' : '<p class="sub">' + (opsData ? 'Nessuna operazione registrata.' : 'Carico…') + '</p>') +
      (Object.keys(opsData || {}).length >= opsLimit ? '<button class="btn" data-act="more">Mostra le precedenti</button>' : '') + '</div>';
  }

  function csv() {
    var m = TB.mods(db), rows = [['data', 'casa', 'giocatore', 'posto', 'quota_eur', 'rientri', 'premio_eur', 'eliminati', 'taglie_eur', 'saldo_eur', 'mano_vincente', 'mano_perdente', 'tavolo']];
    var n = function (c) { return (c / 100).toFixed(2).replace('.', ','); };
    var t = function (v) { var s = String(v); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    TB.games(db, m).forEach(function (g) {
      Object.keys(g.s || {}).forEach(function (id) {
        var s = g.s[id];
        rows.push([t(g.d), t(g.where || ''), t(TB.nameOf(db, m, TB.resolve(m, id))), s.pos || '', n(g.buyin), +s.r || 0, n(+s.prize || 0), +s.k || 0, n(TB.seatBounty(g, s)), n(TB.seatNet(g, s)), t(g.hu && g.hu.w || ''), t(g.hu && g.hu.l || ''), t(g.hu && g.hu.b || '')]);
      });
    });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(function (r) { return r.join(';'); }).join('\r\n')], { type: 'text/csv' }));
    a.download = 'tabellone-poker.csv'; document.body.appendChild(a); a.click(); a.remove();
  }

  // ---------- attivazione (una volta sola) ----------
  var setup = { pw: '', code: '', out: '' };
  function renderSetup() {
    app.innerHTML = '<div class="box"><h2>Attiva il tabellone</h2><p class="sub">Lo fa chi gestisce il progetto Firebase, e va ripetuto solo quando cambiano le regole. Niente di quello che scrivi qui viene inviato in rete.</p>' +
      '<label class="lbl">Password del gruppo<input type="password" autocomplete="off" data-s="pw" value="' + esc(setup.pw) + '"></label>' +
      '<label class="lbl">Codice amministratore (solo tuo, almeno 8 caratteri)<input type="password" autocomplete="off" data-s="code" value="' + esc(setup.code) + '"></label>' +
      '<button class="btn gold big" data-act="rules">Crea le regole</button>' +
      (setup.out ? '<textarea readonly id="out" aria-label="Regole del database">' + esc(setup.out) + '</textarea><button class="btn" data-act="copy">Copia le regole</button>' +
        '<ol class="sub"><li>Apri <a href="https://console.firebase.google.com/project/tavolo-poker-e3ba5/database" target="_blank" rel="noopener">la console Firebase</a> → Realtime Database → Regole.</li><li>Salva in una nota il testo che c\'è ora: serve per tornare indietro.</li><li>Sostituiscilo con le regole copiate. Se il blocco "tables" di prima è diverso, tieni il tuo.</li><li>Premi Pubblica, poi <a href="./">apri il tabellone</a>.</li></ol>' : '') + '</div>';
  }
  function makeRules() {
    if (!setup.pw || setup.code.length < 8 || setup.code === setup.pw) return toast('Servono la password e un codice diverso, di almeno 8 caratteri.');
    Promise.all([TBR.groupKey(setup.pw), TBR.adminKey(setup.code)]).then(function (k) { setup.out = JSON.stringify(TBR.rules(k[0], k[1]), null, 2); render(); });
  }

  // ---------- eventi ----------
  var actions = {
    login: login,
    iam: function (d) { var m = TB.mods(db); enter(TB.resolve(m, d.id)); },
    imnew: function () { createPlayer(ui.pick).then(function (id) { enter(id); logOp('si è registrato come nuovo giocatore'); }).catch(fail); },
    pick: function (d) { ui.sel[d.id] = !ui.sel[d.id]; render(); },
    addpick: addPick,
    more: function () { opsLimit += 200; fetchOps(); },
    view: function (d) { ui.view = d.v; ui.confirm = ''; render(); window.scrollTo(0, 0); flushOps(); refresh(); },
    sort: function (d) { ui.sort = d.v; render(); },
    open: openNight,
    sit: function (d) { sit(d.id); },
    addname: addName,
    count: function (d) {
      var l = live(); if (!l || !l.s[d.id] || (d.k !== 'r' && d.k !== 'k')) return;
      var v = Math.max(0, (+l.s[d.id][d.k] || 0) + +d.d);
      l.s[d.id][d.k] = v; if (d.k === 'r') ui.prizes = {}; render();
      var what = d.k === 'r' ? (+d.d > 0 ? 'ha segnato un rientro per ' : 'ha tolto un rientro a ') : (+d.d > 0 ? 'ha segnato un\'eliminazione per ' : 'ha tolto un\'eliminazione a ');
      var text = what + pn(d.id) + ' (ora ' + v + ') nella ' + nightOf(l);
      put('live/s/' + d.id + '/' + d.k, v).then(function () { logOp(text); }).catch(fail);
    },
    slot: function (d) { ui.slot = d.k; render(); },
    rank: function (d) { ui.rank = d.v; render(); },
    suit: function (d) {
      var max = { w: 2, l: 2, b: 5 };
      if (!ui.rank) return;
      if (ui.hu[ui.slot].length >= max[ui.slot]) ui.slot = ['w', 'l', 'b'].filter(function (k) { return ui.hu[k].length < max[k]; })[0] || ui.slot;
      if (ui.hu[ui.slot].length >= max[ui.slot]) return toast('Tocca una carta per toglierla.');
      ui.hu[ui.slot].push(ui.rank + d.v); ui.rank = '';
      if (ui.hu[ui.slot].length >= max[ui.slot]) ui.slot = ui.slot === 'w' ? 'l' : 'b';
      render();
    },
    uncard: function (d) { ui.hu[d.k].splice(+d.i, 1); ui.slot = d.k; render(); },
    stand: function (d) {
      var l = live(); if (!l || !l.s[d.id]) return;
      var text = d.id === mine() ? 'si è tolto dalla ' + nightOf(l) : 'ha tolto ' + pn(d.id) + ' dalla ' + nightOf(l);
      ui.prizes = {}; delete l.s[d.id]; render();
      req('DELETE', root() + '/live/s/' + d.id).then(function () { logOp(text); return refresh(true); }).catch(function (e) { fail(e); refresh(true); });
    },
    drop: function () {
      if (ui.confirm !== 'drop') { ui.confirm = 'drop'; return render(); }
      ui.confirm = '';
      var l = live(), ids = seatIds(); if (!l) return render();
      var text = 'ha annullato la ' + nightOf(l) + ' con ' + crowd(ids) + ' (' + ids.map(pn).join(', ') + ')';
      req('DELETE', root() + '/live').then(function () { logOp(text); return refresh(); }).catch(fail);
    },
    closing: function () { resetClose(); ui.closing = true; render(); window.scrollTo(0, 0); },
    back: function () { ui.closing = false; render(); },
    place: function (d) { var i = ui.order.indexOf(d.id); if (i >= 0) ui.order.splice(i, 1); else ui.order.push(d.id); ui.prizes = {}; render(); },
    reorder: function () { ui.order = []; ui.prizes = {}; render(); },
    save: saveGame,
    flush: flush,
    pay: function (d) {
      if (ui.confirm !== d.k) { ui.confirm = d.k; return render(); }
      ui.confirm = '';
      refresh().then(function () {
        var x = TB.settle(TB.stats(db).players)[+d.i];
        if (!x || 'pay' + x.f + x.to + x.c !== d.k) { toast('I conti sono cambiati: ricontrolla.'); return render(); }
        return put('pays/' + newId(), { f: x.f, to: x.to, c: x.c, d: today(), by: session.name, t: Date.now() }).then(function () { logOp('ha segnato pagato: ' + pn(x.f) + ' → ' + pn(x.to) + ', ' + eur(x.c)); return refresh().then(render); });
      }).catch(fail);
    },
    void: function (d) {
      if (!ui.admin && (db.games || {})[d.id]) { ui.ask = d.id; return render(); }
      if (ui.confirm !== d.id) { ui.confirm = d.id; return render(); }
      erase(d.id);
    },
    voidnow: function (d) { erase(d.id); },
    keep: function () { ui.ask = null; ui.admin = ''; render(); },
    merge: function () {
      var a = ui.merge.a, b = ui.merge.b;
      if (!a || !b || a === b) return toast('Scegli due profili diversi.');
      var g = TB.sharedGame(db, a, b);
      if (g) return toast('Impossibile: il ' + itDate(g.d) + ' hanno giocato entrambi, quindi sono due persone.');
      ui.merge = { a: '', b: '' }; admin({ k: 'merge', a: a, b: b }, 'ha unito il profilo ' + pn(a) + ' nel profilo ' + pn(b));
    },
    unmerge: function (d) { admin({ k: 'unmerge', a: d.id }, 'ha separato il profilo ' + TB.nameOf(db, TB.mods(db), d.id)); },
    rename: function () {
      var n = ui.rename.b.replace(/\s+/g, ' ').trim().slice(0, 16), a = ui.rename.a;
      if (!a || !n) return toast('Scegli il giocatore e scrivi il nome nuovo.');
      var other = findByName(db, n);
      if (other && other !== a) return toast('Quel nome è già di un altro profilo: uniscili.');
      ui.rename = { a: '', b: '' }; admin({ k: 'rename', a: a, b: n }, 'ha cambiato il nome di ' + pn(a) + ' in ' + n);
    },
    csv: csv,
    rules: makeRules,
    copy: function () {
      var t = $('out');
      (navigator.clipboard ? navigator.clipboard.writeText(setup.out) : Promise.reject()).then(function () { toast('Regole copiate.'); }).catch(function () { t.select(); toast('Seleziona il testo e copialo.'); });
    }
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]');
    if (b && !b.disabled) actions[b.dataset.act](b.dataset);
  });
  who.onclick = function () {
    if (who.dataset.sure) { delete who.dataset.sure; logout(); ui.view = 'serata'; return render(); }
    who.dataset.sure = 1; who.textContent = 'Uscire?';
    setTimeout(function () { delete who.dataset.sure; if (session) who.textContent = session.name + ' · esci'; }, 3000);
  };
  document.addEventListener('input', function (e) {
    var f = e.target.dataset.f, s = e.target.dataset.s, v = e.target.value;
    if (s) setup[s] = v;
    if (!f) return;
    var p = f.split('.');
    if (p[0] === 'prize') ui.prizes[p[1]] = v; else if (p[1]) ui[p[0]][p[1]] = v; else ui[p[0]] = v;
  });
  // A campo finito si ridisegna (totale premi, comandi amministratore), senza rubare il tocco in corso.
  document.addEventListener('change', function (e) { if (e.target.dataset.re) setTimeout(render, 250); });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter') return;
    var f = e.target.dataset && e.target.dataset.f;
    if (f === 'login.pw' || f === 'login.name') login();
    else if (f === 'newName') { if (live()) addName(); else addPick(); }
    else if (e.target.tagName === 'INPUT') e.target.blur();
  });

  session = read(LS);
  if (!session || !session.key || !session.pid) session = null;
  render();
  if (session) refresh().then(flush);
  setInterval(function () { if (!document.hidden && session && session.pid && loaded) refresh(true); }, 4000);
  setInterval(function () { if (!document.hidden && session && session.pid) { refresh(); flush(); } }, 30000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh().then(flush); });
  window.addEventListener('online', function () { refresh().then(flush); });
})();
