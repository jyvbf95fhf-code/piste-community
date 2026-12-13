const adminTitles = {
  dashboard: 'Console Admin', members: 'Membres', member: 'Fiche membre',
  premium: 'Premium & JUMOLF', codes: 'Codes JUMOLF', scientific: 'Gouvernance scientifique',
  services: 'Services · Simulation Admin', deployments: 'Déploiements · Simulation Admin',
  errors: 'Erreurs · Simulation Admin', audit: 'Audit Admin', unknown: 'Console Admin'
};
const profileTitles = {
  home: 'Profil', discover: 'Découvrir l’application', account: 'Mon compte', dogs: 'Mes chiens',
  premium: 'Premium & JUMOLF', access: 'Mes accès', notifications: 'Notifications',
  preferences: 'Préférences', about: 'Aide & À propos'
};

export function screenTitle(context, names) {
  const {route, adminRoute, profileRoute, scientificRoute, scientificContributionRoute,
    jumolfRoute, communityRoute, operationalRoute, dogsRoute, consultation} = context;
  if (adminRoute) return adminTitles[adminRoute.type] || 'Console Admin';
  if (profileRoute) return profileTitles[profileRoute.type] || 'Profil';
  if (scientificRoute) return 'Espace scientifique privé';
  if (scientificContributionRoute) return names.page(route) || 'Contribution scientifique';
  if (jumolfRoute) return 'JUMOLF · Jumeau olfactif';
  if (route.startsWith('/live')) return 'Live';
  if (route === '/notifications') return 'Notifications';
  if (route === '/notifications/preferences') return 'Préférences notifications';
  if (communityRoute) {
    if (communityRoute.type === 'profile') return names.community(communityRoute.id) || 'Profil Communauté';
    return {feed: 'Communauté', post: 'Publication Communauté', new: 'Nouvelle publication',
      search: 'Recherche Communauté', contacts: 'Contacts'}[communityRoute.type] || 'Communauté';
  }
  if (operationalRoute?.type === 'replay') return 'Replay opérationnel';
  if (operationalRoute?.type === 'mission') return names.mission || 'Mission opérationnelle';
  if (operationalRoute) return 'Pistage opérationnel';
  if (route === '/track-builder') return 'Créateur de tracé';
  if (dogsRoute) return {list: 'Mes chiens', create: 'Ajouter un chien', edit: 'Modifier le profil'}[dogsRoute.type]
    || names.dog || 'Profil chien';
  switch (consultation?.type) {
    case 'session-list': return 'Sessions';
    case 'track-list': return 'Mes pistes';
    case 'track-detail': return names.track(consultation.id) || 'Piste';
    case 'session-detail':
    case 'session-debrief':
    case 'session-replay': return names.session(consultation.id) || 'Session';
    default: return names.page(route) || 'Page introuvable';
  }
}

// Call exactly one renderer. Some renderers start work or restore a draft.
export function screenContent(context, views) {
  const {route, remoteCoaching, adminRoute, scientificContent, scientificContributionRoute,
    profileRoute, jumolfContent, operationalTerrain, operationalRoute, dogsRoute,
    communityRoute, consultation} = context;
  if (route === '/statistics') return views.statistics();
  if (remoteCoaching) return views.remote();
  if (adminRoute) return views.admin(adminRoute);
  if (scientificContent) return scientificContent;
  if (scientificContributionRoute) return views.contribution();
  if (profileRoute) return views.profile(profileRoute);
  if (jumolfContent) return jumolfContent;
  if (operationalTerrain) return views.terrain();
  if (operationalRoute) return views.operational();
  if (route.startsWith('/live')) return views.live(route);
  if (route === '/notifications') return views.notifications();
  if (route === '/notifications/preferences') return views.preferences();
  if (dogsRoute) return '<div class="dogs-premium-page">' + views.dogs(dogsRoute) + '</div>';
  if (communityRoute) return views.community(communityRoute);
  switch (consultation?.type) {
    case 'session-list': return views.sessions();
    case 'session-detail': return views.session(consultation.id);
    case 'session-debrief': return views.debrief(consultation.id);
    case 'session-replay': return views.replay(consultation.id);
    case 'track-list': return views.tracks();
    case 'track-detail': return views.track(consultation.id);
  }
  switch (route) {
    case '/': return views.home();
    case '/new-session': return views.newSession();
    case '/coaching/session': return views.preparation();
    case '/qa/coaching': return views.qa();
    case '/track-builder': return views.editor();
    default: return views.placeholder();
  }
}
