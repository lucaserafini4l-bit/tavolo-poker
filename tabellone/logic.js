// Calcoli del tabellone: nessun accesso alla pagina o alla rete. Importi in centesimi.
var TB = (function () {
  var MIN_GAMES = 5;
  function list(o) { return Object.keys(o || {}).map(function (k) { var v = {}, s = o[k]; for (var p in s) v[p] = s[p]; v.id = k; return v; }); }
  function byTime(a, b) { return (a.t || 0) - (b.t || 0) || (a.id < b.id ? -1 : 1); }

  // Applica in ordine le modifiche dell'amministratore: unioni, separazioni, nomi, annullamenti.
  function mods(db) {
    var m = { into: {}, name: {}, voided: {} };
    list(db.mods).sort(byTime).forEach(function (x) {
      if (x.k === 'merge' && x.a !== x.b && resolve(m, x.b) !== resolve(m, x.a)) m.into[resolve(m, x.a)] = resolve(m, x.b);
      else if (x.k === 'unmerge') delete m.into[x.a];
      else if (x.k === 'rename') m.name[x.a] = x.b;
      else if (x.k === 'void') m.voided[x.a] = true;
    });
    return m;
  }
  function resolve(m, id) { var seen = {}; while (m.into[id] && !seen[id]) { seen[id] = 1; id = m.into[id]; } return id; }
  function nameOf(db, m, id) { return String(m.name[id] || (db.players && db.players[id] && db.players[id].n) || '?'); }

  function games(db, m) {
    return list(db.games).filter(function (g) { return !m.voided[g.id]; })
      .sort(function (a, b) { return String(a.d) < String(b.d) ? -1 : String(a.d) > String(b.d) ? 1 : byTime(a, b); });
  }
  function pays(db, m) { return list(db.pays).filter(function (p) { return !m.voided[p.id]; }).sort(byTime); }
  // Taglie incassate: una per ogni eliminato, più la propria per chi vince.
  function seatBounty(g, s) { return (+g.bounty || 0) * ((+s.k || 0) + (+s.pos === 1 ? 1 : 0)); }
  function seatWon(g, s) { return (+s.prize || 0) + seatBounty(g, s); }
  function seatNet(g, s) { return seatWon(g, s) - (+g.buyin || 0) * (1 + (+s.r || 0)); }
  function isCards(s, n) { return typeof s === 'string' && s.length === n * 2 && /^([AKQJT98765432][shdc])+$/.test(s); }
  // Giocatori abituali: compaiono subito, senza doverli registrare. I nuovi si aggiungono dall'app.
  var ROSTER = ['Kingserse', 'Crypto', 'Uboss', 'Trece', 'Tacos', 'Bresh', 'Chris', 'Mado', 'Joele', 'Pepoz', 'Giovi', 'Gero', 'Calesse'];
  function withRoster(db) {
    var players = db.players || (db.players = {});
    var taken = Object.keys(players).map(function (id) { return String(players[id].n).toLowerCase(); });
    ROSTER.forEach(function (n) {
      var id = 'r-' + n.toLowerCase();
      if (!players[id] && taken.indexOf(n.toLowerCase()) < 0) players[id] = { n: n, t: 0 };
    });
    return db;
  }
  // Ultima mano del testa a testa: due carte a testa, tavolo da 0 a 5, nessun doppione.
  function handError(w, l, b) {
    if (!w.length && !l.length && !b.length) return '';
    if (w.length !== 2 || l.length !== 2) return 'Servono due carte per il vincitore e due per il secondo.';
    var all = w.concat(l, b);
    if (all.some(function (c, i) { return all.indexOf(c) !== i; })) return 'La stessa carta compare due volte.';
    if (b.length && b.length < 3) return 'Sul tavolo servono almeno le tre carte del flop, oppure nessuna.';
    return '';
  }

  function stats(db) {
    var m = mods(db), P = {};
    function get(id) {
      var c = resolve(m, id);
      return P[c] || (P[c] = { id: c, name: nameOf(db, m, c), games: 0, wins: 0, kos: 0, itm: 0, spent: 0, won: 0, net: 0, rebuys: 0, posSum: 0, posN: 0, results: [], balance: 0 });
    }
    games(db, m).forEach(function (g) {
      Object.keys(g.s || {}).forEach(function (pid) {
        var s = g.s[pid], p = get(pid), r = +s.r || 0, net = seatNet(g, s);
        p.games++; p.rebuys += r; p.spent += g.buyin * (1 + r); p.won += seatWon(g, s); p.kos += +s.k || 0; p.net += net; p.balance += net;
        if (+s.pos === 1) p.wins++;
        if (+s.prize > 0) p.itm++;
        if (s.pos) { p.posSum += +s.pos; p.posN++; }
        p.results.push(net);
      });
    });
    pays(db, m).forEach(function (x) { get(x.f).balance += +x.c; get(x.to).balance -= +x.c; });
    Object.keys(P).forEach(function (id) {
      var p = P[id], n = p.results.length, k = 0, sign = n ? Math.sign(p.results[n - 1]) : 0;
      while (sign && k < n && Math.sign(p.results[n - 1 - k]) === sign) k++;
      p.streak = sign * k;
      p.roi = p.spent ? p.net / p.spent : 0;
      p.winRate = p.games ? p.wins / p.games : 0;
      p.avgPos = p.posN ? p.posSum / p.posN : null;
      p.qualified = p.games >= MIN_GAMES;
    });
    return { players: P, mods: m };
  }

  function rank(P, by) {
    var key = by === 'roi' ? 'roi' : by === 'wins' ? 'wins' : 'net';
    return Object.keys(P).map(function (k) { return P[k]; }).filter(function (p) { return p.games > 0; })
      .sort(function (a, b) { return (b.qualified - a.qualified) || (b[key] - a[key]) || (b.net - a.net) || a.name.localeCompare(b.name); });
  }

  // Pochi pagamenti: il debitore più grande paga il creditore più grande.
  function settle(P) {
    var all = Object.keys(P).map(function (k) { return { id: k, v: P[k].balance }; });
    var cred = all.filter(function (x) { return x.v > 0; }), deb = all.filter(function (x) { return x.v < 0; }).map(function (x) { return { id: x.id, v: -x.v }; });
    var out = [], big = function (a, b) { return b.v - a.v || (a.id < b.id ? -1 : 1); };
    while (cred.length && deb.length) {
      cred.sort(big); deb.sort(big);
      var c = Math.min(cred[0].v, deb[0].v);
      out.push({ f: deb[0].id, to: cred[0].id, c: c });
      cred[0].v -= c; deb[0].v -= c;
      if (!cred[0].v) cred.shift();
      if (!deb[0].v) deb.shift();
    }
    return out;
  }

  // Premi proposti, in euro interi quando il montepremi lo è; il resto va al primo.
  function prizes(pot, n) {
    var pct = n <= 3 ? [100] : n <= 6 ? [65, 35] : [50, 30, 20], unit = pot % 100 === 0 ? 100 : 1;
    var out = pct.map(function (x) { return Math.floor(pot * x / 100 / unit) * unit; });
    out[0] += pot - out.reduce(function (a, b) { return a + b; }, 0);
    return out;
  }

  // Due profili che hanno giocato la stessa partita sono per forza due persone.
  function sharedGame(db, a, b) {
    var m = mods(db);
    return games(db, m).filter(function (g) {
      var ids = Object.keys(g.s || {}).map(function (p) { return resolve(m, p); });
      return ids.indexOf(a) >= 0 && ids.indexOf(b) >= 0;
    })[0] || null;
  }

  return { MIN_GAMES: MIN_GAMES, ROSTER: ROSTER, withRoster: withRoster, list: list, mods: mods, resolve: resolve, nameOf: nameOf, games: games, pays: pays, seatNet: seatNet, seatWon: seatWon, seatBounty: seatBounty, isCards: isCards, handError: handError, stats: stats, rank: rank, settle: settle, prizes: prizes, sharedGame: sharedGame };
})();
if (typeof module !== 'undefined') module.exports = TB;
