/* Access gate. Notes and mock papers are shipped encrypted (AES-GCM).
   The level key is wrapped under each access code of that level or higher in the same
   stream (G1, G2 or G3), so a G2 Sec 3 code also opens G2 Sec 1 and 2, but never pages of another stream.
   A code looks like S3-G2-ABCDE-FGHIJ; only the last 10 characters are the secret. We keep only the PBKDF2-derived code key in
   localStorage, never the code itself. SALT and ITER must match build.py. */
(function () {
  var cfgEl = document.getElementById('ma-enc');
  if (!cfgEl) return;
  var cfg = JSON.parse(cfgEl.textContent);
  var SALT = 'matharsenal-access-v1', ITER = 200000, SK = 'ma-keys';
  var enc = new TextEncoder(), dec = new TextDecoder();
  var slot = document.getElementById('ma-slot'), lock = document.getElementById('ma-lock');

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
  /* Codes expire on the first day of a month (Singapore time); the master code never does. Progress (ma-done, ma-exam-*) is not touched. */
  function expired() { return !!cfg.exp && new Date(Date.now() + 288e5).toISOString().slice(0, 10) >= cfg.exp; }
  var EXPMSG = 'Your access code has expired (codes change on the 1st of each month). Please enter the new code for this month. Your progress is saved and will still be here.';
  /* Try one derived code key against this page's wrapped level keys. */
  function levelKey(w) {
    return crypto.subtle.importKey('raw', fromB64(w), 'AES-GCM', false, ['decrypt']).then(function (wk) {
      var i = 0;
      function next() {
        if (i >= cfg.wraps.length) return Promise.resolve(null);
        var idx = i, wr = cfg.wraps[i++];
        return crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(wr.iv) }, wk, fromB64(wr.ct)).then(function (k) { levelKey.last = (cfg.lvl || 0) + idx; levelKey.master = !!cfg.master && idx === cfg.wraps.length - 1; return k; }, function () { return next(); });
      }
      return next();
    });
  }
  function firstKey(list) {
    var i = 0;
    function next() {
      if (i >= list.length) return Promise.resolve(null);
      return levelKey(list[i++]).then(function (k) { return k || next(); });
    }
    return next();
  }
  function loadScripts(list, done) {
    var i = 0;
    (function next() {
      if (i >= list.length) { if (done) done(); return; }
      var s = document.createElement('script');
      s.src = list[i++]; s.onload = s.onerror = next; document.head.appendChild(s);
    })();
  }
  function showLock(msg) {
    document.body.classList.add('ma-locked');
    var wait = document.getElementById('ma-wait'); if (wait) wait.remove();
    (lock || slot).innerHTML =
      '<div class="lock-box"><h3>🔒 ' + cfg.name + ' is locked</h3>' +
      '<p>Enter your access code to open this page (it looks like S2-G1-XXXXX-XXXXX). A code for a higher level of the same stream also opens the lower levels.</p>' +
      '<form id="ma-form"><input id="ma-code" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Access code" aria-label="Access code">' +
      '<button class="done-btn" type="submit">Unlock</button></form><p class="lock-msg" id="ma-msg" role="status"></p></div>';
    var msgEl = document.getElementById('ma-msg'); msgEl.textContent = msg || '';
    document.getElementById('ma-form').onsubmit = function (e) {
      e.preventDefault();
      var code = document.getElementById('ma-code').value;
      if (!norm(code)) return;
      msgEl.textContent = 'Checking…';
      derive(code).then(function (w) {
        return levelKey(w).then(function (k) {
          if (!k) { msgEl.textContent = 'That code does not open ' + cfg.name + '. Check the stream (G1, G2 or G3) and level in your code, or use the code for this level or a higher one.'; return; }
          if (expired() && !levelKey.master) { msgEl.textContent = EXPMSG; return; }
          var list = stored(); if (list.indexOf(w) < 0) list.push(w); store(list);
          try { var a = JSON.parse(localStorage.getItem('ma-access')) || {}; if (cfg.track && levelKey.last > (a[cfg.track] == null ? -1 : a[cfg.track])) a[cfg.track] = levelKey.last; localStorage.setItem('ma-access', JSON.stringify(a)); } catch (e) {}
          location.reload();
        });
      }).catch(function () { msgEl.textContent = 'Could not check the code in this browser.'; });
    };
  }
  /* A page that is already open locks itself at midnight on the expiry date (not for the master code). Answers and
     done marks are saved in the browser as they are typed, so reloading into the lock box loses nothing. */
  function watchExpiry() {
    if (!cfg.exp || levelKey.master) return;
    var done = false;
    function check() {
      if (done || !expired()) return;
      done = true;
      setTimeout(function () { location.reload(); }, 500);
    }
    setInterval(check, 15000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    window.addEventListener('pageshow', check);
  }
  function boot() {
    if (!(window.crypto && crypto.subtle)) { loadScripts(cfg.always, function () { showLock('This browser cannot open locked pages (it needs https).'); }); return; }
    firstKey(stored()).then(function (raw) {
      if (!raw) { loadScripts(cfg.always, function () { showLock(); }); return null; }
      if (expired() && !levelKey.master) { loadScripts(cfg.always, function () { showLock(EXPMSG); }); return null; }
      return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']).then(function (k) {
        return crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(cfg.iv) }, k, fromB64(cfg.ct));
      }).then(function (pt) {
        slot.innerHTML = dec.decode(pt);
        loadScripts(cfg.always.concat(cfg.unlocked));
        watchExpiry();
      });
    }).catch(function () { loadScripts(cfg.always, function () { showLock('Please enter your access code again.'); }); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
