// Bouton officiel « Continuer avec Google » (Google Identity Services), suivi d'un séparateur
// « ou » au-dessus du formulaire email / mot de passe. Placé en premier sur les pages Connexion
// et Inscription. Sans REACT_APP_GOOGLE_CLIENT_ID, rien n'est affiché.
//
// Parcours : Google renvoie un jeton d'identité → le serveur le vérifie et renvoie un jeton de
// session Firebase (compte existant, relié par email, ou créé) → même ouverture de session que
// l'inscription (connexionAvecToken) → page demandée (?retour=) ou tableau de bord.
import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faSpinner, faShieldAlt, faCircleInfo } from '@fortawesome/free-solid-svg-icons';
import { useAuth } from '@/context/AuthContext';
import { authAPI } from '@/services/api';
import {
  GOOGLE_CLIENT_ID, preparerGoogle, definirReceveur, estNavigateurIntegre, cheminRetour,
} from '@/services/googleIdentite';
import { ROUTES } from '@/utils/url/frontend';

// Langue de l'interface (l'application est en français) : le bouton est re-rendu si elle change
const LANGUE = (typeof document !== 'undefined' && document.documentElement.lang) || 'fr';

const messageErreur = (err) => {
  if (err?.code === 'ECONNABORTED' || !err?.response && err?.isAxiosError) {
    return 'Le serveur ne répond pas. Vérifiez votre connexion et réessayez.';
  }
  if (err?.code === 'auth/user-disabled') return "Ce compte a été suspendu. Contactez l'équipe GesTrack.";
  return err?.response?.data?.message || 'La connexion avec Google a échoué. Réessayez.';
};

const Separateur = () => (
  <div className="d-flex align-items-center gap-2 my-3" aria-hidden="true">
    <hr className="flex-grow-1 m-0" />
    <span className="text-muted small">ou</span>
    <hr className="flex-grow-1 m-0" />
  </div>
);

const BoutonGoogle = ({ langue = LANGUE }) => {
  const { connexionAvecToken } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const conteneur = useRef(null);
  const [pret, setPret] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState('');
  const integre = estNavigateurIntegre();

  // Réponse de Google → serveur → session
  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return undefined;
    definirReceveur(async ({ credential } = {}) => {
      if (!credential) return;
      setErreur('');
      setEnvoi(true);
      try {
        const { data } = await authAPI.connexionGoogle(credential);
        await connexionAvecToken(data.customToken);
        navigate(cheminRetour(location.search, ROUTES.dashboard), { replace: true });
      } catch (err) {
        setErreur(messageErreur(err));
        setEnvoi(false);
      }
    });
    return () => definirReceveur(null);
  }, [connexionAvecToken, navigate, location.search]);

  // Chargement du script et rendu du bouton officiel (largeur du conteneur, langue)
  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || integre) return undefined;
    let actif = true;
    preparerGoogle()
      .then((google) => {
        if (!actif || !conteneur.current) return;
        const largeur = Math.max(200, Math.min(400, Math.floor(conteneur.current.clientWidth || 300)));
        conteneur.current.innerHTML = '';
        google.accounts.id.renderButton(conteneur.current, {
          type: 'standard', theme: 'outline', size: 'large', shape: 'pill',
          text: 'continue_with', logo_alignment: 'center', width: largeur, locale: langue,
        });
        setPret(true);
      })
      .catch(() => { if (actif) setErreur('Connexion avec Google indisponible pour le moment. Utilisez votre email.'); });
    return () => { actif = false; };
  }, [integre, langue]);

  if (!GOOGLE_CLIENT_ID) return null;

  if (integre) {
    return (
      <>
        <div className="alert alert-info py-2 small d-flex align-items-start gap-2 mb-0" role="note" data-testid="google-navigateur-integre">
          <FontAwesomeIcon icon={faCircleInfo} className="mt-1 flex-shrink-0" />
          <span>Pour continuer avec Google, ouvrez la page dans Chrome ou Safari, ou utilisez votre email.</span>
        </div>
        <Separateur />
      </>
    );
  }

  return (
    <>
      {erreur && (
        <div className="alert alert-danger py-2 small d-flex align-items-center gap-2" role="alert">
          <FontAwesomeIcon icon={faShieldAlt} className="text-danger flex-shrink-0" />
          {erreur}
        </div>
      )}
      <div className="position-relative" style={{ minHeight: 44 }}>
        <div
          ref={conteneur}
          className="d-flex justify-content-center"
          style={{ opacity: envoi ? 0.4 : 1, pointerEvents: envoi ? 'none' : 'auto' }}
          data-testid="bouton-google"
        />
        {!pret && !erreur && (
          <div className="position-absolute top-50 start-50 translate-middle text-muted small">
            <FontAwesomeIcon icon={faSpinner} spin />
          </div>
        )}
        {envoi && (
          <div className="position-absolute top-50 start-50 translate-middle small fw-semibold" role="status" style={{ color: '#00a886' }}>
            <FontAwesomeIcon icon={faSpinner} spin className="me-2" />Connexion…
          </div>
        )}
      </div>
      <Separateur />
    </>
  );
};

export default BoutonGoogle;
