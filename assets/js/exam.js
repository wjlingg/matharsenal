/* Mock-exam engine.
   States: intro -> doing -> review.
   - No countdown unless the student chooses a time limit.
   - Answers are only revealed after "Finish paper".
   - Blank parts never reveal their answer and score 0.            */
(function () {
  var root = document.getElementById('exam');
  if (!root) return;
  var id = root.dataset.exam, KEY = 'ma-exam-' + id, suggested = parseInt(root.dataset.minutes, 10) || 90;
  var totalMarks = parseInt(root.dataset.marks, 10) || 0;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { return null; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  var S = load() || { state: 'intro', answers: {}, marks: {}, limit: 0, startedAt: 0, finishedAt: 0 };

  var parts = $$('.part', root);
  parts.forEach(function (p, i) { p.dataset.pid = 'p' + i; });
  var timerId = null;

  /* ---------- build answer boxes ---------- */
  parts.forEach(function (p) {
    var ta = document.createElement('textarea');
    ta.className = 'answer-box'; ta.rows = 2; ta.placeholder = 'Your answer (optional)';
    ta.setAttribute('aria-label', 'Your answer');
    ta.value = S.answers[p.dataset.pid] || '';
    var timer;
    ta.addEventListener('input', function () {
      S.answers[p.dataset.pid] = ta.value; clearTimeout(timer); timer = setTimeout(save, 300); updateStatus();
    });
    var q = $('.part-q', p);
    if (q) {
      var body = document.createElement('div'); body.className = 'pbody';
      while (q.firstChild) body.appendChild(q.firstChild);
      var mk = document.createElement('span'); mk.className = 'pmarks'; mk.textContent = '[' + p.dataset.marks + ']';
      q.appendChild(body); q.appendChild(mk);
    }
    (q || p).insertAdjacentElement('afterend', ta);
    var ans = $('.ans', p); if (ans) ans.hidden = true;
  });

  function isBlank(p) { return !(S.answers[p.dataset.pid] || '').trim(); }
  function attempted() { return parts.filter(function (p) { return !isBlank(p); }).length; }

  /* ---------- status bar ---------- */
  var statusEl = $('#status');
  function fmt(sec) { sec = Math.max(0, Math.round(sec)); var m = Math.floor(sec / 60), s = sec % 60; return m + ':' + (s < 10 ? '0' : '') + s; }
  function updateStatus() {
    if (S.state === 'doing') {
      var t = '';
      if (S.limit) {
        var left = S.limit * 60 - (Date.now() - S.startedAt) / 1000;
        t = left > 0 ? '<span class="pill">⏱ ' + fmt(left) + ' left</span>' : '<span class="pill late">Time is up — finish when you are ready</span>';
      }
      statusEl.innerHTML = '<span>Attempted <strong>' + attempted() + '</strong> of ' + parts.length + ' parts</span>' + t;
    } else if (S.state === 'review') {
      var sc = score();
      statusEl.innerHTML = '<span>Score <strong>' + sc + ' / ' + totalMarks + '</strong></span><span class="pill">Review &amp; self-mark</span>';
    }
  }
  function tick() {
    clearInterval(timerId);
    if (S.state === 'doing' && S.limit) timerId = setInterval(updateStatus, 1000);
  }

  /* ---------- scoring ---------- */
  function score() {
    var t = 0;
    parts.forEach(function (p) { if (!isBlank(p)) t += (S.marks[p.dataset.pid] || 0); });
    return t;
  }

  /* ---------- state rendering ---------- */
  function show(el, on) { if (el) el.hidden = !on; }
  function render() {
    var intro = $('#intro'), paper = $('#paper'), sum = $('#summary');
    show(intro, S.state === 'intro'); show(paper, S.state !== 'intro'); show(statusEl, S.state !== 'intro');
    show(sum, S.state === 'review');
    root.dataset.state = S.state;
    var fin = $('.finish-bar'); if (fin) fin.hidden = S.state !== 'doing';
    parts.forEach(function (p) {
      var ta = $('.answer-box', p), ans = $('.ans', p), mk = $('.mark-row', p), note = $('.blank-note', p);
      ta.readOnly = S.state === 'review';
      if (mk) mk.remove(); if (note) note.remove();
      if (ans) ans.hidden = true;
      if (S.state === 'review') {
        if (isBlank(p)) {
          var n = document.createElement('div'); n.className = 'blank-note';
          n.textContent = 'Left blank — answer not shown. (0 marks)'; ta.insertAdjacentElement('afterend', n);
        } else {
          if (ans) ans.hidden = false;
          var m = parseInt(p.dataset.marks, 10) || 1, row = document.createElement('div'); row.className = 'mark-row';
          row.innerHTML = '<span class="mark-label">Marks you earned:</span>';
          for (var k = 0; k <= m; k++) (function (k) {
            var b = document.createElement('button'); b.type = 'button'; b.textContent = k; b.className = 'mark-btn';
            b.setAttribute('aria-pressed', S.marks[p.dataset.pid] === k);
            b.onclick = function () { S.marks[p.dataset.pid] = k; save(); render(); };
            row.appendChild(b);
          })(k);
          var ref = ans || ta; ref.insertAdjacentElement('afterend', row);
        }
      }
    });
    if (S.state === 'review') buildSummary();
    updateStatus(); tick();
  }

  function buildSummary() {
    var sc = score(), pct = totalMarks ? Math.round(100 * sc / totalMarks) : 0;
    var blanks = parts.length - attempted();
    var unmarked = parts.filter(function (p) { return !isBlank(p) && S.marks[p.dataset.pid] === undefined; }).length;
    var took = S.finishedAt && S.startedAt ? Math.round((S.finishedAt - S.startedAt) / 60000) : 0;
    var lost = {};
    $$('.q', root).forEach(function (q) {
      var l = 0;
      $$('.part', q).forEach(function (p) { var m = parseInt(p.dataset.marks, 10) || 0; l += m - (isBlank(p) ? 0 : (S.marks[p.dataset.pid] || 0)); });
      if (l > 0) (q.dataset.topic || '').split(/\s+/).filter(Boolean).forEach(function (t) { lost[t] = (lost[t] || 0) + l; });
    });
    var rev = Object.keys(lost).sort(function (a, b) { return lost[b] - lost[a]; }).map(function (t) {
      var info = (window.TOPICS || {})[t]; if (!info) return '';
      return '<li><a href="' + info.href + '">' + info.title + '</a> <span class="muted">(' + lost[t] + ' marks lost)</span></li>';
    }).join('');
    var html = '<div class="box key"><div class="box-title">Your result</div>' +
      '<p class="big-score">' + sc + ' / ' + totalMarks + ' <span class="muted">(' + pct + '%)</span></p>' +
      '<p>Attempted ' + attempted() + ' of ' + parts.length + ' parts' + (blanks ? ' · ' + blanks + ' left blank (answers hidden)' : '') +
      (took ? ' · took about ' + took + ' min' : '') + (S.limit ? ' (limit ' + S.limit + ' min)' : '') + '.</p>' +
      (unmarked ? '<p class="warn-text">' + unmarked + ' attempted part(s) still need your mark — scroll through and choose the marks you earned.</p>' : '') +
      '</div>' +
      (rev ? '<div class="box tip"><div class="box-title">Worth revising</div><ul>' + rev + '</ul></div>' : '<div class="box def"><div class="box-title">Full marks</div><p>Nothing to revise from this paper.</p></div>') +
      '<p><button class="icon-btn" id="restart-btn">Start this paper again</button></p>';
    var sum = $('#summary'); sum.innerHTML = html;
    $('#restart-btn').onclick = function () {
      if (confirm('Start again? Your answers and marks for this paper will be cleared.')) {
        S = { state: 'intro', answers: {}, marks: {}, limit: 0, startedAt: 0, finishedAt: 0 }; save();
        parts.forEach(function (p) { var ta = $('.answer-box', p); ta.value = ''; });
        render(); window.scrollTo(0, 0);
      }
    };
  }

  /* ---------- actions ---------- */
  $('#start-btn').onclick = function () {
    var set = $('input[name="tm"]:checked').value === 'set';
    var mins = parseInt($('#tm-min').value, 10);
    S.limit = set && mins > 0 ? Math.min(mins, 600) : 0;
    S.state = 'doing'; S.startedAt = Date.now(); save(); render(); window.scrollTo(0, 0);
  };
  var dlg = $('#confirm');
  $('#finish-btn').onclick = function () {
    var blanks = parts.length - attempted();
    $('#confirm-msg').innerHTML = blanks
      ? 'You have left <strong>' + blanks + '</strong> part(s) blank. <strong>Their answers will not be shown</strong>, and they score 0. Finish anyway?'
      : 'You have attempted every part. Finish the paper and see the answers?';
    if (dlg.showModal) dlg.showModal(); else if (confirm('Finish paper? Blank parts will not have answers shown.')) doFinish();
  };
  if (dlg) dlg.addEventListener('close', function () { if (dlg.returnValue === 'ok') doFinish(); });
  function doFinish() { S.state = 'review'; S.finishedAt = Date.now(); save(); render(); window.scrollTo(0, 0); }

  window.addEventListener('beforeunload', save);
  render();
})();
