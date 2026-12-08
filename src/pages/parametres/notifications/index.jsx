// Paramètres › Notifications : recevoir ou non les notifications (push + son dans l'appli), puis
// pour chaque type : avec son, sans son (notification reçue en silence) ou désactivé ; et l'état
// de CET appareil.
// Les préférences sont enregistrées sur le serveur, qui les applique avant chaque envoi.
import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faBell, faBellSlash, faVolumeHigh, faVolumeXmark, faCheckCircle, faTriangleExclamation, faMobileScreen, faCircleInfo,
} from '@fortawesome/free-solid-svg-icons';
import { useAuth } from '@/context/AuthContext';
import {
  EVT_PREFS_NOTIF, obtenirPreferences, chargerPreferences, modifierPreferences,
  etatAppareil, activerSurCetAppareil, desactiverSurCetAppareil,
} from '@/services/notificationsPush';

const STYLE_CARTE = { borderRadius: 14 };

const TYPES = [
  { id: 'messages', libelle: 'Messages des clients', detail: 'Un client vous écrit depuis votre page vitrine' },
  { id: 'rappels', libelle: 'Rappels de dettes', detail: 'Des dettes sont à relancer (chaque matin à 9h01)' },
  { id: 'compte', libelle: 'Compte et abonnement', detail: 'Activation, fin d\'abonnement, limite du jour, annonces' },
];

// État de cet appareil quand il ne reçoit pas les notifications
const ETATS = {
  inactif: {
    icone: faBell, couleur: '#0ea5e9',
    titre: 'Pas encore activées sur cet appareil',
    texte: 'Activez-les pour être prévenu même quand GesTrack est fermé.',
  },
  bloque: {
    icone: faTriangleExclamation, couleur: '#d97706',
    titre: 'Bloquées par le navigateur',
    texte: 'Ordinateur : cliquez sur l\'icône à gauche de l\'adresse du site › Notifications › Autoriser, puis rechargez la page. '
      + 'Android : Paramètres du téléphone › Applications › Chrome (ou GesTrack) › Notifications › Autoriser.',
  },
  'ios-installer': {
    icone: faMobileScreen, couleur: '#0ea5e9',
    titre: 'Sur iPhone / iPad : installez d\'abord l\'application',
    texte: 'Dans Safari, touchez Partager puis « Sur l\'écran d\'accueil », puis ouvrez GesTrack depuis son icône pour activer les notifications (iOS 16.4 ou plus récent).',
  },
  'non-supporte': {
    icone: faCircleInfo, couleur: '#64748b',
    titre: 'Navigateur non compatible',
    texte: 'Ce navigateur ne permet pas les notifications. Utilisez Chrome, Edge, Firefox ou Safari dans une version récente.',
  },
  serveur: {
    icone: faCircleInfo, couleur: '#64748b',
    titre: 'Notifications push indisponibles pour le moment',
    texte: 'Elles ne sont pas encore configurées sur le serveur. Le son dans l\'application fonctionne déjà.',
  },
};

// Pour un type : avec son / sans son / désactivé
const CHOIX = [
  { valeur: 'son', libelle: 'Avec son', icone: faVolumeHigh },
  { valeur: 'muet', libelle: 'Sans son', icone: faVolumeXmark },
  { valeur: 'off', libelle: 'Désactivé', icone: faBellSlash },
];
const choixDe = (prefs, type) => {
  if (prefs.types?.[type] === false) return 'off';
  return prefs.sons?.[type] === false ? 'muet' : 'son';
};
const majPourChoix = (type, choix) => (choix === 'off'
  ? { types: { [type]: false } }
  : { types: { [type]: true }, sons: { [type]: choix === 'son' } });

const ChoixType = ({ type, libelle, detail, valeur, desactive, onChange }) => (
  <div className="d-flex flex-column flex-sm-row align-items-sm-center justify-content-between gap-2 py-2"
    style={{ opacity: desactive ? 0.5 : 1 }}>
    <div style={{ minWidth: 0 }}>
      <div className="fw-semibold" style={{ color: 'var(--bs-body-color)' }}>{libelle}</div>
      <div className="small text-muted">{detail}</div>
    </div>
    <div className="btn-group btn-group-sm flex-shrink-0" role="radiogroup" aria-label={libelle}>
      {CHOIX.map(c => {
        const id = `notif-${type}-${c.valeur}`;
        const actif = valeur === c.valeur;
        return (
          <React.Fragment key={c.valeur}>
            <input type="radio" className="btn-check" name={`notif-${type}`} id={id} autoComplete="off"
              checked={actif} disabled={desactive} onChange={() => onChange(c.valeur)} />
            <label htmlFor={id} className="btn d-flex align-items-center gap-1"
              style={{
                fontSize: 12.5, whiteSpace: 'nowrap',
                border: '1px solid var(--bs-border-color)',
                background: actif ? (c.valeur === 'off' ? '#64748b' : '#00a881') : 'transparent',
                color: actif ? '#fff' : 'var(--bs-body-color)',
              }}>
              <FontAwesomeIcon icon={c.icone} /> {c.libelle}
            </label>
          </React.Fragment>
        );
      })}
    </div>
  </div>
);

