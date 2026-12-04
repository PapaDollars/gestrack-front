// Admin › Utilisateurs › détail : utilisation d'un compte sur une période (lectures et écritures
// par jour, dépôts) et prix d'un mois de offre sur devis, calculé par le serveur par PALIERS
// d'après le jour le plus chargé (services/plans.js → tarifSurMesure). Chargé à la demande.
import React, { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChartColumn, faSpinner, faCopy } from '@fortawesome/free-solid-svg-icons';
import { toast } from 'react-toastify';
import { adminAPI } from '@/services/adminAPI';

const nombre = (n) => new Intl.NumberFormat('fr-FR').format(n || 0);
const fcfa = (n) => `${nombre(n)} FCFA`;
const jourIso = (d) => d.toISOString().slice(0, 10);
const dateFr = (j) => new Date(`${j}T12:00:00`).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });

// Périodes proposées : { du, au } en AAAA-MM-JJ
const PERIODES = {
  '30j': { libelle: '30 derniers jours', calcul: () => ({ du: jourIso(new Date(Date.now() - 29 * 86400000)), au: jourIso(new Date()) }) },
  mois: { libelle: 'Ce mois', calcul: () => { const d = new Date(); return { du: jourIso(new Date(d.getFullYear(), d.getMonth(), 1, 12)), au: jourIso(d) }; } },
  moisPrec: { libelle: 'Mois dernier', calcul: () => {
    const d = new Date();
    return { du: jourIso(new Date(d.getFullYear(), d.getMonth() - 1, 1, 12)), au: jourIso(new Date(d.getFullYear(), d.getMonth(), 0, 12)) };
  } },
};

