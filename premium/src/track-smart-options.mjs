export const SMART_OBJECTIVES = [
 ['angles', 'Travail d’angle'],
 ['surfaces', 'Changement de surface'],
 ['urban', 'Urbain'],
 ['country', 'Campagne'],
 ['forest', 'Forêt'],
 ['free', 'Tracé libre'],
 ['random', 'Aléatoire']
];

export const SMART_LENGTHS = [
 ['short', 'Courte · jusqu’à 500 m'],
 ['medium', 'Mi-longue · 800 m à 1,2 km'],
 ['long', 'Longue · plus de 1,2 km']
];

// Try several distances within the chosen category, keeping a single network request.
export const SMART_LENGTH_TARGETS = {
 short: [.5, .35, .2, .1, .05],
 medium: [1, 1.2, .8, .9, 1.1],
 long: [1.5, 2, 1.25, 2.5, 3]
};
