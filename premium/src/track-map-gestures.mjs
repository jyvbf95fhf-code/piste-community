import {addTrackPoint, moveTrackPoint} from './track-editor.mjs';
import {svgClientPointToMap} from './track-editor-interactions.mjs';

export function mountTrackMapGestures({
  document, window, getEditor, active, change, update, notify, now = Date.now
}) {
  let drag = null;
  let ignoreUntil = 0;
  const editable = () => active() && getEditor().draft && !getEditor().preview;

  function edit(operation, report) {
    if (!editable()) return;
    try { operation(getEditor()); }
    catch (error) { report(error.message); }
  }
  const inlineError = error => update({error});
  function add(point, report = notify) {
    edit(({draft, nextPointKind}) => {
      const next = addTrackPoint(draft, {...point, kind: nextPointKind});
      change(next, {selectedPointId: next.points.at(-1).id, nextPointKind: 'via'});
    }, report);
  }
  function move(id, point, report = notify) {
    edit(({draft}) => change(moveTrackPoint(draft, id, point), {selectedPointId: id}), report);
  }

  // Leaflet delivers geographic coordinates. SVG conversion is only for the local editor.
  const leaflet = {
    onAdd: point => add(point),
    onMove: (id, point) => move(id, point),
    onSelect(id) { if (editable()) update({selectedPointId: id}); },
    onView(mapView) {
      if (editable()) {
        const editor = getEditor();
        editor.draft = {...editor.draft, mapView};
      }
    },
    onTerrainDetailsChange(visible) { getEditor().terrainDetails = visible; }
  };

  function position(event, svg) {
    return svgClientPointToMap({
      clientX: event.clientX, clientY: event.clientY, rect: svg.getBoundingClientRect()
    });
  }

  function click(event) {
    const svg = event.target.closest('[data-editor-map]');
    if (!svg) return false;
    if (event.target.closest('[data-editor-point-id]') || now() < ignoreUntil) {
      ignoreUntil = 0;
      return true;
    }
    const point = position(event, svg);
    if (point) add(point, inlineError);
    return true;
  }

  function down(event) {
    const point = event.target.closest?.('[data-editor-point-id]');
    if (!point || drag || !editable() || event.button !== 0) return;
    const svg = point.closest('[data-editor-map]');
    if (!svg) return;
    ignoreUntil = now() + 500;
    drag = {
      id: point.dataset.editorPointId, pointerId: event.pointerId, svg, point,
      draft: getEditor().draft, transform: point.getAttribute('transform'),
      x: event.clientX, y: event.clientY
    };
    try { svg.setPointerCapture(event.pointerId); } catch {}
    event.preventDefault();
  }

  function cancel() {
    if (!drag) return;
    const {point, transform, svg, pointerId} = drag;
    drag = null;
    if (transform === null) point.removeAttribute('transform');
    else point.setAttribute('transform', transform);
    try { svg.releasePointerCapture(pointerId); } catch {}
    ignoreUntil = 0;
  }

  function pointer(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (!editable() || drag.draft !== getEditor().draft || drag.svg.isConnected === false ||
        event.type === 'pointercancel' || event.type === 'lostpointercapture') return cancel();
    if (event.type === 'pointermove') {
      const p = position(event, drag.svg);
      if (!p) return;
      drag.current = p;
      drag.point.setAttribute('transform', 'translate(' + p.x + ' ' + p.y + ')');
      return;
    }
    const {current, x, y, id} = drag;
    drag = null;
    if (current && Math.hypot(event.clientX - x, event.clientY - y) > 3) move(id, current, inlineError);
    else update({selectedPointId: id});
  }

  function visibility() {
    if (document.visibilityState === 'hidden') cancel();
  }
  const listeners = [
    [document, 'pointerdown', down], [document, 'pointermove', pointer],
    [document, 'pointerup', pointer], [document, 'pointercancel', pointer],
    [document, 'lostpointercapture', pointer], [document, 'visibilitychange', visibility],
    [window, 'blur', cancel], [window, 'pagehide', cancel]
  ];
  for (const [target, type, fn] of listeners) target.addEventListener(type, fn);
  return {
    leaflet, click, cancel,
    dispose() {
      cancel();
      for (const [target, type, fn] of listeners) target.removeEventListener(type, fn);
    }
  };
}
