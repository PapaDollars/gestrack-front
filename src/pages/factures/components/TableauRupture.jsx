// Produits dont le stock ne suffit pas pour la facture (fenêtre « Stock insuffisant ») :
// un produit par ligne, avec le stock disponible, la quantité demandée et ce qui manque
// (quantités en pièces, comme le stock enregistré).
import React from 'react';

const nb = (n) => Number(n || 0).toLocaleString('fr-FR');

const TableauRupture = ({ lignes = [] }) => (
  <div className="rounded-3 overflow-auto" style={{ maxHeight: '40vh', border: '1px solid var(--bs-border-color)' }}>
    <table className="table table-sm align-middle mb-0" style={{ fontSize: 13 }}>
      <thead style={{ position: 'sticky', top: 0, zIndex: 1 }}>
        <tr>
          <th className="ps-3" style={{ background: 'var(--bs-secondary-bg)' }}>Produit</th>
          <th className="text-end" style={{ background: 'var(--bs-secondary-bg)' }}>Dispo.</th>
          <th className="text-end" style={{ background: 'var(--bs-secondary-bg)' }}>Demandé</th>
          <th className="text-end pe-3" style={{ background: 'var(--bs-secondary-bg)' }}>Manque</th>
        </tr>
      </thead>
      <tbody>
        {lignes.map(l => (
          <tr key={`${l.produitId}__${l.source}`}>
            <td className="ps-3">
              <div className="fw-semibold" style={{ color: 'var(--bs-body-color)', lineHeight: 1.25 }}>{l.nom}</div>
              <div className="text-muted" style={{ fontSize: 11 }}>{l.source === 'magasin' ? 'Magasin' : 'Boutique'}</div>
            </td>
            <td className="text-end fw-semibold" style={{ color: '#00a881' }}>{nb(l.stockDisponible)} ps</td>
            <td className="text-end">{nb(l.quantiteDemandee)} ps</td>
            <td className="text-end pe-3 fw-semibold" style={{ color: '#dc2626' }}>
              {nb(Math.max(0, l.quantiteDemandee - l.stockDisponible))} ps
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

export default TableauRupture;
