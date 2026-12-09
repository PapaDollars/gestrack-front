// Mode « lecture seule » : essai ou abonnement terminé (il n'y a pas de version gratuite).
// L'application reste ouverte et affiche les dernières données enregistrées sur cet appareil
// (services/cacheManager.js, préfixe gestrack_cache_), SANS aucun appel au serveur : pas une seule lecture ni écriture
// Firestore. Toute action (ajouter, modifier, vendre…) propose de choisir un plan.
// Si l'appareil n'a plus ces données (cache vidé, déconnexion, autre téléphone), il n'y a rien à
// montrer : l'écran « Choisissez votre plan » s'affiche (components/layout/AccesPayant.jsx).

// Mode retenu sur l'appareil : au prochain démarrage, les pages ne lancent aucune requête
// avant la réponse de /auth/me (qui le lève si un plan a été activé). Préfixe des copies de
// données (gestrack_cache_) : effacé avec elles à la déconnexion ou au changement de compte.
const CLE = 'gestrack_cache__lecture_seule';
const lireMemorise = () => { try { return localStorage.getItem(CLE) === '1'; } catch { return false; } };
let actif = lireMemorise();

export const definirLectureSeule = (v) => {
  actif = !!v;
  try { if (actif) localStorage.setItem(CLE, '1'); else localStorage.removeItem(CLE); } catch { /* stockage indisponible */ }
};
// Repère effacé (déconnexion, changement de compte) → le mode est levé aussitôt
export const estLectureSeule = () => actif && lireMemorise();
export const lectureSeuleMemorisee = () => lireMemorise();

// Seules adresses encore appelées : compte et connexion (« Vérifier » après le paiement),
// tarifs, état du serveur. Aucune ne lit les données métier du compte.
const PREFIXES_PERMIS = ['/auth/', '/plans', '/health'];
export const requetePermiseEnLectureSeule = (url = '') => {
  const chemin = String(url).replace(/^https?:\/\/[^/]+/, '').replace(/^\/api(?=\/)/, '');
  return PREFIXES_PERMIS.some(p => chemin.startsWith(p));
};

// Données enregistrées sur l'appareil pour les pages principales : sans elles, rien à afficher
const LISTES_PRINCIPALES = ['clients', 'dettes', 'produits', 'magasin'];
// (présence seulement, sans relire les listes : appelé à chaque affichage du Layout)
export const aDesDonneesEnregistrees = () => {
  try { return LISTES_PRINCIPALES.some(k => localStorage.getItem(`gestrack_cache_${k}`) !== null); } catch { return false; }
};

export const MESSAGE_LECTURE_SEULE = 'Votre essai ou votre abonnement est terminé : vous consultez les dernières '
  + 'données enregistrées sur cet appareil. Pour ajouter, modifier ou actualiser, choisissez un plan.';
