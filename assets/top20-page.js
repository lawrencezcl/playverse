(function () {
  function tjg(ev, params) {
    if (typeof window.tjgTrack === 'function') window.tjgTrack(ev, params || {});
  }
  function hostOf(url) {
    try { return new URL(url).hostname; } catch (e) { return ''; }
  }

  var btn = document.getElementById('startInlineGame');
  var wrap = document.getElementById('inlinePlayerWrap');
  var overlay = document.getElementById('playerOverlay');
  var slug = wrap ? (wrap.getAttribute('data-slug') || '') : '';
  var model = wrap ? (wrap.getAttribute('data-model') || '') : '';
  var src = wrap ? (wrap.getAttribute('data-src') || '') : '';

  var play60Sent = false;
  var play60Timer = null;
  var startedAt = 0;

  function startGame() {
    if (!wrap || !src || wrap.querySelector('iframe')) return;
    var f = document.createElement('iframe');
    f.src = src;
    f.title = slug;
    f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-pointer-lock allow-forms');
    f.setAttribute('referrerpolicy', 'no-referrer');
    f.setAttribute('allow', 'fullscreen; autoplay; gamepad');
    if (overlay) overlay.classList.add('is-hidden');
    wrap.appendChild(f);
    tjg('game_start', { game_slug: slug, tier: 'A', model_tag: model });
    startedAt = Date.now();
    play60Sent = false;
    if (play60Timer) clearInterval(play60Timer);
    play60Timer = setInterval(function () {
      if (play60Sent || document.visibilityState === 'hidden') return;
      if (Date.now() - startedAt >= 60000) {
        play60Sent = true;
        clearInterval(play60Timer);
        tjg('play_60s', { game_slug: slug, tier: 'A' });
      }
    }, 2000);
  }

  if (btn) btn.addEventListener('click', startGame);

  document.querySelectorAll('[data-outbound-slug]').forEach(function (a) {
    a.addEventListener('click', function () {
      tjg('outbound_play', {
        game_slug: a.getAttribute('data-outbound-slug') || slug,
        host: hostOf(a.getAttribute('href') || '')
      });
    });
  });
})();
