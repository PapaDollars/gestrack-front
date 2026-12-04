// Accès payant : écran de blocage (compte en attente / expiré / bloqué) et bandeau de
// période d'essai. L'état vient de /auth/me (champ `acces`) et des réponses 403 « ACCES_* »
// du serveur (événement `gestrack:acces-refuse` émis par services/api.js).
import React, { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faHourglassHalf, faGaugeHigh, faBan, faLock, faEnvelope, faSignOutAlt, faTimes, faCrown, faRedo, faTags,
} from '@fortawesome/free-solid-svg-icons';
import { useAuth } from '@/context/AuthContext';
import { Link } from 'react-router-dom';
import { EMAIL_CONTACT, mailto, ROUTES } from '@/utils/url/frontend';


const dateFr = (iso) => iso
  ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
  : '';

const CONTENUS = {
  ACCES_EN_ATTENTE: {
    icon: faHourglassHalf, couleur: '#d97706', fond: '#fef3c7',
    titre: 'Compte en attente d\'approbation',
    texte: 'Votre compte a bien été créé. Il doit être approuvé par l\'administrateur avant que vous puissiez utiliser GesTrack.',
  },
  ACCES_EXPIRE: {
    icon: faLock, couleur: '#dc2626', fond: '#fee2e2',
    titre: 'Période gratuite terminée',
    texte: 'Votre accès gratuit à GesTrack est arrivé à son terme. Contactez l\'administrateur pour passer à la version Pro et retrouver toutes vos données.',
  },
  ACCES_BLOQUE: {
    icon: faBan, couleur: '#dc2626', fond: '#fee2e2',
    titre: 'Accès bloqué',
    texte: 'L\'accès de votre compte à GesTrack a été bloqué par l\'administrateur.',
  },
};

