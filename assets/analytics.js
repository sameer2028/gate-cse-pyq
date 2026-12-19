// Google Analytics 4 for GATE CSE PYQ.
// Paste your Measurement ID below (GA Admin → Data streams → Web → Measurement ID).
window.GA_MEASUREMENT_ID = 'G-XXXXXXXXXX';

(function () {
  const id = window.GA_MEASUREMENT_ID;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  // track(name, params): records a custom event; does nothing until a real ID is set
  window.track = function (name, params) {
    if (/^G-[A-Z0-9]+$/.test(id) && id !== 'G-XXXXXXXXXX') window.gtag('event', name, params || {});
  };
  if (!/^G-[A-Z0-9]+$/.test(id) || id === 'G-XXXXXXXXXX') return;
  const s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
  document.head.appendChild(s);
  window.gtag('js', new Date());
  // send the page path only, so names typed on the home page never reach Analytics
  window.gtag('config', id, { page_location: location.origin + location.pathname });
})();
