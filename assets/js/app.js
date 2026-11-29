(function () {
  var root = document.documentElement;
  function get(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  /* ----- settings: theme, font, size ----- */
  function applyTheme(t) { root.setAttribute('data-theme', t); set('ma-theme', t); mark('[data-theme-btn]', 'themeBtn', t); }
  function applyFont(f) { root.setAttribute('data-font', f); set('ma-font', f); mark('[data-font-btn]', 'fontBtn', f); }
  function applySize(px) { px = Math.max(15, Math.min(24, px)); root.style.setProperty('--fs', px + 'px'); set('ma-size', px); }
  function mark(sel, key, val) {
    document.querySelectorAll(sel).forEach(function (b) { b.setAttribute('aria-pressed', b.dataset[key] === val); });
  }
  var tr = document.body && document.body.dataset.track; if (tr) set('ma-track', tr);
  /* Show only the levels this person has a code for (saved as ma-access by the picker / lock box). */
  (function () {
    var max = null;
    try { var a = JSON.parse(get('ma-access', '{}')) || {}; if (tr && typeof a[tr] === 'number') max = a[tr] + 1; } catch (e) {}
    if (max === null) return;
    function hideAbove(sel, re) {
      document.querySelectorAll(sel).forEach(function (el) {
        var m = re.exec(el.getAttribute(el.hasAttribute('data-exam-card') ? 'data-exam-card' : el.hasAttribute('data-practice-card') ? 'data-practice-card' : 'href') || '');
        if (m && parseInt(m[1], 10) > max) el.style.display = 'none';
      });
    }
    hideAbove('.levels a, a.card[data-level-topics]', /(?:^|\/)s(\d)\/index\.html$/);
    hideAbove('[data-exam-card], [data-practice-card]', /^s(\d)-/);
  })();
  var theme = get('ma-theme', null) || (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'night' : 'paper');
  applyTheme(theme); applyFont(get('ma-font', 'serif'));
  var size = parseInt(get('ma-size', '0'), 10); if (size) applySize(size);

  document.querySelectorAll('[data-theme-btn]').forEach(function (b) { b.onclick = function () { applyTheme(b.dataset.themeBtn); }; });
  document.querySelectorAll('[data-font-btn]').forEach(function (b) { b.onclick = function () { applyFont(b.dataset.fontBtn); }; });
  function curSize() { return parseFloat(getComputedStyle(root).fontSize) || 18; }
  var minus = document.getElementById('size-minus'), plus = document.getElementById('size-plus');
  if (minus) minus.onclick = function () { applySize(Math.round(curSize()) - 1); };
  if (plus) plus.onclick = function () { applySize(Math.round(curSize()) + 1); };

  var pop = document.getElementById('settings-pop'), sbtn = document.getElementById('settings-btn');
  if (sbtn) {
    sbtn.onclick = function (e) { e.stopPropagation(); var o = pop.classList.toggle('open'); sbtn.setAttribute('aria-expanded', o); };
    document.addEventListener('click', function (e) { if (!pop.contains(e.target)) pop.classList.remove('open'); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { pop.classList.remove('open'); document.body.classList.remove('drawer-open'); } });
  }

  /* ----- drawer ----- */
  var mb = document.getElementById('menu-btn'), scrim = document.getElementById('scrim');
  if (mb) mb.onclick = function () { document.body.classList.toggle('drawer-open'); };
  if (scrim) scrim.onclick = function () { document.body.classList.remove('drawer-open'); };

  /* ----- progress (topics marked done) ----- */
  function loadDone() { try { return JSON.parse(get('ma-done', '[]')) || []; } catch (e) { return []; } }
  function saveDone(a) { set('ma-done', JSON.stringify(a)); }
  function refresh() {
    var done = loadDone();
    document.querySelectorAll('[data-topic]').forEach(function (el) { el.classList.toggle('done', done.indexOf(el.dataset.topic) > -1); });
    document.querySelectorAll('[data-level-topics]').forEach(function (el) {
      var ids = el.dataset.levelTopics.split(',').filter(Boolean);
      var n = ids.filter(function (id) { return done.indexOf(id) > -1; }).length;
      var out = el.querySelector('[data-count]'); if (out) out.textContent = n + ' / ' + ids.length + ' topics done';
      var bar = el.querySelector('.meter i'); if (bar) bar.style.width = (ids.length ? 100 * n / ids.length : 0) + '%';
    });
    var btn = document.getElementById('done-btn');
    if (btn) { var d = done.indexOf(btn.dataset.topic) > -1; btn.setAttribute('aria-pressed', d); btn.textContent = d ? '✓ Marked as done (tap to undo)' : 'Mark topic as done'; }
  }
  var dbtn = document.getElementById('done-btn');
  if (dbtn) dbtn.onclick = function () {
    var done = loadDone(), i = done.indexOf(dbtn.dataset.topic);
    if (i > -1) done.splice(i, 1); else done.push(dbtn.dataset.topic);
    saveDone(done); refresh();
  };
  refresh();

  /* ----- sidebar filter ----- */
  var f = document.getElementById('filter');
  if (f) f.oninput = function () {
    var q = f.value.trim().toLowerCase();
    document.querySelectorAll('.toc li').forEach(function (li) { li.style.display = !q || li.textContent.toLowerCase().indexOf(q) > -1 ? '' : 'none'; });
  };
  var cur = document.querySelector('.toc a[aria-current="page"]');
  if (cur && cur.scrollIntoView) { var sb = document.querySelector('.sidebar'); if (sb) sb.scrollTop = cur.offsetTop - 120; }

  /* ----- reading progress bar ----- */
  var bar = document.getElementById('progress-bar');
  if (bar) window.addEventListener('scroll', function () {
    var h = document.documentElement; var max = h.scrollHeight - h.clientHeight;
    bar.style.width = (max > 0 ? 100 * h.scrollTop / max : 0) + '%';
  }, { passive: true });

  /* ----- math ----- */
  function render() {
    if (window.renderMathInElement) renderMathInElement(document.body, {
      delimiters: [{ left: '\\[', right: '\\]', display: true }, { left: '\\(', right: '\\)', display: false }],
      throwOnError: false
    });
  }
  if (document.readyState === 'complete') render(); else window.addEventListener('load', render);
})();
