// Google Identity Services (bouton officiel « Continuer avec Google »).
// Le script de Google est chargé une seule fois, et google.accounts.id.initialize() n'est
// appelé qu'une fois pour toute l'application : le bouton de la page affichée reçoit la
// réponse via `definirReceveur` (connexion et inscription partagent la même initialisation).

export const GOOGLE_CLIENT_ID = (process.env.REACT_APP_GOOGLE_CLIENT_ID || '').trim();
const URL_SCRIPT = 'https://accounts.google.com/gsi/client';

let chargement = null;
let initialise = false;
let receveur = null;

// Navigateurs intégrés (Facebook, Instagram, WebView Android…) : Google y bloque la connexion
export const estNavigateurIntegre = (ua = typeof navigator !== 'undefined' ? navigator.userAgent : '') =>
  /FBAN|FBAV|FB_IAB|FBIOS|Instagram|; wv\)/i.test(ua || '');

const chargerScript = () => {
  if (window.google?.accounts?.id) return Promise.resolve(window.google);
  if (chargement) return chargement;
  chargement = new Promise((resoudre, rejeter) => {
    let script = document.querySelector(`script[src="${URL_SCRIPT}"]`);
    if (!script) {
      script = document.createElement('script');
      script.src = URL_SCRIPT;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
    script.addEventListener('load', () => resoudre(window.google));
    script.addEventListener('error', () => {
      chargement = null; // nouvel essai possible (réseau revenu)
      script.remove();
      rejeter(new Error('Script Google indisponible'));
    });
  });
  return chargement;
};

// Charge le script et initialise Google Identity Services (une seule fois)
export const preparerGoogle = async () => {
  const google = await chargerScript();
  if (!initialise) {
    google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: (reponse) => receveur?.(reponse),
      ux_mode: 'popup',
      auto_select: false,
      use_fedcm_for_button: true,
      cancel_on_tap_outside: true,
    });
    initialise = true;
  }
  return google;
};

// Le bouton affiché reçoit la réponse de Google ({ credential }) ; null pour se désinscrire
export const definirReceveur = (fn) => { receveur = fn; };

// Page de retour après connexion : chemins internes uniquement (jamais //site.com ni http://…)
export const cheminRetour = (search, defaut) => {
  const brut = new URLSearchParams(search || '').get('retour');
  if (!brut || !brut.startsWith('/') || brut.startsWith('//') || brut.startsWith('/\\')) return defaut;
  return brut;
};
