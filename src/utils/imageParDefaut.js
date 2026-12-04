// Image d'un produit sans photo.
//  - Compte au forfait payant qui a donné le nom de son entreprise (Paramètres › Sites vitrine) :
//    son LOGO en grand (s'il en a un), sinon son NOM (dans l'application et sur ses pages vitrine).
//  - Sinon : l'image GesTrack habituelle.
// Application : la marque est fournie par Layout (definirMarqueImageParDefaut), avant l'affichage
// des pages. Pages vitrine : marque de la boutique gardée sur l'appareil (utils/marque.js).
// Le logo est intégré à l'image (copie locale, chargée une fois) : en attendant, le nom seul ;
// quand il est prêt, l'événement EVT_IMAGE_DEFAUT_PRETE fait réafficher les pages
// (hook useImageParDefautPrete).
import { useEffect, useState } from 'react';
import defaultProduit from '@/assets/img/defaultProduit.png';
import { marqueEcranChargement } from '@/utils/marque';

const EVT_IMAGE_DEFAUT_PRETE = 'gestrack:image-defaut-prete';

let marqueApplication = null; // { nom, logo, forme }
// Appelé par Layout à chaque affichage : marque si forfait payant et nom configuré, sinon null
export const definirMarqueImageParDefaut = (marque) => {
  marqueApplication = marque?.nom ? marque : null;
};

const echapper = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Nom coupé en 1 à 3 lignes d'environ 14 caractères (mots entiers)
const lignesDu = (nom, max) => {
  const mots = nom.trim().split(/\s+/);
  const lignes = [];
  mots.forEach((m) => {
    const derniere = lignes[lignes.length - 1];
    if (derniere && `${derniere} ${m}`.length <= 14) lignes[lignes.length - 1] = `${derniere} ${m}`;
    else lignes.push(m);
  });
  if (lignes.length > max) return [...lignes.slice(0, max - 1), `${lignes.slice(max - 1).join(' ').slice(0, 13)}…`];
  return lignes;
};

// ── Logos : copie locale (data URL), chargée une seule fois par adresse ─────────────────
const logos = new Map(); // url → data URL | 'echec' | Promise
const logoPret = (url) => {
  const v = logos.get(url);
  if (typeof v === 'string') return v === 'echec' ? null : v;
  if (!v) {
    const p = fetch(url, { mode: 'cors' })
      .then(r => (r.ok ? r.blob() : Promise.reject(new Error('logo'))))
      .then(blob => new Promise((ok, ko) => {
        const lecteur = new FileReader();
        lecteur.onload = () => ok(lecteur.result);
        lecteur.onerror = ko;
        lecteur.readAsDataURL(blob);
      }))
      .then((data) => { logos.set(url, data); window.dispatchEvent(new Event(EVT_IMAGE_DEFAUT_PRETE)); })
      .catch(() => logos.set(url, 'echec'));
    logos.set(url, p);
  }
  return null;
};
// Logo en PNG carré, de taille raisonnable (adresse Cloudinary)
const adresseLogo = (logo) => (logo && logo.includes('/upload/')
  ? logo.replace(/\/upload\/(?:[^/]*,[^/]*\/)?/, '/upload/c_fill,w_400,h_400,f_png/')
  : logo);

const cache = new Map();
const imageDeMarque = ({ nom, logo, forme }) => {
  const url = logo ? adresseLogo(logo) : null;
  const donneesLogo = url ? logoPret(url) : null;
  const cle = `${nom}|${donneesLogo ? url : ''}|${forme}`;
  if (cache.has(cle)) return cache.get(cle);

  let contenu;
  if (donneesLogo) {
    // Logo seul, en grand (rond ou carré arrondi, comme choisi à l'envoi du logo)
    const rayon = forme === 'carre' ? 56 : 150;
    contenu = `<clipPath id="l"><rect x="150" y="44" width="300" height="300" rx="${rayon}"/></clipPath>`
      + `<rect x="144" y="38" width="312" height="312" rx="${rayon + 6}" fill="#fff"/>`
      + `<image href="${donneesLogo}" x="150" y="44" width="300" height="300" preserveAspectRatio="xMidYMid slice" clip-path="url(#l)"/>`;
  } else {
    // Pas de logo (ou pas encore chargé) : le nom
    const lignes = lignesDu(nom, 3);
    const taille = Math.max(38, Math.min(72, Math.floor(520 / Math.max(...lignes.map(l => l.length), 6))));
    const hauteurLigne = taille * 1.2;
    const debut = 200 - ((lignes.length - 1) * hauteurLigne) / 2;
    contenu = lignes.map((l, k) => `<text x="300" y="${Math.round(debut + k * hauteurLigne)}" text-anchor="middle" dominant-baseline="middle"`
      + ` font-family="Segoe UI, Arial, sans-serif" font-size="${taille}" font-weight="700" fill="#0f2027">${echapper(l)}</text>`).join('');
  }
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400" viewBox="0 0 600 400">'
    + '<rect width="600" height="400" fill="#eef2f6"/><rect x="0" y="388" width="600" height="12" fill="#00d4aa"/>'
    + `${contenu}</svg>`;
  const resultat = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  cache.set(cle, resultat);
  return resultat;
};

// Adresse de l'image à afficher pour un produit sans photo, selon la page en cours
export const imageProduitParDefaut = () => {
  const segments = window.location.pathname.split('/').filter(Boolean);
  // Page vitrine (/catalogue/<slug> ou /<slug>) : marque de la boutique ; sinon celle de l'application
  const vitrine = segments[0] === 'catalogue' || segments.length === 1 ? marqueEcranChargement() : null;
  const marque = vitrine?.nom ? vitrine : marqueApplication;
  return marque ? imageDeMarque(marque) : defaultProduit;
};

// Réaffiche le composant quand un logo vient d'être chargé (pages qui montrent des produits)
export const useImageParDefautPrete = () => {
  const [, setVersion] = useState(0);
  useEffect(() => {
    const surPret = () => setVersion(v => v + 1);
    window.addEventListener(EVT_IMAGE_DEFAUT_PRETE, surPret);
    return () => window.removeEventListener(EVT_IMAGE_DEFAUT_PRETE, surPret);
  }, []);
};
