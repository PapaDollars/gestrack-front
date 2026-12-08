// Sons de l'application ouverte (le son d'une notification push, appli fermée, est celui du
// téléphone : on ne peut pas le personnaliser).
//  - 'messages' : un client a écrit depuis une page vitrine        → public/sons/bulle_bip.mp3
//  - 'rappels'  : des dettes sont à relancer                         → public/sons/rappel_dette_trois_notes.mp3
//  - 'compte'   : compte, abonnement, annonces                       → même son que les messages
// Un seul objet Audio par son, au plus un son toutes les 3 s, et seulement si les préférences du
// compte l'autorisent pour ce type (notifications activées, type activé, son de ce type activé).
import { obtenirPreferences } from '@/services/notificationsPush';

const FICHIERS = {
  messages: '/sons/bulle_bip.mp3',
  rappels: '/sons/rappel_dette_trois_notes.mp3',
  compte: '/sons/bulle_bip.mp3',
};
const INTERVALLE_MIN = 3000;

const lecteurs = {};
let dernierSon = 0;

export const sonAutorise = (type) => {
  const p = obtenirPreferences();
  return !!(p.notificationsActives && p.types?.[type] !== false && p.sons?.[type] !== false);
};

export const jouerSon = (type = 'messages') => {
  if (!sonAutorise(type)) return false;
  const maintenant = Date.now();
  if (maintenant - dernierSon < INTERVALLE_MIN) return false;
  dernierSon = maintenant;
  const fichier = FICHIERS[type] || FICHIERS.messages;
  if (!lecteurs[fichier]) lecteurs[fichier] = new Audio(fichier);
  const audio = lecteurs[fichier];
  try { audio.currentTime = 0; } catch { /* pas encore chargé */ }
  // Son bloqué par le navigateur avant la première interaction : rien à signaler
  audio.play().catch(() => {});
  return true;
};
