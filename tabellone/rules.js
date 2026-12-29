// Chiavi e regole del database. La password non è mai scritta nel codice: diventa parte dell'indirizzo dei dati.
var TBR = (function () {
  function hash(text) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (b) {
      return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('').slice(0, 40);
    });
  }
  function groupKey(pw) { return hash('boccio-gruppo|' + pw); }
  function adminKey(code) { return hash('boccio-admin|' + code); }
  function rules(G, A) {
    var unlock = "root.child('boccioUnlock/" + A + "')";
    var once = function (fields) { var o = { '.write': '!data.exists()' }; if (fields) o['.validate'] = 'newData.hasChildren(' + fields + ')'; return { $id: o }; };
    var group = {
      '.read': true,
      players: once("['n','t']"),
      games: once("['d','buyin','s','t']"),
      pays: once("['f','to','c','t']"),
      ops: once("['by','n','t','m']"),
      mods: { $id: { '.write': '!data.exists() && ' + unlock + '.exists() && ' + unlock + '.val() > now - 60000' } },
      live: { '.write': true }
    };
    var r = { tables: { $code: { '.read': true, '.write': true } }, boccio: {}, boccioUnlock: {} };
    r.boccio[G] = group;
    r.boccioUnlock[A] = { '.write': true, '.validate': 'newData.val() === now' };
    return { rules: r };
  }
  return { groupKey: groupKey, adminKey: adminKey, rules: rules };
})();
if (typeof module !== 'undefined') module.exports = TBR;
