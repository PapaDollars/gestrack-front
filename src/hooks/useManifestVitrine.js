// Pages vitrine (catalogue /catalogue/<slug>, boutique protégée /<slug>) : ce que le navigateur
// du client propose d'installer.
//  - Boutique au forfait payant (marque reçue du serveur) : la boutique elle-même — son nom, son
//    logo, son catalogue (description servie par api/manifest.js).
//  - Sinon : rien. L'application GesTrack (description /manifest.json) est pour les vendeurs,
//    jamais proposée aux clients d'une boutique.
// En quittant la page vitrine, tout est remis comme avant (GesTrack).
// Même règle que le script de public/index.html (appliquée avant le chargement de React).
import { useEffect } from 'react';

const lien = (rel) => document.querySelector(`link[rel="${rel}"]`);
const meta = (nom) => document.querySelector(`meta[name="${nom}"]`);
// Valeurs de GesTrack (public/index.html), remises en quittant la page vitrine — fixes, car le
// script de index.html a déjà pu remplacer la description par celle de la boutique
const GESTRACK = { manifeste: '/manifest.json', apple: '/apple-touch-icon.png', nom: 'GesTrack' };
const iconeApple = (logo) => (logo && logo.includes('/upload/')
  ? logo.replace('/upload/', '/upload/c_pad,b_white,w_180,h_180,f_png/')
  : null);

// page : 'catalogue' | 'boutique' ; pret : réponse du serveur reçue (marque connue)
const useManifestVitrine = ({ slug, page, marque, pret }) => {
  useEffect(() => {
    if (!slug || !pret) return undefined;
    const manifeste = lien('manifest');
    const apple = lien('apple-touch-icon');
    const titreApple = meta('apple-mobile-web-app-title');
    const nomAppli = meta('application-name');

    if (marque?.nom) {
      const href = `/api/manifest?slug=${encodeURIComponent(slug)}&page=${page}`;
      if (manifeste) manifeste.setAttribute('href', href);
      else {
        const l = document.createElement('link');
        l.rel = 'manifest'; l.href = href;
        document.head.appendChild(l);
      }
      // iPhone (« Sur l'écran d'accueil ») : nom et icône de la boutique
      if (titreApple) titreApple.setAttribute('content', marque.nom);
      if (nomAppli) nomAppli.setAttribute('content', marque.nom);
      const icone = iconeApple(marque.logo);
      if (apple && icone) apple.setAttribute('href', icone);
    } else if (manifeste) {
      // Pas de forfait payant : aucune installation proposée sur cette page
      manifeste.remove();
    }

    return () => {
      // Retour à GesTrack (lien de la description remis s'il avait été retiré)
      let l = lien('manifest');
      if (!l) {
        l = document.createElement('link');
        l.rel = 'manifest';
        document.head.appendChild(l);
      }
      l.setAttribute('href', GESTRACK.manifeste);
      if (apple) apple.setAttribute('href', GESTRACK.apple);
      if (titreApple) titreApple.setAttribute('content', GESTRACK.nom);
      if (nomAppli) nomAppli.setAttribute('content', GESTRACK.nom);
    };
  }, [slug, page, marque?.nom, marque?.logo, pret]); // eslint-disable-line
};

export default useManifestVitrine;
