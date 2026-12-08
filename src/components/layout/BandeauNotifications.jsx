// Bandeau « Activer les notifications » : proposé UNE fois, en haut des pages de l'application,
// quand cet appareil peut recevoir les notifications push mais ne les a encore ni acceptées ni
// refusées. La permission n'est demandée qu'au clic sur « Activer ». Croix → ne revient plus.
// Réglages complets : Paramètres › Notifications.
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBell, faTimes } from '@fortawesome/free-solid-svg-icons';
import { useAuth } from '@/context/AuthContext';
import { ROUTES } from '@/utils/url/frontend';
import {
  EVT_PREFS_NOTIF, obtenirPreferences, etatAppareil, activerSurCetAppareil,
} from '@/services/notificationsPush';

const CLE_FERME = 'gt-bandeau-notifications-ferme';
const dejaFerme = () => { try { return localStorage.getItem(CLE_FERME) === '1'; } catch { return false; } };

const BandeauNotifications = () => {
  const { utilisateur } = useAuth();
  const [visible, setVisible] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [bloque, setBloque] = useState(false);

  useEffect(() => {
    if (dejaFerme()) return undefined;
    const verifier = async () => {
      const prefs = obtenirPreferences();
      if (!prefs.pushConfigure || !prefs.notificationsActives) { setVisible(false); return; }
      const etat = await etatAppareil();
      setVisible(etat === 'inactif' && Notification.permission === 'default');
    };
    verifier();
    window.addEventListener(EVT_PREFS_NOTIF, verifier);
    return () => window.removeEventListener(EVT_PREFS_NOTIF, verifier);
  }, []);

  if (!visible && !bloque) return null;

  const fermer = () => {
    try { localStorage.setItem(CLE_FERME, '1'); } catch { /* stockage indisponible */ }
    setVisible(false); setBloque(false);
  };
  const activer = async () => {
    setEnCours(true);
    try {
      const etat = await activerSurCetAppareil(utilisateur?.uid);
      if (etat === 'actif') fermer();
      else if (etat === 'bloque') { setVisible(false); setBloque(true); }
    } catch { /* réessayable depuis Paramètres › Notifications */ }
    setEnCours(false);
  };

  return (
    <div className="d-flex align-items-center gap-2 mb-3 px-3 py-2"
      style={{ background: 'rgba(0,168,129,0.08)', border: '1px solid rgba(0,168,129,0.35)', borderRadius: 12, flexShrink: 0 }}>
      <FontAwesomeIcon icon={faBell} style={{ color: '#00a881' }} className="flex-shrink-0" />
      <div className="flex-grow-1 small" style={{ minWidth: 0, color: 'var(--bs-body-color)' }}>
        {bloque ? (
          <>Les notifications sont bloquées par le navigateur. <Link to={ROUTES.parametresOnglet('notifications')}>Voir comment les autoriser</Link>.</>
        ) : (
          <><strong>Soyez prévenu tout de suite</strong> quand un client vous écrit ou qu'une dette est à relancer, même appli fermée.</>
        )}
      </div>
      {!bloque && (
        <button type="button" className="btn btn-sm fw-semibold flex-shrink-0" disabled={enCours} onClick={activer}
          style={{ background: '#00a881', color: '#fff', borderRadius: 999, border: 'none', padding: '4px 14px' }}>
          {enCours ? '…' : 'Activer'}
        </button>
      )}
      <button type="button" className="btn btn-sm p-1 flex-shrink-0" aria-label="Fermer" onClick={fermer}
        style={{ color: 'var(--bs-secondary-color)', border: 'none' }}>
        <FontAwesomeIcon icon={faTimes} />
      </button>
    </div>
  );
};

export default BandeauNotifications;
