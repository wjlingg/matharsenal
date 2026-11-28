(function () {
  document.querySelectorAll('[data-exam-card]').forEach(function (c) {
    try {
      var s = JSON.parse(localStorage.getItem('ma-exam-' + c.dataset.examCard));
      var out = c.querySelector('.last-score'); if (!s || !out) return;
      if (s.state === 'review') out.textContent = ' · finished (open to see your score)';
      else if (s.state === 'doing') out.textContent = ' · in progress';
    } catch (e) {}
  });
})();
