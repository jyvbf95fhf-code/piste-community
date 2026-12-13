// Both panels wrap Tab, but keep the original focusable controls for each role.
function wrapFocus(event, document, panel, selector) {
  if (event.key !== 'Tab' || !panel) return;
  const nodes = [...panel.querySelectorAll(selector)];
  const first = nodes[0], last = nodes.at(-1);
  const boundary = event.shiftKey ? first : last;
  if (panel.contains(document.activeElement) && document.activeElement !== boundary) return;
  event.preventDefault();
  (event.shiftKey ? last : first)?.focus();
}

export function mountCoachingPanelKeys({document, getTracer, getSearch, render}) {
  function tracerKey(event) {
    if (!document.querySelector('.tracer-terrain')) return;
    const ui = getTracer();
    if (!ui.messagesOpen && !ui.devOpen) return;
    if (event.key === 'Escape') {
      const trigger = ui.devOpen ? '[data-tracer="dev"]' : '[data-tracer="messages"]';
      ui.messagesOpen = ui.devOpen = false;
      render();
      document.querySelector(trigger)?.focus();
    } else if (event.key === 'Tab') {
      const panel = document.querySelector(ui.messagesOpen ? '.tracer-sheet' : '.tracer-dev');
      wrapFocus(event, document, panel, 'button,input,select');
    }
  }

  function searchKey(event) {
    const ui = getSearch();
    const panel = document.querySelector(ui.confirmFinish ? '.search-confirm' :
      ui.devOpen ? '.search-dev' : '.search-no-dialog');
    if (!panel) return;
    if (event.key === 'Escape') {
      const trigger = ui.confirmFinish ? '[data-search="finish"]' : '[data-search="dev"]';
      ui.confirmFinish = ui.devOpen = false;
      render();
      document.querySelector(trigger)?.focus();
    } else {
      wrapFocus(event, document, panel, 'button:not([disabled]),input,select');
    }
  }

  document.addEventListener('keydown', tracerKey);
  document.addEventListener('keydown', searchKey);
  return () => {
    document.removeEventListener('keydown', tracerKey);
    document.removeEventListener('keydown', searchKey);
  };
}
