(function () {
  var FALLBACK = '/assets/cover-fallback.svg';
  function apply(img) {
    if (!img || img.dataset.fallbackApplied) return;
    img.dataset.fallbackApplied = '1';
    img.src = FALLBACK;
  }
  document.addEventListener('error', function (e) {
    var t = e.target;
    if (t && t.tagName === 'IMG') apply(t);
  }, true);
  function sweep() {
    var imgs = document.querySelectorAll('img');
    for (var i = 0; i < imgs.length; i++) {
      var img = imgs[i];
      if (img.complete && img.naturalWidth === 0) apply(img);
    }
  }
  if (document.readyState === 'complete') sweep();
  else window.addEventListener('load', sweep);
})();
