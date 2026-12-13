import {canCoachMessage, readMessages, replyCoachMock, replyMock, replySearchMock} from './coaching-tracer.mjs';
import {createDebriefActions} from './coaching-debrief-actions.mjs';

// Local Coaching interactions only. Shared Live chat uses its own transport.
export function createCoachingSessionForms(options) {
  const {read, setTracer, setPreparationUI, render, focus, references} = options;
  const {saveNote, archive} = createDebriefActions(options);

  function replySearch(text) {
    const {searchUI, tracer, preparation, search} = read();
    try {
      if (searchUI.locked || !searchUI.messagesOpen || !preparation) {
        throw Error('Ouvrez les messages sur l’écran déverrouillé pour répondre.');
      }
      setTracer(replySearchMock(tracer, preparation, search, text));
      searchUI.notice = '';
    } catch (error) {
      searchUI.notice = error.message;
    }
    render();
  }

  function replyTracer(text) {
    const {tracer, preparation, tracerUI} = read();
    try {
      setTracer(replyMock(tracer, text, preparation));
    } catch (error) {
      tracerUI.notice = error.message;
    }
    render();
  }

  function coachMessage({sessionId, authorId, coachMessage: action}, text = '') {
    const {route, preparation, search, tracer, preparationUI} = read();
    try {
      if (!['/coaching/session', '/qa/coaching'].includes(route) || !preparation ||
          sessionId !== preparation.session.id || authorId !== preparation.viewerId ||
          !canCoachMessage(preparation, search)) {
        throw Error('Messagerie refusée : la session, la fonction ou la phase a changé.');
      }
      if (action === 'open' || action === 'close') {
        if (action === 'open') setTracer(readMessages(tracer, preparation));
        setPreparationUI({...preparationUI, messagesOpen: action === 'open', messageNotice: ''});
      } else if (action === 'reply') {
        if (!preparationUI.messagesOpen) throw Error('Ouvrez les messages pour répondre.');
        setTracer(replyCoachMock(tracer, preparation, search, text));
        preparationUI.messageNotice = '';
      } else {
        throw Error('Commande de messagerie inconnue.');
      }
    } catch (error) {
      preparationUI.messageNotice = error.message;
    }
    render();
  }

  function clickCoach(control) {
    coachMessage(control.dataset, control.dataset.text || '');
    if (read().preparationUI.messagesOpen) focus('#coach-reply');
  }

  function reply(form, target, send) {
    send(form.elements.reply.value);
    focus(target);
  }

  // Keep the original dispatch order on either side of unrelated form controllers.
  function dispatcher(handlers) {
    return event => {
      for (const [selector, handle] of handlers) {
        if (!event.target.matches(selector)) continue;
        event.preventDefault();
        handle(event.target);
        return true;
      }
      return false;
    };
  }
  const submitReference = dispatcher([
    ['[data-reference-response]', references.response],
    ['[data-reference-assignment]', references.assignment],
    ['[data-reference-delegation]', references.delegation]
  ]);
  const submitSession = dispatcher([
    ['[data-tracer-reference]', references.tracer],
    ['[data-coach-debrief-note]', form => saveNote(form, 'coach')],
    ['[data-driver-debrief-note]', form => saveNote(form, 'driver')],
    ['[data-coach-reply]', form => reply(form, '#coach-reply',
      text => coachMessage({...form.dataset, coachMessage: 'reply'}, text))],
    ['[data-search-reply]', form => reply(form, '#search-reply', replySearch)],
    ['[data-tracer-reply]', form => reply(form, '#tracer-reply', replyTracer)]
  ]);
  return {submitReference, submitSession, clickCoach, replySearch, archive};
}
