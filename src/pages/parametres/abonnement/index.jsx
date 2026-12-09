// Paramètres › Abonnement : plan en cours, utilisation du jour face aux limites du plan, et
// les 5 derniers plans activés. Quand la limite du jour est atteinte, la fenêtre « Limite du
// jour atteinte » renvoie ici : le client voit que c'est sa limite, pas une panne.
// Données : profil (/auth/me) — accès, consommation du jour et historique (users/{uid}.historiquePlans).
import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faCrown, faGaugeHigh, faClockRotateLeft, faRotate, faTriangleExclamation, faTags,
} from '@fortawesome/free-solid-svg-icons';
import { profilAPI } from '@/services/api';
import { ROUTES } from '@/utils/url/frontend';
import { titreEntree, dateFr, nombre, couleurNiveau, DUREES_PLANS } from '@/pages/parametres/abonnement/constants';

const STYLE_CARTE = { borderRadius: 16 };

// Une barre de progression : « 8 450 / 30 000 lectures »
const Jauge = ({ libelle, explication, valeur, limite }) => {
  const pourcent = limite ? Math.min(100, Math.round((valeur / limite) * 100)) : 0;
  const couleur = couleurNiveau(limite ? (valeur / limite) * 100 : 0);
  return (
    <div className="mb-3">
      <div className="d-flex justify-content-between align-items-baseline flex-wrap gap-1">
        <span className="fw-semibold" style={{ color: 'var(--bs-body-color)' }}>{libelle}</span>
        <span className="small fw-semibold" style={{ color: couleur }}>
          {nombre(valeur)} / {nombre(limite)} ({pourcent} %)
        </span>
      </div>
      <div className="progress mt-1" style={{ height: 10, borderRadius: 999 }}>
        <div className="progress-bar" style={{ width: `${pourcent}%`, background: couleur, borderRadius: 999 }} />
      </div>
      <div className="small text-muted mt-1">{explication}</div>
    </div>
  );
};