// Écran plein contenu affiché à la place de l'application
export const EcranAccesBloque = ({ acces }) => {
  const { utilisateur, deconnexion } = useAuth();
  const c = CONTENUS[acces?.code] || CONTENUS.ACCES_EN_ATTENTE;
  const sujet = 'Activation de mon compte GesTrack Pro';
  const corps = `Bonjour,\n\nJe souhaite activer mon compte GesTrack (${utilisateur?.email || ''}).\n\nMerci.`;

  return (
    <div className="d-flex align-items-center justify-content-center h-100 py-4">
      <div className="card border-0 shadow-sm text-center" style={{ borderRadius: 20, maxWidth: 520, width: '100%' }}>
        <div className="card-body p-4 p-md-5">
          <div className="d-inline-flex align-items-center justify-content-center rounded-circle mb-3"
            style={{ width: 76, height: 76, background: c.fond }}>
            <FontAwesomeIcon icon={c.icon} style={{ color: c.couleur, fontSize: 32 }} />
          </div>
          <h4 className="fw-bold mb-2" style={{ color: 'var(--bs-body-color)' }}>{c.titre}</h4>
          <p className="text-muted mb-4">{c.texte}</p>

          <div className="rounded-3 p-3 mb-4 text-start" style={{ background: 'var(--bs-secondary-bg)' }}>
            <div className="small text-muted mb-1">Contactez l'administrateur :</div>
            <div className="fw-semibold d-flex align-items-center gap-2" style={{ color: 'var(--bs-body-color)' }}>
              <FontAwesomeIcon icon={faEnvelope} style={{ color: '#00d4aa' }} /> {EMAIL_CONTACT}
            </div>
            {utilisateur?.email && (
              <div className="small text-muted mt-2">Votre compte : <strong>{utilisateur.email}</strong></div>
            )}
          </div>

          <div className="d-flex gap-2 justify-content-center flex-wrap">
            <a className="btn text-white d-flex align-items-center gap-2" style={{ background: '#00d4aa', borderRadius: 10 }}
              href={mailto(EMAIL_CONTACT, { sujet, corps })}>
              <FontAwesomeIcon icon={faEnvelope} /> Écrire à l'administrateur
            </a>
            <Link to={ROUTES.tarifs} className="btn btn-light d-flex align-items-center gap-2" style={{ borderRadius: 10 }}>
              <FontAwesomeIcon icon={faTags} /> Voir les tarifs
            </Link>
            <button className="btn btn-light d-flex align-items-center gap-2" style={{ borderRadius: 10 }}
              onClick={() => window.location.reload()} title="Vérifier si mon compte a été approuvé">
              <FontAwesomeIcon icon={faRedo} /> Vérifier
            </button>
            <button className="btn btn-light d-flex align-items-center gap-2" style={{ borderRadius: 10 }}
              onClick={deconnexion}>
              <FontAwesomeIcon icon={faSignOutAlt} /> Déconnexion
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// Bandeau discret pendant la période d'essai (masquable pour la session en cours)
export const BandeauEssai = ({ acces }) => {
  const cle = 'gestrack_bandeau_essai_masque';
  const [masque, setMasque] = useState(() => {
    try { return sessionStorage.getItem(cle) === '1'; } catch { return false; }
  });
  const estEssai = acces?.statutAcces === 'essai';
  const finPro = acces?.statutAcces === 'actif' && acces?.mode === 'complet' && acces?.dateLimiteAcces;
  if (masque || !acces?.dateLimiteAcces || !(estEssai || finPro)) return null;

  const jours = Math.max(0, Math.ceil((new Date(acces.dateLimiteAcces).getTime() - Date.now()) / 86400000));
  const urgent = jours <= 7;
  if (finPro && !urgent) return null; // abonnement Pro : rappel seulement la dernière semaine
  const masquer = () => {
    setMasque(true);
    try { sessionStorage.setItem(cle, '1'); } catch { /* navigation privée */ }
  };

  return (
    <div className="d-flex align-items-center gap-2 px-3 py-2 mb-3 flex-wrap"
      style={{ borderRadius: 12, background: urgent ? '#fee2e2' : '#e0f2fe', color: urgent ? '#991b1b' : '#075985', fontSize: 'var(--txt-base)' }}>
      <FontAwesomeIcon icon={urgent ? faHourglassHalf : faCrown} />
      <span className="flex-grow-1">
        <strong>{jours} jour{jours > 1 ? 's' : ''} {finPro ? `d'abonnement Pro (plan ${acces.plan || ''})` : 'd\'accès gratuit'} restant{jours > 1 ? 's' : ''}</strong>
        {' '}(jusqu'au {dateFr(acces.dateLimiteAcces)}). {finPro ? 'Renouvelez votre plan' : 'Passez à la version Pro'} : <Link to={ROUTES.tarifs} style={{ color: 'inherit', fontWeight: 600 }}>voir les tarifs</Link>.
      </span>
      <a className="btn btn-sm text-white" style={{ background: urgent ? '#dc2626' : '#0369a1', borderRadius: 8 }}
        href={mailto(EMAIL_CONTACT, { sujet: 'Passage à GesTrack Pro' })}>
        Contacter
      </a>
      <button className="btn btn-sm p-1" style={{ color: 'inherit' }} onClick={masquer} title="Masquer">
        <FontAwesomeIcon icon={faTimes} />
      </button>
    </div>
  );
};

// Bandeau de la version gratuite limitée : modules disponibles, consommation du jour et
// lien vers les tarifs (masquable pour la session)
export const BandeauLimite = ({ acces }) => {
  const cle = 'gestrack_bandeau_limite_masque';
  const [masque, setMasque] = useState(() => {
    try { return sessionStorage.getItem(cle) === '1'; } catch { return false; }
  });
  if (masque || acces?.autorise === false || acces?.mode !== 'limite') return null;
  const masquer = () => {
    setMasque(true);
    try { sessionStorage.setItem(cle, '1'); } catch { /* navigation privée */ }
  };
  const l = acces.limites;
  const u = acces.usage;
  return (
    <div className="d-flex align-items-center gap-2 px-3 py-2 mb-3 flex-wrap"
      style={{ borderRadius: 12, background: '#fef3c7', color: '#92400e', fontSize: 'var(--txt-base)' }}>
      <FontAwesomeIcon icon={faLock} />
      <span className="flex-grow-1">
        <strong>{acces.aboExpire ? 'Abonnement terminé — version gratuite' : 'Version gratuite'}</strong> : Clients, Dettes et Boutique
        {l && <> · {u ? `${u.lectures} / ` : ''}{l.lectures} lectures et {u ? `${u.ecritures} / ` : ''}{l.ecritures} écritures par jour</>}.
      </span>
      <Link to={ROUTES.tarifs} className="btn btn-sm text-white" style={{ background: '#d97706', borderRadius: 8 }}>
        Passer à la version Pro
      </Link>
      <button className="btn btn-sm p-1" style={{ color: 'inherit' }} onClick={masquer} title="Masquer">
        <FontAwesomeIcon icon={faTimes} />
      </button>
    </div>
  );
};

// Bandeau « Limite du jour atteinte » : reste affiché (au-dessus de chaque page) tant que la
// limite du plan est atteinte, pour que le client comprenne que ce n'est pas une panne.
// Lien vers Paramètres › Abonnement (consommation du jour).
export const BandeauQuota = ({ visible }) => {
  if (!visible) return null;
  return (
    <div className="d-flex align-items-center gap-2 px-3 py-2 mb-3 flex-wrap"
      style={{ borderRadius: 12, background: '#fee2e2', color: '#991b1b', fontSize: 'var(--txt-base)' }}>
      <FontAwesomeIcon icon={faGaugeHigh} />
      <span className="flex-grow-1">
        <strong>Limite du jour de votre plan atteinte.</strong> Ce n'est pas une panne : l'application reprend normalement demain à 9h00.
      </span>
      <Link to={ROUTES.abonnement} className="btn btn-sm text-white" style={{ background: '#dc2626', borderRadius: 8 }}>
        Voir ma consommation
      </Link>
    </div>
  );
};
