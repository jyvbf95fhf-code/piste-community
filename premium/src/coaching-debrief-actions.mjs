import {preparationView} from './coaching-preparation.mjs';
import {
  archivePermissionView, archiveSession, setArchivePermission,
  saveCoachDebriefNote, saveDriverDebriefNote
} from './coaching-session-flow.mjs';

function compatible(request, {preparation, search}) {
  if (!preparation || preparation.session.id !== request.sessionId ||
      preparation.viewerId !== request.viewerId || preparationView(preparation).role !== request.viewerRole) return false;
  const view = archivePermissionView(search, preparation);
  if (view.revision !== request.revision) return false;
  if (request.action === 'archive') return view.canArchive;
  if (!view.canManageArchive || view.beneficiaryParticipantId !== request.beneficiaryParticipantId) return false;
  if (request.action === 'grant-archive') return view.status !== 'active';
  return request.action === 'revoke-archive' && view.status === 'active';
}

export function createDebriefActions({read, setSearch, setDebriefUI, render, confirmDialog}) {
  function saveNote(form, role) {
    const {preparation, search, debriefUI, route} = read();
    const {sessionId, authorId, revision} = form.dataset;
    const text = form.elements.note.value;
    try {
      if (!['/coaching/session', '/qa/coaching'].includes(route) || !preparation ||
          sessionId !== preparation.session.id || authorId !== preparation.viewerId) {
        throw Error('Note refusée : ce formulaire ne correspond plus à la session active.');
      }
      const save = role === 'coach' ? saveCoachDebriefNote : saveDriverDebriefNote;
      setSearch(save(search, preparation, {sessionId, expectedRevision: Number(revision), text}));
      setDebriefUI({...debriefUI, noteDraft: undefined, notice: 'Note enregistrée pour cette visite.'});
    } catch (error) {
      setDebriefUI({...debriefUI, noteDraft: {sessionId, authorId, role, text}, notice: error.message});
    }
    render();
  }

  function archive(control) {
    const state = read();
    const {preparation} = state;
    const {debrief: action, sessionId, revision, beneficiaryId} = control.dataset;
    const request = {
      action, sessionId, revision: Number(revision), beneficiaryParticipantId: beneficiaryId,
      viewerId: preparation?.viewerId, viewerRole: preparation ? preparationView(preparation).role : null
    };
    if (!compatible(request, state)) {
      state.searchUI.notice = 'Confirmation refusée : les droits ou la session ont changé.';
      render();
      return;
    }
    const closing = action === 'archive';
    const grant = action === 'grant-archive';
    confirmDialog({
      title: closing ? 'Archiver cette session ?' :
        grant ? 'Autoriser le Coach à archiver ?' : 'Retirer cette autorisation ?',
      description: closing ?
        'Le débrief sera clôturé et la session restera en lecture seule. Simulation locale uniquement.' :
        'Cette autorisation concerne uniquement l’archivage de cette session après son débrief. Simulation locale uniquement.',
      onConfirm() {
        // The viewer, session or revision can change while the dialog is open.
        const current = read();
        try {
          if (!compatible(request, current)) throw Error('Confirmation expirée : les droits ou la session ont changé.');
          setSearch(closing ? archiveSession(current.search, current.preparation) :
            setArchivePermission(current.search, current.preparation, {
              type: grant ? 'grant' : 'revoke', sessionId, beneficiaryParticipantId: beneficiaryId,
              expectedRevision: request.revision, actionId: crypto.randomUUID(), occurredAt: new Date().toISOString()
            }));
          current.searchUI.notice = '';
        } catch (error) {
          current.searchUI.notice = error.message;
        }
        render(true);
      }
    });
  }
  return {saveNote, archive};
}
