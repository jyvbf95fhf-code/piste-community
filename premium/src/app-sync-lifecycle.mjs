// Keep the two clocks independent. iOS may send several events for one return.
// Resolve the active account at event time, including after reconciliation.
export function mountSyncLifecycle({
  window, document, navigator, refreshCatalog, reconcileAccount, getAccount,
  now = () => Date.now()
}) {
  const cleanups = [];
  function listen(target, event, handler) {
    target.addEventListener(event, handler);
    cleanups.push(() => target.removeEventListener(event, handler));
  }
  function every(ms, callback) {
    const id = window.setInterval(callback, ms);
    cleanups.push(() => window.clearInterval(id));
  }
  function onReturn(events, callback) {
    let last = 0;
    function resume() {
      if (document.visibilityState === 'hidden' || navigator.onLine === false) return;
      const time = now();
      if (time - last < 15_000) return;
      last = time;
      callback();
    }
    for (const event of events) listen(window, event, resume);
    listen(document, 'visibilitychange', resume);
  }

  onReturn(['focus', 'pageshow', 'online'], () => refreshCatalog(true));
  every(30_000, () => {
    if (document.visibilityState !== 'hidden') refreshCatalog();
  });

  listen(window, 'piste:personal-change', () => getAccount()?.schedule({changed: true}));
  listen(window, 'offline', () => void getAccount()?.cycle());
  onReturn(['online', 'focus', 'pageshow'], () => {
    reconcileAccount();
    void getAccount()?.cycle({forcePull: true});
  });
  every(15_000, () => {
    if (document.visibilityState === 'visible') void getAccount()?.cycle();
  });

  return () => {
    for (const dispose of cleanups.splice(0)) dispose();
  };
}