const Interrupteur = ({ id, libelle, detail, coche, desactive, onChange }) => (
  <div className="d-flex align-items-start justify-content-between gap-3 py-2">
    <label htmlFor={id} className="flex-grow-1" style={{ cursor: desactive ? 'default' : 'pointer', opacity: desactive ? 0.5 : 1 }}>
      <div className="fw-semibold" style={{ color: 'var(--bs-body-color)' }}>{libelle}</div>
      {detail && <div className="small text-muted">{detail}</div>}
    </label>
    <div className="form-check form-switch m-0 flex-shrink-0">
      <input id={id} className="form-check-input" type="checkbox" role="switch" style={{ width: '2.6em', height: '1.4em' }}
        checked={coche} disabled={desactive} onChange={(e) => onChange(e.target.checked)} />
    </div>
  </div>
);

const Notifications = () => {
  const { utilisateur } = useAuth();
  const [prefs, setPrefs] = useState(obtenirPreferences);
  const [etat, setEtat] = useState(null);
  const [enCours, setEnCours] = useState(false);

  const rafraichirEtat = useCallback(async () => setEtat(await etatAppareil()), []);

  useEffect(() => {
    const maj = () => { setPrefs(obtenirPreferences()); rafraichirEtat(); };
    chargerPreferences().then(maj).catch(() => toast.error('Impossible de charger vos préférences'));
    window.addEventListener(EVT_PREFS_NOTIF, maj);
    return () => window.removeEventListener(EVT_PREFS_NOTIF, maj);
  }, [rafraichirEtat]);

  const enregistrer = async (maj) => {
    try { await modifierPreferences(maj); return true; }
    catch { toast.error('Préférence non enregistrée, réessayez'); return false; }
  };

  const activerAppareil = async () => {
    setEnCours(true);
    try { setEtat(await activerSurCetAppareil(utilisateur?.uid)); }
    catch { toast.error('Activation impossible sur cet appareil, réessayez'); }
    setEnCours(false);
  };

  const changerNotifications = async (actives) => {
    setEnCours(true);
    if (actives) {
      if (await enregistrer({ notificationsActives: true })) {
        const e = await etatAppareil();
        if (e === 'inactif') {
          try { setEtat(await activerSurCetAppareil(utilisateur?.uid)); } catch { await rafraichirEtat(); }
        }
      }
    } else {
      await desactiverSurCetAppareil().catch(() => {});
      await enregistrer({ notificationsActives: false });
      await rafraichirEtat();
    }
    setEnCours(false);
  };

  const actives = prefs.notificationsActives;
  const infoEtat = actives && etat && etat !== 'actif' ? ETATS[etat] : null;

  return (
    <div className="row g-3">
      <div className="col-12">
        <div className="card border-0 shadow-sm" style={STYLE_CARTE}>
          <div className="card-body p-4">
            <h6 className="fw-semibold mb-2 d-flex align-items-center gap-2" style={{ color: 'var(--bs-body-color)' }}>
              <FontAwesomeIcon icon={faBell} style={{ color: '#00a881' }} /> Activation
            </h6>
            <Interrupteur id="notif-actives" libelle="Recevoir les notifications"
              detail="Sur ce téléphone ou cet ordinateur, même quand GesTrack est fermé, et un son quand l'appli est ouverte."
              coche={actives} desactive={enCours} onChange={changerNotifications} />

            {actives && etat === 'actif' && (
              <div className="small mt-2 d-flex align-items-center gap-2" style={{ color: '#00a881' }}>
                <FontAwesomeIcon icon={faCheckCircle} /> Activées sur cet appareil
              </div>
            )}
            {infoEtat && (
              <div className="mt-3 p-3 d-flex gap-3" data-etat-appareil={etat}
                style={{ background: 'var(--bs-tertiary-bg)', border: '1px solid var(--bs-border-color)', borderRadius: 12 }}>
                <FontAwesomeIcon icon={infoEtat.icone} style={{ color: infoEtat.couleur, marginTop: 3 }} />
                <div className="flex-grow-1">
                  <div className="fw-semibold small" style={{ color: 'var(--bs-body-color)' }}>{infoEtat.titre}</div>
                  <div className="small text-muted">{infoEtat.texte}</div>
                  {etat === 'inactif' && (
                    <button type="button" className="btn btn-sm fw-semibold mt-2" disabled={enCours} onClick={activerAppareil}
                      style={{ background: '#00a881', color: '#fff', borderRadius: 999, border: 'none', padding: '5px 16px' }}>
                      Activer sur cet appareil
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="col-12">
        <div className="card border-0 shadow-sm" style={STYLE_CARTE}>
          <div className="card-body p-4">
            <h6 className="fw-semibold mb-2 d-flex align-items-center gap-2" style={{ color: 'var(--bs-body-color)' }}>
              <FontAwesomeIcon icon={faVolumeHigh} style={{ color: '#00a881' }} /> Pour chaque type de notification
            </h6>
            <div className="small text-muted mb-2">
              <strong>Sans son</strong> : vous recevez la notification, mais en silence.
              {' '}<strong>Désactivé</strong> : aucune notification de ce type.
            </div>
            {TYPES.map(t => (
              <ChoixType key={t.id} type={t.id} libelle={t.libelle} detail={t.detail}
                valeur={choixDe(prefs, t.id)} desactive={!actives || enCours}
                onChange={(choix) => enregistrer(majPourChoix(t.id, choix))} />
            ))}
            <div className="small text-muted mt-2">
              Le centre de notifications et les compteurs de l'application restent toujours à jour.
              Appli fermée, la notification utilise le son habituel du téléphone.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Notifications;
