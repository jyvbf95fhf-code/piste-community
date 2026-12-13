import {canonicalScientificPath} from './scientific-routes.mjs';

export function resolveEntry(location, history, getSession) {
  const requested = location.pathname.replace(/\/$/, '') || '/';
  const scientificEntry = canonicalScientificPath(requested);
  if (scientificEntry !== requested) {
    history.replaceState({}, '', scientificEntry + location.search + location.hash);
  }
  if (requested === '/olfactory-twin') {
    history.replaceState({}, '', '/jumolf');
    return null;
  }
  const route = !getSession().authenticated && !scientificEntry.startsWith('/auth')
    ? '/auth' : scientificEntry;
  return {route, scientificEntry};
}

export function createAppNavigation({
  window, document, location, history, getEditor, deactivate, discard, confirmDialog,
  endLiveOnNavigation, onPop, render
}) {
  let pending = null;

  function requestExit(destination, {replace = false} = {}) {
    if (pending) return;
    const token = {};
    pending = token;
    // A previous dialog can emit close after a new one has opened.
    function release() {
      if (pending === token) pending = null;
    }
    confirmDialog({
      title: 'Quitter sans enregistrer ?',
      description: 'Les modifications de ce brouillon seront perdues.',
      onCancel: release,
      onDismiss: release,
      onConfirm() {
        if (pending !== token) return;
        release();
        discard();
        history[replace ? 'replaceState' : 'pushState']({}, '', destination);
        render(true);
      }
    });
  }

  function handleLink(event) {
    const link = event.target.closest('a');
    if (!link || link.hasAttribute('download') || !['http:', 'https:'].includes(link.protocol) ||
        link.origin !== location.origin || link.pathname.endsWith('.html') || link.hash ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return false;
    event.preventDefault();
    const destination = link.pathname + link.search;
    const editor = getEditor();
    if (editor.dirty && destination !== editor.href) {
      requestExit(destination);
      return true;
    }
    if (destination !== location.pathname + location.search) {
      endLiveOnNavigation(destination);
      if (link.pathname !== '/track-builder') deactivate();
      history.pushState({}, '', destination);
    }
    render(true);
    return true;
  }

  function popState() {
    const editor = getEditor();
    if (editor.dirty && location.pathname !== '/track-builder') {
      const destination = location.pathname + location.search;
      history.pushState({}, '', editor.href);
      requestExit(destination, {replace: true});
      return;
    }
    if (location.pathname !== '/track-builder') deactivate();
    onPop();
    render(true);
  }

  function beforeUnload(event) {
    if (getEditor().dirty) {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  function syncHeight() {
    const bottom = document.querySelector('.bottom-nav');
    const nav = bottom?.getClientRects().length ? bottom : document.querySelector('.v3-nav');
    if (nav) document.documentElement.style.setProperty('--nav-height',
      Math.ceil(window.innerHeight - nav.getBoundingClientRect().top) + 'px');
  }

  function mount() {
    window.addEventListener('popstate', popState);
    window.addEventListener('resize', syncHeight);
    window.addEventListener('beforeunload', beforeUnload);
    return () => {
      window.removeEventListener('popstate', popState);
      window.removeEventListener('resize', syncHeight);
      window.removeEventListener('beforeunload', beforeUnload);
    };
  }
  return {handleLink, requestExit, syncHeight, mount};
}
