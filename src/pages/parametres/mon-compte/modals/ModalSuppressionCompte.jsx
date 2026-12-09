// Modal : demande de suppression du compte, en 4 étapes avec un avertissement différent à
// chacune, avant la validation réelle :
//   1. ce qui sera supprimé ;
//   2. ce que l'utilisateur perd (clients, dettes à recouvrer…) et les alternatives ;
//   3. le délai de 30 jours et l'annulation par simple reconnexion ;
//   4. confirmation finale : code reçu par email + mot SUPPRIMER.
// Après validation : déconnexion de tous les appareils, retour à la page de connexion.
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faTimes, faSpinner, faTrashAlt, faExclamationTriangle, faEnvelope, faArrowLeft,
  faUsers, faHandHoldingUsd, faBoxes, faFileInvoice, faTruck, faWallet, faStore, faClock,
  faSignOutAlt, faUndo,
} from '@fortawesome/free-solid-svg-icons';
import { profilAPI } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { ROUTES } from '@/utils/url/frontend';

const ROUGE = '#ef4444';
const MOT = 'SUPPRIMER';
const DELAI_JOURS = 30;
const NB_ETAPES = 4;

const dateFr = (d) => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

const Ligne = ({ icone, children }) => (
  <li className="d-flex gap-2 mb-2">
    <FontAwesomeIcon icon={icone} className="mt-1 flex-shrink-0" style={{ color: ROUGE, width: 16 }} />
    <span>{children}</span>
  </li>
);

const CaseACocher = ({ id, coche, onChange, children }) => (
  <div className="d-flex align-items-start gap-2 p-3 rounded-3 mb-3" style={{ background: 'rgba(239,68,68,0.06)' }}>
    <input className="form-check-input m-0 mt-1 flex-shrink-0" type="checkbox" id={id} checked={coche} onChange={(e) => onChange(e.target.checked)} />
    <label className="small" htmlFor={id} style={{ color: 'var(--bs-body-color)', cursor: 'pointer' }}>{children}</label>
  </div>
);

