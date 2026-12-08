// Paramètres › Exports : une seule page, avec le choix bien visible de la liste à exporter
// (clients ou produits). Les deux listes utilisent le même composant : en passant de l'une à
// l'autre, les listes chargées et les cases cochées sont gardées.
import React, { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faUsers, faStore } from '@fortawesome/free-solid-svg-icons';
import SectionExport from '@/pages/parametres/exports';

const VERT = '#00a881';
const VUES = [
  { id: 'clients', libelle: 'Clients', detail: 'Coordonnées et dettes de vos clients', icone: faUsers },
  { id: 'produits', libelle: 'Produits', detail: 'Prix et stocks, boutique et magasin', icone: faStore },
];

const PageExports = ({ vueInitiale = 'clients' }) => {
  const [vue, setVue] = useState(vueInitiale);
  return (
    <div>
      <div className="fw-semibold mb-2" style={{ color: 'var(--bs-body-color)' }}>Que voulez-vous exporter ?</div>
      <div role="tablist" aria-label="Liste à exporter" className="d-flex gap-2 p-1 mb-4 shadow-sm"
        style={{ background: 'var(--bs-body-bg)', borderRadius: 14, maxWidth: 620 }}>
        {VUES.map(v => {
          const actif = vue === v.id;
          return (
            <button key={v.id} type="button" role="tab" aria-selected={actif}
              className="btn flex-fill d-flex align-items-center gap-3 text-start"
              style={{
                flexBasis: 0, minWidth: 0, padding: '12px 16px', borderRadius: 11,
                border: 'none', transition: 'background 0.15s, color 0.15s',
                background: actif ? VERT : 'transparent',
                color: actif ? '#fff' : 'var(--bs-body-color)',
                boxShadow: actif ? '0 4px 12px rgba(0,168,129,0.3)' : 'none',
              }}
              onClick={() => setVue(v.id)}>
              <span className="d-flex align-items-center justify-content-center flex-shrink-0"
                style={{
                  width: 38, height: 38, borderRadius: 10, fontSize: 17,
                  background: actif ? 'rgba(255,255,255,0.2)' : 'rgba(0,168,129,0.12)',
                  color: actif ? '#fff' : VERT,
                }}>
                <FontAwesomeIcon icon={v.icone} />
              </span>
              <span style={{ minWidth: 0, lineHeight: 1.25 }}>
                <span className="d-block fw-bold" style={{ fontSize: 16 }}>{v.libelle}</span>
                <span className="d-none d-sm-block text-truncate" style={{ fontSize: 12.5, opacity: actif ? 0.9 : 0.65 }}>{v.detail}</span>
              </span>
            </button>
          );
        })}
      </div>
      <SectionExport vue={vue} />
    </div>
  );
};

export default PageExports;
