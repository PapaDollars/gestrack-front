// Point d'entrée principal de l'application React
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from '@/App';
import { bloquerMoletteSurChampsNombre, activerPaveNumerique } from '@/utils/champsNombre';
import { activerToucheRecherche } from '@/utils/champsRecherche';

// La molette ne modifie plus les champs nombre (prix, quantités) — voir utils/champsNombre.js
bloquerMoletteSurChampsNombre();
// Mobile : pavé numérique (et non clavier complet) sur tous les champs prix / montant / quantité
activerPaveNumerique();
// Champs de recherche : touche « Rechercher » qui ferme le clavier — voir utils/champsRecherche.js
activerToucheRecherche();

// Pages vitrine d'une boutique (forfait payant, voir hooks/useManifestVitrine.js) : la
// proposition d'installation du navigateur est retenue dès le chargement — avant que la page
// React ne soit prête — pour que le bandeau « Installer <boutique> » de la page l'ouvre au
// bon moment (pages/public/components/BandeauInstallerBoutique.jsx). Ailleurs (application
// GesTrack des vendeurs) : rien ne change, le navigateur garde sa proposition habituelle.
window.addEventListener('beforeinstallprompt', (e) => {
  const lien = document.querySelector('link[rel="manifest"]');
  if (!lien || !(lien.getAttribute('href') || '').startsWith('/api/manifest')) return;
  e.preventDefault();
  window.__installBoutique = e;
  window.dispatchEvent(new Event('gestrack:boutique-installable'));
});

// Service worker : page « Pas de connexion » personnalisée au lieu de l'erreur du navigateur
// (voir public/sw.js). En production seulement : en local il gênerait le rechargement à chaud.
if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => { /* non bloquant */ });
  });
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
