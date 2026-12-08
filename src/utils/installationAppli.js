// Installation de GesTrack comme application (PWA) : téléphone, tablette ET ordinateur.
//
// Chrome / Edge / Samsung Internet / Opera envoient `beforeinstallprompt` UNE seule fois, dès le
// chargement de la page — sur mobile comme sur ordinateur (Windows, macOS, Linux, ChromeOS).
// On le retient donc ici, avant que React ne monte (appelé depuis src/index.js) : le bandeau
// d'installation (components/layout/BandeauInstallerApp.jsx) et Paramètres › Applications le
// retrouvent ensuite, même s'ils s'affichent plus tard.
//
// Pages vitrine d'une boutique (manifeste /api/manifest…) : l'évènement concerne la boutique, pas
// GesTrack → il est rangé à part (window.__installBoutique, voir BandeauInstallerBoutique.jsx).

export const EVT_APPLI_INSTALLABLE = 'gestrack:appli-installable';
const EVT_BOUTIQUE_INSTALLABLE = 'gestrack:boutique-installable';
const CLE_INSTALLEE = 'gt-appli-installee';

let evenementAppli = null;

const manifesteBoutique = () => {
  const lien = document.querySelector('link[rel="manifest"]');
  return !!lien && (lien.getAttribute('href') || '').startsWith('/api/manifest');
};
const manifesteGestrack = () => {
  const lien = document.querySelector('link[rel="manifest"]');
  return !!lien && (lien.getAttribute('href') || '').startsWith('/manifest.json');
};

const prevenir = () => window.dispatchEvent(new Event(EVT_APPLI_INSTALLABLE));

export const ecouterInstallation = () => {
  window.addEventListener('beforeinstallprompt', (e) => {
    if (manifesteBoutique()) {
      e.preventDefault();
      window.__installBoutique = e;
      window.dispatchEvent(new Event(EVT_BOUTIQUE_INSTALLABLE));
      return;
    }
    // Application GesTrack : aucune condition de taille d'écran ni de type d'appareil
    e.preventDefault();
    evenementAppli = e;
    prevenir();
  });

  window.addEventListener('appinstalled', () => {
    if (!manifesteGestrack()) return; // installation d'une boutique : rien à retenir ici
    evenementAppli = null;
    try { localStorage.setItem(CLE_INSTALLEE, '1'); } catch { /* stockage indisponible */ }
    prevenir();
  });
};

// Ouverte en mode application (lancée depuis l'écran d'accueil, le Dock ou le menu Démarrer)
export const estEnModeAppli = () => !!(
  window.matchMedia?.('(display-mode: standalone)').matches
  || window.matchMedia?.('(display-mode: fullscreen)').matches
  || window.matchMedia?.('(display-mode: minimal-ui)').matches
  || window.matchMedia?.('(display-mode: window-controls-overlay)').matches
  || window.navigator.standalone === true // iOS
);

export const estInstallee = () => {
  if (estEnModeAppli()) return true;
  try { return localStorage.getItem(CLE_INSTALLEE) === '1'; } catch { return false; }
};

export const evenementInstallation = () => evenementAppli;

// Ouvre la fenêtre d'installation du navigateur. Renvoie true si l'utilisateur a accepté.
export const lancerInstallation = async () => {
  const e = evenementAppli;
  if (!e) return false;
  e.prompt();
  const { outcome } = await e.userChoice;
  evenementAppli = null; // un évènement ne sert qu'une fois
  if (outcome === 'accepted') {
    try { localStorage.setItem(CLE_INSTALLEE, '1'); } catch { /* stockage indisponible */ }
  }
  prevenir();
  return outcome === 'accepted';
};

// Comment installer sur ce navigateur ?
//  'invite'     : Chrome, Edge, Samsung Internet, Opera… (mobile et ordinateur) → bouton « Installer »
//                 (seulement quand l'évènement est arrivé)
//  'ios'        : iPhone / iPad → « Partager › Sur l'écran d'accueil »
//  'mac-safari' : Safari 17+ sur Mac (macOS 14+) → « Fichier › Ajouter au Dock »
//  null         : Firefox sur ordinateur, ancien Safari… → installation impossible, rien à proposer
export const modeInstallation = () => {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (ios) return 'ios';
  const autreNavigateur = /Chrome|Chromium|CriOS|Edg|OPR|Firefox|FxiOS/i.test(ua);
  if (/Macintosh/i.test(ua) && /Safari/i.test(ua) && !autreNavigateur) {
    const version = Number((ua.match(/Version\/(\d+)/) || [])[1] || 0);
    return version >= 17 ? 'mac-safari' : null;
  }
  if (/Firefox/i.test(ua) && !/Android/i.test(ua)) return null;
  return 'invite';
};