const ModalSuppressionCompte = ({ email, onFermer }) => {
  const { deconnexion } = useAuth();
  const navigate = useNavigate();
  const [etape, setEtape] = useState(1);
  const [comprisPertes, setComprisPertes] = useState(false);
  const [comprisDelai, setComprisDelai] = useState(false);
  const [codeEnvoye, setCodeEnvoye] = useState(false);
  const [code, setCode] = useState('');
  const [mot, setMot] = useState('');
  const [chargement, setChargement] = useState(false);
  const [erreur, setErreur] = useState('');
  const dateSuppression = dateFr(new Date(Date.now() + DELAI_JOURS * 24 * 3600 * 1000));

  const envoyerCode = async () => {
    setChargement(true); setErreur('');
    try {
      await profilAPI.envoyerCodeSuppression();
      setCodeEnvoye(true);
    } catch (e) {
      setErreur(e.response?.data?.message || "Impossible d'envoyer le code");
    } finally { setChargement(false); }
  };

  const valider = async (e) => {
    e.preventDefault();
    setErreur('');
    setChargement(true);
    try {
      const { data } = await profilAPI.demanderSuppression({ code: code.trim(), confirmation: mot.trim() });
      await deconnexion();
      navigate(ROUTES.connexion, { replace: true, state: { info: data.message } });
    } catch (e2) {
      setErreur(e2.response?.data?.message || 'Erreur lors de la demande de suppression');
      setChargement(false);
    }
  };

  const allerA = (n) => { setErreur(''); setEtape(n); };
  const motValide = mot.trim().toUpperCase() === MOT;
  const codeValide = /^\d{6}$/.test(code.trim());

  const boutonsNavigation = (suivantActif, libelle = 'Continuer') => (
    <div className="d-flex flex-column-reverse flex-sm-row gap-2 mt-2">
      <button type="button" className="btn btn-light flex-grow-1" style={{ borderRadius: 10 }}
        onClick={etape === 1 ? onFermer : () => allerA(etape - 1)}>
        {etape === 1 ? 'Garder mon compte' : <><FontAwesomeIcon icon={faArrowLeft} className="me-2" />Retour</>}
      </button>
      <button type="button" className="btn flex-grow-1" disabled={!suivantActif}
        style={{ borderRadius: 10, border: `1px solid ${ROUGE}`, color: ROUGE }}
        onClick={() => allerA(etape + 1)}>
        {libelle}
      </button>
    </div>
  );

  const titres = {
    1: 'Supprimer votre compte ?',
    2: 'Ce que vous allez perdre',
    3: `Délai de ${DELAI_JOURS} jours`,
    4: 'Confirmation finale',
  };

  return (
    <div className="modal d-block" style={{ background: 'rgba(0,0,0,0.55)', zIndex: 1050 }}
      onClick={(e) => e.target === e.currentTarget && !chargement && onFermer()}>
      <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable" style={{ maxWidth: 480 }}>
        <div className="modal-content border-0" style={{ borderRadius: 16, background: 'var(--bs-body-bg)' }}>
          <div className="modal-header border-0 px-4 pt-4 pb-2">
            <div>
              <div className="small text-muted mb-1">Étape {etape} sur {NB_ETAPES}</div>
              <h5 className="fw-semibold mb-0 d-flex align-items-center gap-2" style={{ color: 'var(--bs-body-color)' }}>
                <FontAwesomeIcon icon={etape === 4 ? faTrashAlt : faExclamationTriangle} style={{ color: ROUGE }} /> {titres[etape]}
              </h5>
            </div>
            <button className="btn btn-light btn-sm rounded-circle ms-auto align-self-start" onClick={onFermer} disabled={chargement} aria-label="Fermer">
              <FontAwesomeIcon icon={faTimes} />
            </button>
          </div>
          <div className="px-4">
            <div className="progress" style={{ height: 4 }}>
              <div className="progress-bar" style={{ width: `${(etape / NB_ETAPES) * 100}%`, background: ROUGE }} />
            </div>
          </div>

          <div className="modal-body px-4 pb-4 small" style={{ color: 'var(--bs-body-color)' }}>
            {etape === 1 && (
              <>
                <p className="mb-3">
                  Vous êtes sur le point de demander la <strong>suppression de votre compte GesTrack</strong> ({email}).
                  Toutes les informations enregistrées dans votre compte seront effacées :
                </p>
                <ul className="list-unstyled mb-3">
                  <Ligne icone={faUsers}>vos clients et leur historique ;</Ligne>
                  <Ligne icone={faHandHoldingUsd}>toutes les dettes et les paiements enregistrés ;</Ligne>
                  <Ligne icone={faBoxes}>vos produits, le stock de la boutique, du magasin et des dépôts, les inventaires ;</Ligne>
                  <Ligne icone={faFileInvoice}>vos factures ;</Ligne>
                  <Ligne icone={faTruck}>vos fournisseurs et leurs commandes ;</Ligne>
                  <Ligne icone={faWallet}>vos finances et vos paramètres ;</Ligne>
                  <Ligne icone={faStore}>votre catalogue en ligne, ses photos et les messages reçus.</Ligne>
                </ul>
                {boutonsNavigation(true)}
              </>
            )}

            {etape === 2 && (
              <>
                <div className="alert alert-warning py-2 d-flex gap-2">
                  <FontAwesomeIcon icon={faExclamationTriangle} className="mt-1 flex-shrink-0" />
                  <span>
                    Une fois supprimées, ces données <strong>ne pourront plus être récupérées</strong>, ni par vous,
                    ni par l'administrateur de GesTrack.
                  </span>
                </div>
                <ul className="mb-3 ps-3">
                  <li className="mb-1">Vous ne pourrez plus savoir <strong>qui vous doit de l'argent</strong> ni combien.</li>
                  <li className="mb-1">Votre catalogue en ligne ne sera plus accessible à vos clients.</li>
                  <li className="mb-1">Votre abonnement en cours prendra fin.</li>
                </ul>
                <p className="mb-2 fw-semibold">Vous voulez seulement faire une pause ?</p>
                <p className="text-muted mb-3">
                  Utilisez plutôt <FontAwesomeIcon icon={faSignOutAlt} /> « Se déconnecter » : vos données restent
                  enregistrées. Pensez aussi à télécharger les factures dont vous avez besoin avant de continuer.
                </p>
                <CaseACocher id="compris-pertes" coche={comprisPertes} onChange={setComprisPertes}>
                  J'ai compris que mes clients, mes dettes, mon stock et mes factures seront perdus définitivement.
                </CaseACocher>
                {boutonsNavigation(comprisPertes)}
              </>
            )}

            {etape === 3 && (
              <>
                <div className="d-flex gap-3 p-3 rounded-3 mb-3" style={{ background: 'rgba(14,165,233,0.08)' }}>
                  <FontAwesomeIcon icon={faClock} className="mt-1 flex-shrink-0" style={{ color: '#0ea5e9', fontSize: 20 }} />
                  <div>
                    Vos données ne sont pas effacées tout de suite : elles seront supprimées
                    <strong> le {dateSuppression}</strong>, soit {DELAI_JOURS} jours après votre demande.
                  </div>
                </div>
                <ul className="mb-3 ps-3">
                  <li className="mb-1">Dès la validation, vous serez <strong>déconnecté de tous vos appareils</strong>.</li>
                  <li className="mb-1">
                    <FontAwesomeIcon icon={faUndo} className="me-1" style={{ color: '#00a886' }} />
                    Vous changez d'avis ? <strong>Reconnectez-vous simplement</strong> avant le {dateSuppression} :
                    la demande sera annulée et vous retrouverez tout.
                  </li>
                  <li className="mb-1">Passé cette date, la suppression est <strong>définitive et irréversible</strong>.</li>
                </ul>
                <CaseACocher id="compris-delai" coche={comprisDelai} onChange={setComprisDelai}>
                  Je comprends que toute reconnexion annule la demande, et que sans reconnexion mon compte sera
                  supprimé définitivement le {dateSuppression}.
                </CaseACocher>
                {boutonsNavigation(comprisDelai)}
              </>
            )}

            {etape === 4 && (
              <form onSubmit={valider}>
                <p className="mb-3">
                  Dernière vérification : pour être sûr qu'il s'agit bien de vous, un code à 6 chiffres va être
                  envoyé à votre adresse email.
                </p>
                <div className="d-flex align-items-center gap-2 p-2 rounded-3 mb-3" style={{ background: 'var(--bs-secondary-bg)' }}>
                  <FontAwesomeIcon icon={faEnvelope} style={{ color: ROUGE }} />
                  <span className="fw-semibold text-break">{email}</span>
                </div>

                {!codeEnvoye ? (
                  <button type="button" className="btn btn-outline-secondary w-100 mb-3 d-flex align-items-center justify-content-center gap-2"
                    style={{ borderRadius: 10 }} onClick={envoyerCode} disabled={chargement}>
                    {chargement && <FontAwesomeIcon icon={faSpinner} spin />} Recevoir le code par email
                  </button>
                ) : (
                  <>
                    <label className="form-label fw-semibold" htmlFor="code-suppression">Code reçu par email</label>
                    <input id="code-suppression" className="form-control text-center fw-bold mb-1" inputMode="numeric" maxLength={6}
                      style={{ fontSize: 22, letterSpacing: 8, borderRadius: 10 }} placeholder="------"
                      value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} autoFocus />
                    <button type="button" className="btn btn-link btn-sm p-0 mb-3 text-decoration-none" onClick={envoyerCode} disabled={chargement}>
                      Renvoyer le code
                    </button>

                    <label className="form-label fw-semibold d-block" htmlFor="mot-suppression">
                      Tapez <span style={{ color: ROUGE, letterSpacing: 1 }}>{MOT}</span> pour confirmer
                    </label>
                    <input id="mot-suppression" className="form-control mb-3" autoComplete="off" autoCapitalize="characters"
                      style={{ borderRadius: 10 }} value={mot} onChange={(e) => setMot(e.target.value)} placeholder={MOT} />
                  </>
                )}

                {erreur && <div className="alert alert-danger py-2">{erreur}</div>}

                <div className="d-flex flex-column-reverse flex-sm-row gap-2">
                  <button type="button" className="btn btn-light flex-grow-1" style={{ borderRadius: 10 }} onClick={() => allerA(3)} disabled={chargement}>
                    <FontAwesomeIcon icon={faArrowLeft} className="me-2" />Retour
                  </button>
                  <button type="submit" className="btn text-white flex-grow-1 d-flex align-items-center justify-content-center gap-2"
                    style={{ background: ROUGE, borderRadius: 10 }} disabled={chargement || !codeEnvoye || !codeValide || !motValide}>
                    {chargement && codeEnvoye ? <FontAwesomeIcon icon={faSpinner} spin /> : <FontAwesomeIcon icon={faTrashAlt} />}
                    Supprimer mon compte
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ModalSuppressionCompte;
