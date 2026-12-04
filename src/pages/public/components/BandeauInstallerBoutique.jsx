// Bandeau « Installer <boutique> » des pages vitrine (catalogue et boutique protégée) : le client
// installe la boutique comme une application, sans passer par le menu ⋮ du navigateur.
//  - Android / ordinateur (Chrome, Edge…) : le bouton ouvre directement la fenêtre d'installation
//    du navigateur (événement retenu dès le chargement, voir src/index.js).
//  - iPhone / iPad (Safari) : pas d'installation automatique possible → le bouton explique
//    « Partager › Sur l'écran d'accueil ».
// Affiché seulement pour une boutique au forfait payant (sa description d'application existe),
// jamais dans l'application déjà installée, ni pour le catalogue qui a son appli Play Store
// (BandeauAppli). Fermé avec la croix → caché 24 h pour cette boutique sur cet appareil.
import React, { useEffect, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faTimes, faDownload, faArrowUpFromBracket, faSquarePlus } from '@fortawesome/free-solid-svg-icons';
import { APPLI_ANDROID } from '@/utils/url/frontend';
import { imageOptimisee } from '@/utils/images';

const DELAI_FERME = 24 * 60 * 60 * 1000; // 24 h
const cleFerme = (slug) => `gt-installer-boutique-ferme-${slug}`;
const EVENEMENT = 'gestrack:boutique-installable';

const estInstallee = () => window.matchMedia?.('(display-mode: standalone)').matches
  || window.matchMedia?.('(display-mode: fullscreen)').matches
  || window.navigator.standalone === true;
const estIOS = () => /iPhone|iPad|iPod/i.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const fermeRecemment = (slug) => {
  try { return Date.now() - Number(localStorage.getItem(cleFerme(slug)) || 0) < DELAI_FERME; } catch { return false; }
};

const BandeauInstallerBoutique = ({ slug, marque }) => {
  const [evenement, setEvenement] = useState(() => window.__installBoutique || null);
  const [ferme, setFerme] = useState(() => fermeRecemment(slug));
  const [aideIOS, setAideIOS] = useState(false);

  useEffect(() => {
    const surInstallable = () => setEvenement(window.__installBoutique || null);
    const surInstallee = () => { window.__installBoutique = null; setEvenement(null); setFerme(true); };
    window.addEventListener(EVENEMENT, surInstallable);
    window.addEventListener('appinstalled', surInstallee);
    return () => {
      window.removeEventListener(EVENEMENT, surInstallable);
      window.removeEventListener('appinstalled', surInstallee);
    };
  }, []);

  if (!marque?.nom || ferme || slug === APPLI_ANDROID.slug || estInstallee()) return null;
  const ios = estIOS();
  if (!evenement && !ios) return null; // navigateur qui ne sait pas installer : rien à proposer

  const fermer = () => {
    try { localStorage.setItem(cleFerme(slug), String(Date.now())); } catch { /* rien à faire */ }
    setFerme(true);
  };
  const installer = async () => {
    if (!evenement) { setAideIOS(a => !a); return; }
    evenement.prompt();
    const { outcome } = await evenement.userChoice;
    window.__installBoutique = null;
    setEvenement(null);
    if (outcome === 'accepted') setFerme(true);
  };

  return (
    <div style={{ flexShrink: 0, background: '#fff', borderBottom: '1px solid #e2e8f0' }}>
      <div className="d-flex align-items-center gap-2 px-3 py-2">
        <button type="button" className="btn btn-sm p-1 flex-shrink-0" aria-label="Fermer"
          style={{ color: '#94a3b8', border: 'none' }} onClick={fermer}>
          <FontAwesomeIcon icon={faTimes} />
        </button>
        {marque.logo && (
          <img src={imageOptimisee(marque.logo, 80)} alt="" width={36} height={36} className="flex-shrink-0"
            style={{ borderRadius: marque.forme === 'carre' ? 8 : '50%', objectFit: 'cover' }} />
        )}
        <div className="flex-grow-1" style={{ minWidth: 0, lineHeight: 1.25 }}>
          <div className="fw-semibold text-truncate" style={{ fontSize: 14, color: '#1e293b' }}>Installer {marque.nom}</div>
          <div className="text-truncate" style={{ fontSize: 12, color: '#64748b' }}>Notre catalogue sur votre téléphone, en un geste</div>
        </div>
        <button type="button" onClick={installer}
          className="btn btn-sm fw-semibold d-flex align-items-center gap-2 flex-shrink-0"
          style={{ background: '#00a881', color: '#fff', borderRadius: 999, border: 'none', padding: '6px 14px' }}>
          <FontAwesomeIcon icon={faDownload} /> Installer
        </button>
      </div>
      {aideIOS && (
        <div className="px-3 pb-2 small" style={{ color: '#334155' }}>
          Touchez <FontAwesomeIcon icon={faArrowUpFromBracket} className="mx-1" style={{ color: '#2563eb' }} /><strong>Partager</strong>
          {' '}en bas de l'écran, puis <FontAwesomeIcon icon={faSquarePlus} className="mx-1" /><strong>Sur l'écran d'accueil</strong>.
        </div>
      )}
    </div>
  );
};

export default BandeauInstallerBoutique;
