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

// Titres de l'écran de fin d'accès selon la raison donnée par le serveur (services/accesService.js)
const TITRES_EXPIRE = {
  essai: 'Votre essai gratuit est terminé',
  abonnement: 'Votre abonnement est terminé',
  gratuit: 'La version gratuite n\'existe plus',
};

const CONTENUS = {
  ACCES_EN_ATTENTE: {
    icon: faHourglassHalf, couleur: '#d97706', fond: '#fef3c7',
    // Rare : compte créé sans passer par l'inscription (code e-mail ou Google) — les inscriptions
    // normales démarrent directement leur essai gratuit
    titre: 'Compte à activer',
    texte: 'Ce compte n\'a pas été créé par l\'inscription habituelle de GesTrack. Écrivez à l\'équipe GesTrack pour qu\'elle l\'active.',
  },
  // Fin de l'essai ou de l'abonnement (il n'y a plus de version gratuite) : choisir un plan
  ACCES_EXPIRE: {
    icon: faLock, couleur: '#dc2626', fond: '#fee2e2', choisirPlan: true,
    titre: 'Votre essai gratuit est terminé',
    texte: 'Pour continuer à utiliser GesTrack, choisissez un plan (A.1 Basic, A.2 Pro ou A.3 Business) sur la page Tarifs, puis envoyez la demande à l\'équipe GesTrack. Toutes vos données sont conservées et réapparaissent dès l\'activation.',
  },
  ACCES_BLOQUE: {
    icon: faBan, couleur: '#dc2626', fond: '#fee2e2',
    titre: 'Accès bloqué',
    texte: 'L\'accès de votre compte a été suspendu par l\'équipe GesTrack.',
  },
};

// Écran plein contenu affiché à la place de l'application
export const EcranAccesBloque = ({ acces }) => {
  const { utilisateur, deconnexion } = useAuth();
  const base = CONTENUS[acces?.code] || CONTENUS.ACCES_EN_ATTENTE;
  const c = base.choisirPlan ? { ...base, titre: TITRES_EXPIRE[acces?.raison] || base.titre } : base;
  const sujet = c.choisirPlan ? 'Choix de mon plan GesTrack' : 'Activation de mon compte GesTrack Pro';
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
            <div className="small text-muted mb-1">Contactez l'équipe GesTrack :</div>
            <div className="fw-semibold d-flex align-items-center gap-2" style={{ color: 'var(--bs-body-color)' }}>
              <FontAwesomeIcon icon={faEnvelope} style={{ color: '#00d4aa' }} /> {EMAIL_CONTACT}
            </div>
            {utilisateur?.email && (
              <div className="small text-muted mt-2">Votre compte : <strong>{utilisateur.email}</strong></div>
            )}
          </div>

          {c.choisirPlan && (
            <Link to={ROUTES.tarifs} className="btn text-white w-100 d-flex align-items-center justify-content-center gap-2 mb-3 py-2 fw-semibold"
              style={{ background: '#00d4aa', borderRadius: 10 }}>
              <FontAwesomeIcon icon={faCrown} /> Choisir mon plan
            </Link>
          )}

          <div className="d-flex gap-2 justify-content-center flex-wrap">
            <a className={`btn ${c.choisirPlan ? 'btn-light' : 'text-white'} d-flex align-items-center gap-2`} style={c.choisirPlan ? { borderRadius: 10 } : { background: '#00d4aa', borderRadius: 10 }}
              href={mailto(EMAIL_CONTACT, { sujet, corps })}>
              <FontAwesomeIcon icon={faEnvelope} /> Écrire à l'équipe GesTrack
            </a>
            {!c.choisirPlan && (
              <Link to={ROUTES.tarifs} className="btn btn-light d-flex align-items-center gap-2" style={{ borderRadius: 10 }}>
                <FontAwesomeIcon icon={faTags} /> Voir les tarifs
              </Link>
            )}
            <button className="btn btn-light d-flex align-items-center gap-2" style={{ borderRadius: 10 }}
              onClick={() => window.location.reload()} title="Vérifier si mon compte a été activé">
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

// Bandeau du mode lecture seule (essai ou abonnement terminé) : l'appli montre les dernières
// données enregistrées sur l'appareil, sans appeler le serveur. Toujours visible (pas de
// bouton pour le masquer) : le client doit savoir que ces données ne sont plus actualisées.
export const BandeauLectureSeule = ({ acces }) => {
  const titre = TITRES_EXPIRE[acces?.raison] || TITRES_EXPIRE.essai;
  return (
    <div className="d-flex align-items-center gap-2 px-3 py-2 mb-3 flex-wrap"
      style={{ borderRadius: 12, background: '#fee2e2', color: '#991b1b', fontSize: 'var(--txt-base)' }}>
      <FontAwesomeIcon icon={faLock} />
      <span className="flex-grow-1" style={{ minWidth: 200 }}>
        <strong>{titre} — lecture seule.</strong> Vous voyez les dernières données enregistrées sur cet appareil,
        elles ne sont plus actualisées. Pour ajouter, modifier ou recharger vos données, choisissez un plan.
      </span>
      <Link to={ROUTES.tarifs} className="btn btn-sm text-white d-flex align-items-center gap-1" style={{ background: '#dc2626', borderRadius: 8 }}>
        <FontAwesomeIcon icon={faCrown} /> Choisir mon plan
      </Link>
      <button className="btn btn-sm btn-light d-flex align-items-center gap-1" style={{ borderRadius: 8 }}
        onClick={() => window.location.reload()} title="Vérifier si mon plan a été activé">
        <FontAwesomeIcon icon={faRedo} /> Vérifier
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
