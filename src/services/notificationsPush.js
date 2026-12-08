// Notifications du vendeur : préférences du compte (stockées sur le serveur) et notifications push
// de CET appareil (norme Web Push, voir gestrack-backend/services/pushService.js et public/sw.js).
//
// La permission du navigateur n'est JAMAIS demandée automatiquement : seulement après un clic
// (Paramètres › Notifications, ou le bandeau « Activer les notifications »).
import { preferencesNotifAPI, pushAPI } from '@/services/api';

export const EVT_PREFS_NOTIF = 'gestrack:prefs-notif';
const CLE_SYNCHRO = 'gt-push-synchro'; // dernier envoi de l'abonnement au serveur (endpoint + date)
const DELAI_SYNCHRO = 24 * 3600 * 1000; // ré-enregistré au plus une fois par jour (quota Firestore)

// ── Préférences du compte ────────────────────────────────────────────────────
const DEFAUTS = {
  notificationsActives: true,
  types: { messages: true, rappels: true, compte: true },
  sons: { messages: true, rappels: true, compte: true },
  pushConfigure: false,
};
let preferences = null;

export const obtenirPreferences = () => preferences || DEFAUTS;
const publier = (p) => { preferences = p; window.dispatchEvent(new Event(EVT_PREFS_NOTIF)); return p; };

export const chargerPreferences = async () => {
  const { data } = await preferencesNotifAPI.get();
  return publier(data);
};
export const modifierPreferences = async (maj) => {
  const { data } = await preferencesNotifAPI.update(maj);
  return publier(data);
};

// ── État de cet appareil ─────────────────────────────────────────────────────
const estIOS = () => /iPhone|iPad|iPod/i.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const estEnModeAppli = () => window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
export const pushSupporte = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const enregistrementSW = async () => {
  let reg = await navigator.serviceWorker.getRegistration('/');
  // En production, src/index.js l'a déjà enregistré ; sinon (mode développement) : à la demande
  if (!reg) reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  return navigator.serviceWorker.ready.then(() => reg);
};

// 'actif' | 'inactif' | 'bloque' | 'ios-installer' | 'non-supporte' | 'serveur'
export const etatAppareil = async () => {
  if (estIOS() && !estEnModeAppli()) return 'ios-installer'; // iOS 16.4+ : seulement appli installée
  if (!pushSupporte()) return 'non-supporte';
  if (!obtenirPreferences().pushConfigure) return 'serveur';
  if (Notification.permission === 'denied') return 'bloque';
  if (Notification.permission !== 'granted') return 'inactif';
  try {
    const reg = await navigator.serviceWorker.getRegistration('/');
    const abonnement = reg && await reg.pushManager.getSubscription();
    return abonnement ? 'actif' : 'inactif';
  } catch { return 'inactif'; }
};

// Clé publique VAPID (base64url) → tableau d'octets attendu par pushManager.subscribe
const versOctets = (base64url) => {
  const base64 = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64), c => c.charCodeAt(0));
};

const abonnerCetAppareil = async (reg, uid = null) => {
  const { data } = await pushAPI.clePublique();
  if (!data?.enabled) throw Object.assign(new Error('serveur'), { etat: 'serveur' });
  let abonnement = await reg.pushManager.getSubscription();
  if (!abonnement) {
    abonnement = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: versOctets(data.publicKey) });
  }
  await pushAPI.abonner(abonnement.toJSON());
  try { localStorage.setItem(CLE_SYNCHRO, JSON.stringify({ endpoint: abonnement.endpoint, uid, le: Date.now() })); } catch { /* rien */ }
  return abonnement;
};

// Après un clic : demande la permission puis abonne cet appareil. Renvoie le nouvel état.
export const activerSurCetAppareil = async (uid = null) => {
  const etat = await etatAppareil();
  if (['ios-installer', 'non-supporte', 'serveur', 'bloque'].includes(etat)) return etat;
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'bloque' : 'inactif';
  await abonnerCetAppareil(await enregistrementSW(), uid);
  return 'actif';
};

export const desactiverSurCetAppareil = async () => {
  if (!pushSupporte()) return;
  const reg = await navigator.serviceWorker.getRegistration('/');
  const abonnement = reg && await reg.pushManager.getSubscription();
  if (!abonnement) return;
  const { endpoint } = abonnement;
  await abonnement.unsubscribe().catch(() => {});
  await pushAPI.desabonner(endpoint).catch(() => {});
  try { localStorage.removeItem(CLE_SYNCHRO); } catch { /* rien */ }
};

// Après la connexion : si la permission est déjà accordée et les notifications activées, on
// ré-enregistre l'abonnement en silence (les abonnements expirent). Ne demande jamais la permission.
export const resynchroniserEnSilence = async (uid = null) => {
  try {
    const prefs = obtenirPreferences();
    if (!prefs.notificationsActives || !prefs.pushConfigure || !pushSupporte()) return;
    if (Notification.permission !== 'granted') return;
    if (estIOS() && !estEnModeAppli()) return;
    const reg = await navigator.serviceWorker.getRegistration('/');
    if (!reg) return;
    const abonnement = await reg.pushManager.getSubscription();
    let derniere = null;
    try { derniere = JSON.parse(localStorage.getItem(CLE_SYNCHRO) || 'null'); } catch { /* rien */ }
    // Même appareil, même compte, envoyé il y a moins d'un jour : rien à faire
    if (abonnement && derniere?.endpoint === abonnement.endpoint && derniere?.uid === uid
      && Date.now() - derniere.le < DELAI_SYNCHRO) return;
    await abonnerCetAppareil(reg, uid);
  } catch { /* silencieux : réessayé à la prochaine ouverture */ }
};
