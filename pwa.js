'use strict';
(() => {
  const state = document.getElementById('offlineStatus'), button = document.getElementById('installApp'), help = document.getElementById('installHelp');
  let promptEvent = null;
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const update = () => { if (standalone()) button.textContent = 'App-Hilfe'; };
  update();
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); promptEvent = e; if(!standalone()) button.textContent = 'App installieren'; });
  window.addEventListener('appinstalled', () => { promptEvent = null; update(); });
  button.addEventListener('click', async () => {
    if (promptEvent) { const p = promptEvent; promptEvent = null; try { await p.prompt(); await p.userChoice; } catch { help.hidden = false; } }
    else help.hidden = !help.hidden;
  });
  if (!window.isSecureContext || !('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) {
    state.textContent = 'Offline-Installation benötigt HTTPS (am PC auch localhost).'; return;
  }
  const ready = () => { if(navigator.serviceWorker.controller) state.textContent = 'Offline bereit · nur Programmdateien gespeichert'; };
  navigator.serviceWorker.addEventListener('controllerchange', ready);
  navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then(ready).catch(e => {
    state.textContent = 'Offline-Installation fehlgeschlagen: ' + e.message;
  });
})();
