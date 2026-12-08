// Bandeau « Installer GesTrack » de l'application : téléphone, tablette ET ordinateur.
//  - Chrome / Edge / Samsung Internet / Opera (mobile et ordinateur) : bouton « Installer » qui
//    ouvre la fenêtre d'installation du navigateur (évènement retenu dès le chargement, voir
//    utils/installationAppli.js). Acceptée → le bandeau ne revient plus.
//  - iPhone / iPad : « Touchez Partager puis Sur l'écran d'accueil ».
//  - Safari sur Mac (macOS 14+) : « Fichier › Ajouter au Dock ».
//  - Firefox sur ordinateur (installation impossible) : rien.
// Jamais affiché dans l'application installée. Fermé avec la croix → ne revient plus sur cet appareil.
// Placement responsive : voir .bandeau-installer dans src/index.css.
import React, { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faTimes, faDownload, faArrowUpFromBracket, faSquarePlus } from '@fortawesome/free-solid-svg-icons';
import useInstallPWA from '@/hooks/useInstallPWA';

const CLE_FERME = 'gt-installer-app-ferme';
const fermeAvant = () => { try { return localStorage.getItem(CLE_FERME) === '1'; } catch { return false; } };

const BandeauInstallerApp = () => {
  const { peutInstaller, estInstalle, mode, installer } = useInstallPWA();
  const [ferme, setFerme] = useState(fermeAvant);

  if (ferme || estInstalle || !mode) return null;
  if (mode === 'invite' && !peutInstaller) return null; // le navigateur n'a (pas encore) proposé l'installation

  const fermer = () => {
    try { localStorage.setItem(CLE_FERME, '1'); } catch { /* stockage indisponible */ }
    setFerme(true);
  };

  let sousTitre;
  if (mode === 'ios') {
    sousTitre = (
      <>
        Touchez <FontAwesomeIcon icon={faArrowUpFromBracket} className="mx-1" style={{ color: '#2563eb' }} />
        <strong>Partager</strong> puis <FontAwesomeIcon icon={faSquarePlus} className="mx-1" />
        <strong>Sur l'écran d'accueil</strong>.
      </>
    );
  } else if (mode === 'mac-safari') {
    sousTitre = <>Dans la barre des menus : <strong>Fichier › Ajouter au Dock</strong>.</>;
  } else {
    sousTitre = 'Ouvrez GesTrack en un clic, dans sa propre fenêtre.';
  }

  return (
    <div className="bandeau-installer" role="dialog" aria-label="Installer l'application GesTrack">
      <div className="d-flex align-items-center gap-3">
        <img src="/logo192.png" alt="" width={40} height={40} className="flex-shrink-0" style={{ borderRadius: 10 }} />
        <div className="flex-grow-1" style={{ minWidth: 0, lineHeight: 1.3 }}>
          <div className="fw-semibold" style={{ fontSize: 14 }}>Installer GesTrack</div>
          <div style={{ fontSize: 12.5, color: 'var(--bs-secondary-color)' }}>{sousTitre}</div>
        </div>
        {mode === 'invite' && (
          <button type="button" onClick={installer}
            className="btn btn-sm fw-semibold d-flex align-items-center gap-2 flex-shrink-0"
            style={{ background: '#00a881', color: '#fff', borderRadius: 999, border: 'none', padding: '6px 14px' }}>
            <FontAwesomeIcon icon={faDownload} /> Installer
          </button>
        )}
        <button type="button" className="btn btn-sm p-1 flex-shrink-0 align-self-start" aria-label="Fermer"
          style={{ color: 'var(--bs-secondary-color)', border: 'none' }} onClick={fermer}>
          <FontAwesomeIcon icon={faTimes} />
        </button>
      </div>
    </div>
  );
};

export default BandeauInstallerApp;
