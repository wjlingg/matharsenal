/* Practice-set engine.
   One question at a time is submitted; submitting reveals that question's answers.
   - Blank parts never reveal their answer and score 0 (same rule as the mock papers).
   - A question needs at least one attempted part before it can be submitted.
   - The summary appears once every question has been submitted.            */
(function () {
  var root = document.getElementById('practice');
  if (!root) return;
  var id = root.dataset.practice, KEY = 'ma-practice-' + id;
  var totalMarks = parseInt(root.dataset.marks, 10) || 0;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { return null; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  var S = load() || { answers: {}, marks: {}, done: {} };

  var qs = $$('.q', root);
  var parts = $$('.part', root);
  parts.forEach(function (p, i) { p.dataset.pid = 'p' + i; });
  qs.forEach(function (q, i) { q.dataset.qid = 'q' + i; });

  /* ---------- answer boxes + submit buttons ---------- */
  parts.forEach(function (p) {
    var ta = document.createElement('textarea');
    ta.className = 'answer-box'; ta.rows = 2; ta.placeholder = 'Your answer';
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
  qs.forEach(function (q) {
    var bar = document.createElement('div'); bar.className = 'submit-bar';
    var b = document.createElement('button'); b.type = 'button'; b.className = 'done-btn'; b.textContent = 'Submit this question';
    var msg = document.createElement('span'); msg.className = 'muted submit-msg';
    b.onclick = function () {
      if (!qParts(q).some(function (p) { return !isBlank(p); })) {
        msg.textContent = 'Have a go at one part first, then submit.'; return;
      }
      S.done[q.dataset.qid] = true; save(); render(); updateStatus();
    };
    bar.appendChild(b); bar.appendChild(msg); q.appendChild(bar);
  });

  function qParts(q) { return $$('.part', q); }
  function isBlank(p) { return !(S.answers[p.dataset.pid] || '').trim(); }
  function nDone() { return qs.filter(function (q) { return S.done[q.dataset.qid]; }).length; }
  function allDone() { return nDone() === qs.length; }
  function score() {
    var t = 0;
    parts.forEach(function (p) { if (S.done[p.closest('.q').dataset.qid] && !isBlank(p)) t += (S.marks[p.dataset.pid] || 0); });
    return t;
  }

  /* ---------- status bar ---------- */
  var statusEl = $('#status');
  function updateStatus() {
    var n = nDone(), pct = Math.round(100 * n / qs.length);
    statusEl.innerHTML = '<span>Submitted <strong>' + n + '</strong> of ' + qs.length + ' questions</span>' +
      '<span class="meter" style="flex:1;min-width:6rem;max-width:14rem"><i style="width:' + pct + '%"></i></span>' +
      (n ? '<span class="pill">Score so far ' + score() + '</span>' : '');
  }

  /* ---------- rendering ---------- */
  function render() {
    qs.forEach(function (q) {
      var done = !!S.done[q.dataset.qid];
      var bar = $('.submit-bar', q); bar.hidden = done;
      q.classList.toggle('q-done', done);
      qParts(q).forEach(function (p) {
        var ta = $('.answer-box', p), ans = $('.ans', p), mk = $('.mark-row', p), note = $('.blank-note', p);
        ta.readOnly = done;
        if (mk) mk.remove(); if (note) note.remove();
        if (ans) ans.hidden = true;
        if (!done) return;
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
            b.onclick = function () { S.marks[p.dataset.pid] = k; save(); render(); updateStatus(); };
            row.appendChild(b);
          })(k);
          (ans || ta).insertAdjacentElement('afterend', row);
        }
      });
    });
    buildSummary();
    updateStatus();
  }

  function buildSummary() {
    var sum = $('#summary');
    if (!allDone()) {
      sum.innerHTML = '<div class="box tip"><div class="box-title">Finish all ' + qs.length + ' questions</div>' +
        '<p>You have submitted ' + nDone() + ' of ' + qs.length + '. Do the whole set to get a summary and a list of topics to revise — it gives a much fairer picture than a few questions.</p></div>';
      return;
    }
    var sc = score(), pct = totalMarks ? Math.round(100 * sc / totalMarks) : 0;
    var blanks = parts.filter(isBlank).length;
    var unmarked = parts.filter(function (p) { return !isBlank(p) && S.marks[p.dataset.pid] === undefined; }).length;
    var lost = {};
    qs.forEach(function (q) {
      var l = 0;
      qParts(q).forEach(function (p) { var m = parseInt(p.dataset.marks, 10) || 0; l += m - (isBlank(p) ? 0 : (S.marks[p.dataset.pid] || 0)); });
      if (l > 0) (q.dataset.topic || '').split(/\s+/).filter(Boolean).forEach(function (t) { lost[t] = (lost[t] || 0) + l; });
    });
    var rev = Object.keys(lost).sort(function (a, b) { return lost[b] - lost[a]; }).map(function (t) {
      var info = (window.TOPICS || {})[t]; if (!info) return '';
      return '<li><a href="' + info.href + '">' + info.title + '</a> <span class="muted">(' + lost[t] + ' marks lost)</span></li>';
    }).join('');
    sum.innerHTML = '<div class="box key"><div class="box-title">Your result</div>' +
      '<p class="big-score">' + sc + ' / ' + totalMarks + ' <span class="muted">(' + pct + '%)</span></p>' +
      '<p>All ' + qs.length + ' questions submitted' + (blanks ? ' · ' + blanks + ' part(s) left blank' : '') + '.</p>' +
      (unmarked ? '<p class="warn-text">' + unmarked + ' attempted part(s) still need your mark — scroll up and choose the marks you earned.</p>' : '') +
      '</div>' +
      (rev ? '<div class="box tip"><div class="box-title">Worth revising</div><ul>' + rev + '</ul></div>' : '<div class="box def"><div class="box-title">Full marks</div><p>Nothing to revise from this set.</p></div>') +
      '<p><button class="icon-btn" id="restart-btn">Do this set again</button></p>';
    $('#restart-btn').onclick = function () {
      if (confirm('Start again? Your answers and marks for this set will be cleared.')) {
        S = { answers: {}, marks: {}, done: {} }; save();
        parts.forEach(function (p) { $('.answer-box', p).value = ''; });
        render(); window.scrollTo(0, 0);
      }
    };
  }

  window.addEventListener('beforeunload', save);
  render();
})();
