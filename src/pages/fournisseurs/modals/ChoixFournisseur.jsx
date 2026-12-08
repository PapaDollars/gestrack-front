// Étape « Fournisseur » de la fenêtre de commande (nouvelle commande lancée depuis la page
// Commandes, où le fournisseur n'est pas encore connu) : recherche + liste.
import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faSearch, faPlus, faCheck } from '@fortawesome/free-solid-svg-icons';
import { ROUTES } from '@/utils/url/frontend';

const ChoixFournisseur = ({ fournisseurs, selection, onChoisir }) => {
  const [recherche, setRecherche] = useState('');
  const liste = useMemo(() => {
    const t = recherche.toLowerCase().trim();
    return fournisseurs
      .filter(f => !t || f.nom?.toLowerCase().includes(t) || f.telephone?.includes(t) || f.ville?.toLowerCase().includes(t))
      .sort((a, b) => (a.nom || '').localeCompare(b.nom || '', 'fr'));
  }, [fournisseurs, recherche]);

  if (fournisseurs.length === 0) return (
    <div className="text-center text-muted py-4">
      <p className="mb-3">Ajoutez d'abord un fournisseur.</p>
      <Link to={ROUTES.fournisseurs} className="btn text-white" style={{ background: '#00d4aa', borderRadius: 10 }}>
        <FontAwesomeIcon icon={faPlus} className="me-2" />Ajouter un fournisseur
      </Link>
    </div>
  );

  return (
    <>
      <p className="text-muted mb-2">Chez quel fournisseur passez-vous cette commande ?</p>
      <div className="input-group mb-2">
        <span className="input-group-text bg-body-secondary border-end-0"><FontAwesomeIcon icon={faSearch} className="text-muted" /></span>
        <input className="form-control border-start-0" autoFocus placeholder="Nom, téléphone, ville..."
          value={recherche} onChange={(e) => setRecherche(e.target.value)} />
      </div>
      {liste.length === 0 ? (
        <div className="text-center text-muted py-4">Aucun fournisseur ne correspond</div>
      ) : liste.map((f, i) => {
        const choisi = selection?.id === f.id;
        return (
          <button key={f.id} type="button" className="btn w-100 text-start d-flex align-items-center gap-3 px-2 py-2"
            style={{
              borderRadius: 10, background: choisi ? 'rgba(0,212,170,0.1)' : undefined,
              borderBottom: i < liste.length - 1 ? '1px solid var(--bs-border-color)' : 'none',
            }}
            onClick={() => onChoisir(f)}>
            <span className="d-flex align-items-center justify-content-center flex-shrink-0"
              style={{ width: 38, height: 38, borderRadius: '50%', background: 'rgba(0,212,170,0.15)', color: '#00a881', fontWeight: 700 }}>
              {f.nom?.[0]?.toUpperCase() || '?'}
            </span>
            <span className="min-w-0 flex-grow-1">
              <span className="d-block fw-semibold text-truncate" style={{ color: 'var(--bs-body-color)' }}>{f.nom}</span>
              <span className="d-block text-muted small text-truncate">
                {f.telephone || 'Pas de téléphone'}{f.ville ? ` · ${f.ville}` : ''}
              </span>
            </span>
            {choisi && <FontAwesomeIcon icon={faCheck} style={{ color: '#00a881' }} />}
          </button>
        );
      })}
    </>
  );
};

export default ChoixFournisseur;
