window.dataLayer = window.dataLayer || [];
function gtag() { window.dataLayer.push(arguments); }
window.gtag = gtag;
gtag('js', new Date());
gtag('config', 'G-BW79VEHFB8', { send_page_view: true });

// Unified traffic funnel event helper (called by app.js, game detail & compare pages)
window.tjgTrack = function (eventName, params) {
  if (typeof window.gtag === 'function') {
    window.gtag('event', eventName, params || {});
  }
};