const Abonnement = () => {
  const [profil, setProfil] = useState(null);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState(false);

  const charger = useCallback(async () => {
    setChargement(true);
    setErreur(false);
    try {
      const { data } = await profilAPI.get();
      setProfil(data);
    } catch { setErreur(true); }
    finally { setChargement(false); }
  }, []);
  useEffect(() => { charger(); }, [charger]);

  if (chargement && !profil) {
    return <div className="text-center text-muted py-5"><div className="spinner-border spinner-border-sm me-2" />Chargement…</div>;
  }
  if (erreur && !profil) {
    return (
      <div className="text-center text-muted py-5">
        Impossible de charger vos informations.{' '}
        <button className="btn btn-link p-0 align-baseline" onClick={charger}>Réessayer</button>
      </div>
    );
  }

  const acces = profil?.acces || {};
  const historique = Array.isArray(profil?.historiquePlans) ? profil.historiquePlans : [];
  const estAdmin = !!acces.estAdmin;
  const statut = acces.mode === 'limite' ? 'limite' : acces.statutAcces;
  const plan = acces.planEffectif || acces.plan;
  const limites = acces.limites;
  const usage = acces.usage || { lectures: 0, ecritures: 0 };
  const limiteAtteinte = !!limites && (usage.lectures >= limites.lectures || usage.ecritures >= limites.ecritures);
  const joursRestants = acces.dateLimiteAcces
    ? Math.max(0, Math.ceil((new Date(acces.dateLimiteAcces).getTime() - Date.now()) / 86400000)) : null;

  return (
    <div className="d-flex flex-column gap-3">
      {/* ── Limite du jour atteinte : ce n'est pas une panne ── */}
      {limiteAtteinte && (
        <div className="p-3 d-flex gap-3 align-items-start" style={{ borderRadius: 14, background: '#fee2e2', color: '#991b1b' }}>
          <FontAwesomeIcon icon={faTriangleExclamation} className="mt-1" style={{ fontSize: 20 }} />
          <div>
            <div className="fw-bold mb-1">Vous avez atteint la limite du jour de votre plan</div>
            <div className="small">
              Ce n'est pas une panne de l'application. Votre plan permet un certain travail par jour, et vous l'avez
              utilisé en entier aujourd'hui. L'application reprend normalement demain à <strong>9h00</strong> (heure de Douala).
              Si cela arrive souvent, un plan supérieur vous donne une limite plus élevée.
            </div>
            <Link to={ROUTES.tarifs} className="btn btn-sm text-white mt-2" style={{ background: '#dc2626', borderRadius: 8 }}>
              <FontAwesomeIcon icon={faTags} className="me-1" /> Voir les plans
            </Link>
          </div>
        </div>
      )}

      {/* ── Plan en cours ── */}
      <div className="card border-0 shadow-sm" style={STYLE_CARTE}>
        <div className="card-body p-4">
          <h6 className="fw-bold d-flex align-items-center gap-2 mb-3" style={{ color: 'var(--bs-body-color)' }}>
            <FontAwesomeIcon icon={faCrown} style={{ color: '#00d4aa' }} /> Plan en cours
          </h6>
          {estAdmin ? (
            <div className="text-muted">Compte administrateur : accès complet, sans limite.</div>
          ) : (
            <>
              <div className="fs-5 fw-bold" style={{ color: 'var(--bs-body-color)' }}>
                {acces.aboExpire ? 'Version gratuite (abonnement terminé)' : titreEntree({ statut, plan })}
              </div>
              <div className="small text-muted mt-1">
                {acces.dureePlan && statut === 'actif' && <>Durée : {DUREES_PLANS[acces.dureePlan] || acces.dureePlan} · </>}
                {acces.dateLimiteAcces && statut !== 'limite'
                  ? <>Jusqu'au {dateFr(acces.dateLimiteAcces)} ({joursRestants} jour{joursRestants > 1 ? 's' : ''} restant{joursRestants > 1 ? 's' : ''})</>
                  : statut === 'limite' ? 'Sans date de fin' : null}
              </div>
              {/* Bouton principal de la page : bien visible (couleur de l'application) */}
              <Link to={ROUTES.tarifs} className="btn text-white fw-semibold mt-3 px-4 py-2 d-inline-flex align-items-center gap-2"
                style={{ background: '#00d4aa', borderRadius: 10, boxShadow: '0 4px 12px rgba(0,212,170,0.3)' }}>
                <FontAwesomeIcon icon={faTags} /> {statut === 'actif' ? 'Renouveler ou changer de plan' : 'Choisir un plan'}
              </Link>
            </>
          )}
        </div>
      </div>

      {/* ── Utilisation du jour ── */}
      {!estAdmin && (
        <div className="card border-0 shadow-sm" style={STYLE_CARTE}>
          <div className="card-body p-4">
            <div className="d-flex align-items-center gap-2 mb-1">
              <h6 className="fw-bold d-flex align-items-center gap-2 mb-0 flex-grow-1" style={{ color: 'var(--bs-body-color)' }}>
                <FontAwesomeIcon icon={faGaugeHigh} style={{ color: '#00d4aa' }} /> Utilisation aujourd'hui
              </h6>
              <button className="btn btn-sm btn-light" style={{ borderRadius: 8 }} onClick={charger} disabled={chargement} title="Actualiser">
                <FontAwesomeIcon icon={faRotate} spin={chargement} />
              </button>
            </div>
            <p className="small text-muted mb-3">
              Chaque jour, votre plan permet un certain nombre d'opérations. Le compteur repart de zéro chaque matin à 9h00 (heure de Douala).
            </p>
            {limites ? (
              <>
                <Jauge libelle="Lectures" valeur={usage.lectures} limite={limites.lectures}
                  explication="Chaque fois que l'application affiche vos informations (une liste, une fiche, un tableau)." />
                <Jauge libelle="Écritures" valeur={usage.ecritures} limite={limites.ecritures}
                  explication="Chaque fois que vous enregistrez, modifiez ou supprimez quelque chose (une vente, un produit, une dette)." />
              </>
            ) : (
              <div className="small text-muted">Votre offre n'a pas de limite par jour.</div>
            )}
          </div>
        </div>
      )}

      {/* ── Derniers plans activés ── */}
      {!estAdmin && (
        <div className="card border-0 shadow-sm" style={STYLE_CARTE}>
          <div className="card-body p-4">
            <h6 className="fw-bold d-flex align-items-center gap-2 mb-3" style={{ color: 'var(--bs-body-color)' }}>
              <FontAwesomeIcon icon={faClockRotateLeft} style={{ color: '#00d4aa' }} /> Derniers plans activés
            </h6>
            {historique.length === 0 ? (
              <div className="small text-muted">Aucun plan enregistré pour le moment. Les prochains plans activés apparaîtront ici.</div>
            ) : (
              <div className="d-flex flex-column gap-2">
                {historique.map((h, i) => (
                  <div key={`${h.du}-${i}`} className="d-flex align-items-center gap-2 flex-wrap p-2 px-3"
                    style={{ borderRadius: 10, background: 'var(--bs-secondary-bg)' }}>
                    <span className="fw-semibold flex-grow-1" style={{ color: 'var(--bs-body-color)' }}>
                      {titreEntree(h)}{h.dureePlan ? ` · ${DUREES_PLANS[h.dureePlan] || h.dureePlan}` : ''}
                    </span>
                    <span className="small text-muted">
                      {h.au ? `Du ${dateFr(h.du)} au ${dateFr(h.au)}` : `Depuis le ${dateFr(h.du)}`}
                    </span>
                    {i === 0 && <span className="badge" style={{ background: '#dcfce7', color: '#166534' }}>Dernier</span>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default Abonnement;
