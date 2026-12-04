// Admin › Utilisation : lectures et écritures de TOUS les comptes un jour donné, face aux
// limites du plan actuel de chacun, et les totaux. Le jour va de 9h00 à 9h00 (heure de Douala).
// Serveur : GET /api/admin/utilisation?jour=AAAA-MM-JJ (controllers/adminController.js).
import React, { useCallback, useEffect, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faGaugeHigh, faChevronLeft, faChevronRight, faRotate, faSearch, faTimes, faUsers, faBookOpen, faPen, faFire,
} from '@fortawesome/free-solid-svg-icons';
import { toast } from 'react-toastify';
import { adminAPI } from '@/services/adminAPI';
import useIsMobile from '@/hooks/useIsMobile';
import Stat from '@/pages/admin/tableau-de-bord/components/Stat';
import { STATUTS_ACCES } from '@/pages/admin/utilisateurs/constants';

const nombre = (n) => new Intl.NumberFormat('fr-FR').format(n || 0);
const decaler = (jour, n) => {
  const d = new Date(`${jour}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const dateLongue = (jour) => new Date(`${jour}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const couleur = (p) => (p >= 100 ? '#dc2626' : p >= 80 ? '#d97706' : '#16a34a');
const libellePlan = (c) => {
  if (c.statutAcces === 'admin') return 'Admin';
  if (c.mode === 'limite') return 'Gratuit';
  if (c.statutAcces === 'essai') return `Essai ${c.plan || ''}`.trim();
  if (c.plan === 'SM') return 'Sur devis';
  return c.plan || STATUTS_ACCES[c.statutAcces]?.label || '—';
};

// « 8 450 / 30 000 » + petite barre
const Mesure = ({ valeur, limite }) => {
  const p = limite ? Math.round((valeur / limite) * 100) : null;
  return (
    <div style={{ minWidth: 120 }}>
      <div className="small">
        <span className="fw-semibold" style={{ color: p !== null ? couleur(p) : 'var(--bs-body-color)' }}>{nombre(valeur)}</span>
        <span className="text-muted"> / {limite ? nombre(limite) : 'sans limite'}{p !== null && ` (${p} %)`}</span>
      </div>
      {p !== null && (
        <div className="progress mt-1" style={{ height: 5, borderRadius: 999 }}>
          <div className="progress-bar" style={{ width: `${Math.min(100, p)}%`, background: couleur(p) }} />
        </div>
      )}
    </div>
  );
};

const AdminUtilisation = () => {
  const isMobile = useIsMobile();
  const [jour, setJour] = useState(null); // null = aujourd'hui (jour du serveur)
  const [donnees, setDonnees] = useState(null);
  const [chargement, setChargement] = useState(true);
  const [recherche, setRecherche] = useState('');

  const charger = useCallback(async (j) => {
    setChargement(true);
    try {
      const { data } = await adminAPI.getUtilisationGlobale(j);
      setDonnees(data);
      setJour(data.jour);
    } catch { toast.error('Erreur de chargement de l\'utilisation'); }
    finally { setChargement(false); }
  }, []);
  useEffect(() => { charger(null); }, [charger]);

  const q = recherche.trim().toLowerCase();
  const comptes = (donnees?.comptes || []).filter(c => !q || c.email.toLowerCase().includes(q) || c.nom.toLowerCase().includes(q));
  const auLimite = (donnees?.comptes || []).filter(c => c.limites
    && (c.lectures >= c.limites.lectures || c.ecritures >= c.limites.ecritures)).length;
  const projet = donnees?.projet;

  return (
    <div className="admin-page">
      <div className="admin-entete">
        <div className="mb-3 d-flex align-items-start gap-2 flex-wrap">
          <div className="flex-grow-1">
            <h4 className="fw-bold mb-1 d-flex align-items-center gap-2" style={{ color: 'var(--bs-body-color)' }}>
              <FontAwesomeIcon icon={faGaugeHigh} style={{ color: '#00d4aa' }} /> Utilisation des comptes
            </h4>
            <p className="text-muted small mb-0">Lectures et écritures de chaque compte. Une journée va de 9h00 à 9h00 (heure de Douala).</p>
          </div>
          {/* Choix du jour */}
          <div className="d-flex align-items-center gap-1">
            <button className="btn btn-light btn-sm" disabled={chargement || !jour} onClick={() => charger(decaler(jour, -1))} title="Jour précédent">
              <FontAwesomeIcon icon={faChevronLeft} />
            </button>
            <input type="date" className="form-control form-control-sm" style={{ width: 150 }} value={jour || ''}
              onChange={e => e.target.value && charger(e.target.value)} />
            <button className="btn btn-light btn-sm" disabled={chargement || !jour || donnees?.aujourdhui} onClick={() => charger(decaler(jour, 1))} title="Jour suivant">
              <FontAwesomeIcon icon={faChevronRight} />
            </button>
            <button className="btn btn-light btn-sm" disabled={chargement} onClick={() => charger(jour)} title="Actualiser">
              <FontAwesomeIcon icon={faRotate} spin={chargement} />
            </button>
          </div>
        </div>

        {donnees && (
          <>
            <div className="small text-muted mb-2 text-capitalize">
              {dateLongue(donnees.jour)}{donnees.aujourdhui && ' — en cours'}
            </div>
            <div className="row g-3 mb-3">
              <div className="col-6 col-lg-3"><Stat icon={faUsers} color="#6366f1" label="Comptes actifs ce jour" value={nombre(donnees.nbComptes)}
                sub={auLimite ? `${auLimite} à la limite` : null} /></div>
              <div className="col-6 col-lg-3"><Stat icon={faBookOpen} color="#0ea5e9" label="Lectures (tous les comptes)" value={nombre(donnees.totaux.lectures)}
                sub={projet ? `Projet : ${nombre(projet.lectures)} / ${nombre(projet.quotas.lectures)}` : null} /></div>
              <div className="col-6 col-lg-3"><Stat icon={faPen} color="#16a34a" label="Écritures (tous les comptes)" value={nombre(donnees.totaux.ecritures)}
                sub={projet ? `Projet : ${nombre(projet.ecritures)} / ${nombre(projet.quotas.ecritures)}` : null} /></div>
              <div className="col-6 col-lg-3"><Stat icon={faFire} color="#dc2626" label="Compte le plus actif"
                value={donnees.comptes[0] ? nombre(donnees.comptes[0].lectures) : '—'}
                sub={donnees.comptes[0] ? (donnees.comptes[0].nom || donnees.comptes[0].email) : null} /></div>
            </div>
            <div className="input-group mb-3" style={{ maxWidth: 320 }}>
              <span className="input-group-text bg-body-secondary border-end-0">
                <FontAwesomeIcon icon={faSearch} className="text-muted" style={{ fontSize: 'var(--txt-sm)' }} />
              </span>
              <input type="text" className="form-control border-start-0" placeholder="Rechercher un compte…"
                value={recherche} onChange={e => setRecherche(e.target.value)} />
              {recherche && (
                <button type="button" className="btn btn-light border" onClick={() => setRecherche('')}>
                  <FontAwesomeIcon icon={faTimes} />
                </button>
              )}
            </div>
          </>
        )}
      </div>

      <div className="admin-contenu">
        {chargement && !donnees ? (
          <div className="text-center text-muted py-5"><div className="spinner-border spinner-border-sm me-2" />Chargement…</div>
        ) : comptes.length === 0 ? (
          <div className="text-center text-muted py-5">Aucune activité ce jour-là.</div>
        ) : isMobile ? (
          <div className="d-flex flex-column gap-2">
            {comptes.map(c => (
              <div key={c.uid} className="card border-0 shadow-sm" style={{ borderRadius: 12 }}>
                <div className="card-body p-3">
                  <div className="d-flex align-items-center gap-2 mb-2">
                    <div className="flex-grow-1" style={{ minWidth: 0 }}>
                      <div className="fw-semibold text-truncate" style={{ color: 'var(--bs-body-color)' }}>{c.nom || c.email}</div>
                      {c.nom && <div className="small text-muted text-truncate">{c.email}</div>}
                    </div>
                    <span className="badge bg-body-secondary text-body">{libellePlan(c)}</span>
                  </div>
                  <div className="d-flex gap-3">
                    <div className="flex-fill"><div className="small text-muted">Lectures</div><Mesure valeur={c.lectures} limite={c.limites?.lectures} /></div>
                    <div className="flex-fill"><div className="small text-muted">Écritures</div><Mesure valeur={c.ecritures} limite={c.limites?.ecritures} /></div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="card border-0 shadow-sm" style={{ borderRadius: 14 }}>
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead>
                  <tr className="small text-muted">
                    <th className="ps-4">Compte</th><th>Plan</th><th>Lectures</th><th>Écritures</th>
                  </tr>
                </thead>
                <tbody>
                  {comptes.map(c => (
                    <tr key={c.uid}>
                      <td className="ps-4">
                        <div className="fw-semibold" style={{ color: 'var(--bs-body-color)' }}>{c.nom || c.email}</div>
                        {c.nom && <div className="small text-muted">{c.email}</div>}
                      </td>
                      <td><span className="badge bg-body-secondary text-body">{libellePlan(c)}</span></td>
                      <td><Mesure valeur={c.lectures} limite={c.limites?.lectures} /></td>
                      <td><Mesure valeur={c.ecritures} limite={c.limites?.ecritures} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        <p className="small text-muted mt-3 mb-0">
          Limites : celles du plan actuel de chaque compte. Le total « Projet » compte aussi les pages publiques
          (catalogues) et les tâches du serveur : c'est lui qui est comparé au quota Firebase.
        </p>
      </div>
    </div>
  );
};

export default AdminUtilisation;
