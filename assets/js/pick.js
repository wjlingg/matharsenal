/* Stream picker: asks for an access code before entering G1, G2 or G3.
   A code is accepted if it opens any level of that stream (the check value is wrapped under
   every level's code). We then keep the derived key in localStorage ('ma-keys'), exactly as
   gate.js does, so the pages inside open without asking again. SALT / ITER / norm() must
   match build.py and gate.js. */
(function () {
  var el = document.getElementById('ma-pick');
  if (!el) return;
  var cfg = JSON.parse(el.textContent);
  var SALT = 'matharsenal-access-v1', ITER = 200000, SK = 'ma-keys';
  var enc = new TextEncoder();
  var box = document.getElementById('pick-box');

  function fromB64(s) { var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function toB64(buf) { var a = new Uint8Array(buf), s = ''; for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); }
  function stored() { try { return JSON.parse(localStorage.getItem(SK)) || []; } catch (e) { return []; } }
  function store(list) { try { localStorage.setItem(SK, JSON.stringify(list)); } catch (e) {} }
  function norm(c) { var n = c.toUpperCase().replace(/[^A-Z0-9]/g, ''); return n.length > 10 ? n.slice(-10) : n; }
  function derive(code) {
    return crypto.subtle.importKey('raw', enc.encode(norm(code)), 'PBKDF2', false, ['deriveBits']).then(function (km) {
      return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(SALT), iterations: ITER }, km, 256);
    }).then(toB64);
  }
  /* Codes expire on the first day of a month (Singapore time); the master code never does. Progress is not touched. */
  function lapsed(track) { var e = cfg[track].exp; return !!e && new Date(Date.now() + 288e5).toISOString().slice(0, 10) >= e; }
  var EXPMSG = 'That code has expired (codes change on the 1st of each month). Please use the new code for this month. Your progress is saved.';
  /* Does this derived code key open any level of the stream? */
  function opens(track, w) {
    var c = cfg[track];
    return crypto.subtle.importKey('raw', fromB64(w), 'AES-GCM', false, ['decrypt']).then(function (wk) {
      var i = 0;
      function next() {
        if (i >= c.wraps.length) return false;
        var idx = i, wr = c.wraps[i++];
        return crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(wr.iv) }, wk, fromB64(wr.ct)).then(function () {
          var isMaster = !!c.master && idx === c.wraps.length - 1;
          if (lapsed(track) && !isMaster) return 'expired';
          return true;
        }, next);
      }
      return next();
    });
  }
  function anyStored(track) {
    var list = stored(), i = 0;
    function next() {
      if (i >= list.length) return Promise.resolve(false);
      return opens(track, list[i++]).then(function (ok) { return ok === true || next(); }, next);
    }
    return next();
  }
  /* Highest level (0 = Sec 1 ... 3 = Sec 4) that any stored code opens in this stream; saved so the
     stream only shows the levels this person has a code for. Cosmetic only: the encryption is the real gate. */
  function maxLevel(track) {
    var c = cfg[track], best = -1;
    return stored().reduce(function (p, w) {
      return p.then(function () {
        return crypto.subtle.importKey('raw', fromB64(w), 'AES-GCM', false, ['decrypt']).then(function (wk) {
          return c.wraps.reduce(function (q, wr, i) {
            return q.then(function () {
              return crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(wr.iv) }, wk, fromB64(wr.ct)).then(function () { var isMaster = !!c.master && i === c.wraps.length - 1; if (lapsed(track) && !isMaster) return; if (i > best) best = i; }, function () {});
            });
          }, Promise.resolve());
        });
      }).catch(function () {});
    }, Promise.resolve()).then(function () { return best; });
  }
  function go(track) {
    maxLevel(track).then(function (best) {
      try { var a = JSON.parse(localStorage.getItem('ma-access')) || {}; if (best >= 0) a[track] = best; localStorage.setItem('ma-access', JSON.stringify(a)); } catch (e) {}
      location.href = track + '/index.html';
    });
  }
  function ask(track, name) {
    box.hidden = false;
    box.innerHTML = '<h3>🔒 ' + name + '</h3><p>Enter your ' + name.split(' ')[0] + ' access code.</p>' +
      '<form id="pick-form"><input id="pick-code" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Access code" aria-label="Access code">' +
      '<button class="done-btn" type="submit">Enter</button></form><p class="lock-msg" id="pick-msg" role="status"></p>';
    var msg = document.getElementById('pick-msg');
    document.getElementById('pick-code').focus();
    document.getElementById('pick-form').onsubmit = function (e) {
      e.preventDefault();
      var code = document.getElementById('pick-code').value;
      if (!norm(code)) return;
      msg.textContent = 'Checking…';
      derive(code).then(function (w) {
        return opens(track, w).then(function (ok) {
          if (ok === 'expired') { msg.textContent = EXPMSG; return; }
          if (!ok) { msg.textContent = 'That code is not a ' + name.split(' ')[0] + ' code. Check the stream and level in it.'; return; }
          var list = stored(); if (list.indexOf(w) < 0) list.push(w); store(list);
          go(track);
        });
      }).catch(function () { msg.textContent = 'Could not check the code in this browser (it needs https).'; });
    };
  }
  /* ?enter=g2 : ask for a (higher-level) code even though this stream is already open. */
  var want = (location.search.match(/[?&]enter=([a-z0-9]+)/) || [])[1];
  if (want && cfg[want]) ask(want, cfg[want].name);
  document.querySelectorAll('[data-track-card]').forEach(function (a) {
    var t = a.dataset.trackCard;
    if (!cfg[t]) return;
    a.addEventListener('click', function (e) {
      if (!(window.crypto && crypto.subtle)) return;  /* fall through to the (locked) stream pages */
      e.preventDefault();
      anyStored(t).then(function (ok) { if (ok) go(t); else ask(t, cfg[t].name); });
    });
  });
})();
