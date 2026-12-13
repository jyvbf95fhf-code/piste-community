import {sessionControlView, applySessionControl} from './coaching-session-control.mjs';
import {persistSessionExit, createExitConfirmation, confirmExitCommand} from './coaching-session-exit-controller.mjs';
import {SessionExitMenu, ExitConfirmationMarkup} from './coaching-session-exit-screen.mjs';

const permissions = {cancel: 'canCancel', interrupt: 'canInterrupt', leave: 'canLeave'};

// Read current state again on confirmation. The recorder can keep adding GPS points
// while the dialog is open, and navigation invalidates the original request.
export function createCoachingExitActions({
  document, route, ready, locked, snapshot, actor, isQa, storage,
  home, apply, reportSave, notify
}) {
  let epoch = 0;
  let active = null;
  const available = () => ['/coaching/session', '/qa/coaching'].includes(route()) && !locked();

  function invalidate() {
    epoch++;
    active?.close();
    active = null;
  }

  function menu() {
    return SessionExitMenu(sessionControlView(snapshot(), actor()), {locked: !!locked()});
  }

  function retry() {
    const current = snapshot();
    const {authorParticipantId, ...command} = current.session.control.actions.at(-1);
    const result = persistSessionExit({snapshot: current, actor: actor(), command, ...storage()});
    reportSave(result.ok, true);
  }

  function confirm(request, dialog) {
    if (!available()) throw Error('Déverrouillez le même écran avant de confirmer.');
    const current = snapshot();
    const user = actor();
    const command = confirmExitCommand(request, current, user, epoch, {
      actionId: crypto.randomUUID(),
      occurredAt: new Date().toISOString(),
      reason: dialog.querySelector('[data-exit-reason]').value.trim()
    });
    const result = isQa()
      ? {ok: true, snapshot: applySessionControl(current, user, command)}
      : persistSessionExit({snapshot: current, actor: user, command, ...storage()});
    if (result.reason === 'conflict' && !result.applied) {
      notify('Session modifiée dans un autre onglet. Arrêt refusé ; rechargez pour consulter le dernier état.');
      dialog.close();
      return;
    }
    apply(result.snapshot);
    reportSave(result.ok, false);
  }

  function submit(action) {
    if (!ready() || !available()) return;
    if (action === 'home') return home();
    if (action === 'retry') {
      try { retry(); } catch (error) { notify(error.message); }
      return;
    }
    const user = actor();
    if (!user) return;
    const current = snapshot();
    if (!sessionControlView(current, user)[permissions[action]]) {
      notify('Cette sortie n’est pas autorisée.');
      return;
    }
    const request = createExitConfirmation(current, user, action, epoch);
    const dialog = document.createElement('dialog');
    active?.close();
    active = dialog;
    dialog.innerHTML = ExitConfirmationMarkup(action);
    document.body.append(dialog);
    dialog.querySelector('[data-exit-cancel]').onclick = () => dialog.close();
    dialog.addEventListener('close', () => {
      dialog.remove();
      if (active === dialog) active = null;
    });
    dialog.querySelector('[data-exit-confirm]').onclick = () => {
      try { confirm(request, dialog); }
      catch (error) { dialog.close(); notify(error.message); }
    };
    dialog.showModal();
  }
  return {invalidate, menu, submit};
}
