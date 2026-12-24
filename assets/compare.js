(function () {
  function tjg(ev, params) {
    if (typeof window.tjgTrack === 'function') window.tjgTrack(ev, params || {});
  }
  function hostOf(url) {
    try { return new URL(url).hostname; } catch (e) { return ''; }
  }

  // External outbound links (e.g. uno-com-escada or "Open in new tab")
  document.querySelectorAll('[data-outbound-slug]').forEach(function (a) {
    a.addEventListener('click', function () {
      tjg('outbound_play', {
        game_slug: a.getAttribute('data-outbound-slug') || '',
        host: hostOf(a.getAttribute('href') || '')
      });
    });
  });

  // Copy page link button
  var copyBtn = document.getElementById('copyCompareLink');
  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      var u = location.href;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(u).then(function () {
          copyBtn.textContent = 'Copied!';
          setTimeout(function () { copyBtn.textContent = 'Copy compare link'; }, 1800);
        }).catch(function () {});
      }
    });
  }

  // Interactive tabs + desktop split-screen toggle for embeddable compare groups
  var grid = document.getElementById('compareGrid');
  if (!grid) return;
  var group = grid.getAttribute('data-compare-group') || '';
  var panes = Array.prototype.slice.call(grid.querySelectorAll('.compare-pane'));
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.tab-btn[data-index]'));
  var splitBtn = document.getElementById('splitToggle');
  var isMobile = window.matchMedia && window.matchMedia('(max-width: 860px)').matches;
  var splitMode = false;
  var activeIndex = 0;

  var play60Timer = null;
  var play60Sent = false;
  var activeStart = 0;

  function clearPlay60() {
    if (play60Timer) { clearInterval(play60Timer); play60Timer = null; }
  }
  function startPlay60(slug) {
    clearPlay60();
    play60Sent = false;
    activeStart = Date.now();
    play60Timer = setInterval(function () {
      if (play60Sent || document.visibilityState === 'hidden') return;
      if (Date.now() - activeStart >= 60000) {
        play60Sent = true;
        clearPlay60();
        tjg('play_60s', { game_slug: slug, tier: 'A' });
      }
    }, 2000);
  }

  function loadPane(pane) {
    var frame = pane.querySelector('iframe.pane-frame');
    if (!frame) return;
    if (!frame.getAttribute('src')) {
      var src = frame.getAttribute('data-src');
      if (src) {
        frame.setAttribute('src', src);
        var slug = pane.getAttribute('data-slug') || '';
        var model = pane.getAttribute('data-model') || '';
        tjg('game_start', { game_slug: slug, tier: 'A', model_tag: model });
        startPlay60(slug);
      }
    }
  }

  function render() {
    grid.classList.toggle('is-split', splitMode && !isMobile);
    if (splitBtn) {
      splitBtn.classList.toggle('active', splitMode && !isMobile);
      splitBtn.textContent = (splitMode && !isMobile) ? 'Single Tab' : 'Split Screen';
    }
    panes.forEach(function (pane, i) {
      var show = (splitMode && !isMobile) ? (i === activeIndex || i === (activeIndex + 1) % panes.length) : (i === activeIndex);
      pane.classList.toggle('is-hidden', !show);
      if (show) loadPane(pane);
    });
    tabs.forEach(function (btn) {
      var idx = +btn.getAttribute('data-index');
      btn.classList.toggle('active', idx === activeIndex);
    });
  }

  tabs.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var idx = +btn.getAttribute('data-index');
      activeIndex = idx;
      var toModel = btn.getAttribute('data-model') || btn.textContent || '';
      tjg('compare_switch', { compare_group: group, to_model: toModel });
      render();
    });
  });

  if (splitBtn && panes.length >= 2) {
    splitBtn.addEventListener('click', function () {
      splitMode = !splitMode;
      tjg('compare_switch', { compare_group: group, to_model: splitMode ? 'split_screen' : 'single_tab' });
      render();
    });
  } else if (splitBtn) {
    splitBtn.hidden = true;
  }

  render();
})();
