/* boot */
'use strict';
async function boot() {
  try { await dbLoad(); }
  catch (e) { app().innerHTML = `<div class="card"><h2>Storage is unavailable</h2><p>This browser blocked local storage (private browsing can do this). Wortschatz needs it to remember your cards.</p></div>`; return; }
  loadSettings();
  render();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
document.addEventListener('visibilitychange', () => { if (document.hidden) stopClock(); });
boot();