const UtilisationCompte = ({ uid, email }) => {
  const [periode, setPeriode] = useState('30j');
  const [donnees, setDonnees] = useState(null);
  const [charge, setCharge] = useState(false);

  const charger = async (cle = periode) => {
    setPeriode(cle);
    setCharge(true);
    try {
      const { du, au } = PERIODES[cle].calcul();
      const { data } = await adminAPI.getUtilisation(uid, du, au);
      setDonnees(data);
    } catch { toast.error('Impossible de charger l\'utilisation'); }
    finally { setCharge(false); }
  };

  const t = donnees?.tarif;
  const copier = async () => {
    const texte = [
      `Utilisation GesTrack — ${email}`,
      `Période : du ${donnees.du} au ${donnees.au} (${donnees.joursActifs} jour(s) d'activité sur ${donnees.nbJours})`,
      `Lectures : ${nombre(donnees.totaux.lectures)} au total · ${nombre(donnees.moyennes.lectures)} par jour en moyenne · ${nombre(donnees.max.lectures)} au plus`,
      `Écritures : ${nombre(donnees.totaux.ecritures)} au total · ${nombre(donnees.moyennes.ecritures)} par jour en moyenne · ${nombre(donnees.max.ecritures)} au plus`,
      `Dépôts actifs : ${donnees.depots.actifs} (dépôt principal compris) · dépôts déjà payés : ${Math.max(donnees.depots.inclusA3, donnees.depots.payes)}`,
      '',
      `Jour le plus chargé : ${donnees.jourMax || '—'} (${nombre(donnees.max.lectures)} lectures, ${nombre(donnees.max.ecritures)} écritures)`,
      `Palier du mois : ${t.libelle} = ${fcfa(t.total)}`,
      `  (couvre ${nombre(t.capacite.lectures)} lectures et ${nombre(t.capacite.ecritures)} écritures par jour)`,
    ].join('\n');
    try { await navigator.clipboard.writeText(texte); toast.success('Détail copié'); }
    catch { toast.error('Copie impossible'); }
  };

  return (
    <div className="p-3 rounded-3 mt-2" style={{ background: 'var(--bs-secondary-bg)' }}>
      <div className="d-flex align-items-center gap-2 flex-wrap mb-2">
        <span className="small fw-semibold text-muted d-flex align-items-center gap-2 me-auto">
          <FontAwesomeIcon icon={faChartColumn} /> Utilisation et facturation
        </span>
        {Object.entries(PERIODES).map(([cle, p]) => (
          <button key={cle} type="button" className="btn btn-sm rounded-pill px-2 py-0"
            style={{
              fontSize: 12, border: `1px solid ${donnees && periode === cle ? '#6366f1' : 'var(--bs-border-color)'}`,
              background: donnees && periode === cle ? 'rgba(99,102,241,0.12)' : 'transparent',
              color: donnees && periode === cle ? '#4f46e5' : 'var(--bs-body-color)',
            }}
            disabled={charge} onClick={() => charger(cle)}>
            {p.libelle}
          </button>
        ))}
      </div>

      {charge && <div className="text-center py-2"><FontAwesomeIcon icon={faSpinner} spin style={{ color: '#6366f1' }} /></div>}
      {!charge && !donnees && (
        <div className="small text-muted">Choisissez une période pour voir les lectures, les écritures et le prix proposé.</div>
      )}

      {!charge && donnees && (
        <>
          <div className="small text-muted mb-2">
            Du {dateFr(donnees.du)} au {dateFr(donnees.au)} · {donnees.joursActifs} jour(s) d'activité sur {donnees.nbJours}
          </div>
          <div className="table-responsive">
            <table className="table table-sm small mb-2" style={{ background: 'transparent' }}>
              <thead><tr><th /><th className="text-end">Total</th><th className="text-end">Moyenne / jour*</th><th className="text-end">Jour le plus chargé</th></tr></thead>
              <tbody>
                <tr><td>Lectures</td><td className="text-end">{nombre(donnees.totaux.lectures)}</td>
                  <td className="text-end fw-semibold">{nombre(donnees.moyennes.lectures)}</td><td className="text-end">{nombre(donnees.max.lectures)}</td></tr>
                <tr><td>Écritures</td><td className="text-end">{nombre(donnees.totaux.ecritures)}</td>
                  <td className="text-end fw-semibold">{nombre(donnees.moyennes.ecritures)}</td><td className="text-end">{nombre(donnees.max.ecritures)}</td></tr>
                <tr><td>Dépôts actifs</td><td className="text-end" colSpan={3}>{donnees.depots.actifs} (dépôt principal compris)</td></tr>
              </tbody>
            </table>
          </div>
          <div className="text-muted mb-2" style={{ fontSize: 11 }}>* sur les jours d'activité. Le prix se base sur le jour le plus chargé{donnees.jourMax ? ` (${dateFr(donnees.jourMax)})` : ''}.</div>

          <div className="p-2 rounded-3" style={{ background: 'var(--bs-body-bg)' }}>
            <div className="d-flex align-items-center gap-2 flex-wrap">
              <span className="small text-muted">Offre sur devis — palier du mois : <strong style={{ color: 'var(--bs-body-color)' }}>{t.libelle}</strong></span>
              <strong className="ms-auto" style={{ color: '#16a34a', fontSize: 'var(--txt-lg)' }}>{fcfa(t.total)}</strong>
            </div>
            <ul className="small text-muted mb-1 ps-3 mt-1">
              <li>Ce palier couvre {nombre(t.capacite.lectures)} lectures et {nombre(t.capacite.ecritures)} écritures par jour.</li>
              {t.precedent && (
                <li>Palier inférieur ({t.precedent.plans.join(' + ')}, {nombre(t.precedent.lectures)} / {nombre(t.precedent.ecritures)}) dépassé par le jour le plus chargé.</li>
              )}
              <li>Dépôts : {donnees.depots.actifs} actifs · {donnees.depots.inclusA3} inclus · au-delà, {fcfa(donnees.depots.prixUnitaire)} par dépôt <strong>une seule fois</strong>
                {' '}(déjà payés : {Math.max(donnees.depots.inclusA3, donnees.depots.payes)}) — encaissés à l'activation de l'offre.</li>
            </ul>
            <div className="d-flex">
              <button type="button" className="btn btn-sm btn-light ms-auto d-flex align-items-center gap-1" onClick={copier}>
                <FontAwesomeIcon icon={faCopy} /> Copier le détail
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default UtilisationCompte;
