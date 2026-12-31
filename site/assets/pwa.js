// C_A Launcher web PWA: service worker + honest install button.
// The button only appears when the browser offers an install prompt
// (beforeinstallprompt); on iOS Safari we show the manual hint.
// Text comes from assets/i18n.js (data-i18n) when present.
(function () {
  'use strict';
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
  var button = document.getElementById('pwa-install');
  var hint = document.getElementById('pwa-install-hint');
  var standalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;
  var isIos = /iphone|ipad|ipod/i.test(window.navigator.userAgent);
  var deferred = null;
  if (standalone) return;
  if (isIos && hint) hint.hidden = false;
  window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault();
    deferred = event;
    if (button) button.hidden = false;
    if (hint) hint.hidden = true;
  });
  if (button) {
    button.addEventListener('click', function () {
      if (!deferred) return;
      deferred.prompt();
      deferred.userChoice.then(function () {
        deferred = null;
        button.hidden = true;
      }).catch(function () { deferred = null; });
    });
  }
  window.addEventListener('appinstalled', function () {
    deferred = null;
    if (button) button.hidden = true;
    if (hint) hint.hidden = true;
  });
})();
