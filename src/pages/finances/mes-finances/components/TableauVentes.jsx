// Tableau des ventes regroupées (jour / semaine / mois)
import React, { useMemo } from 'react';
import { fmtDH } from '@/utils/pdf';
import { cleGroupe, labelGroupe } from '@/pages/finances/mes-finances/utils';

// ── Composant tableau groupé ──────────────────────────────────────────────
// « 2 dz » ; quantité qui ne tombe pas juste dans l'unité (ex. 7 ps vendues d'un produit en dz) : en pièces
const quantiteVendue = (v) => {
  if (v.type === 'remise' || !(v.quantitePs > 0)) return '';
  const q = v.quantite;
  if (q > 0 && Number.isInteger(Math.round(q * 1000) / 1000)) return `${Math.round(q).toLocaleString('fr-FR')} ${v.unite || 'ps'}`;
  return `${v.quantitePs.toLocaleString('fr-FR')} ps`;
};

// Bénéfice d'une vente : violet si positif, rouge si négatif ; « — » si le prix d'achat est
// inconnu (la vente ne compte alors pas dans le bénéfice)
const Benefice = ({ v, formatMontant }) => {
  // Produit en solde : vendu pour s'en débarrasser, pas de bénéfice calculé
  if (v.enSolde) {
    return <span style={{ color: '#b45309' }} title="Produit en solde : vente sans bénéfice">Bénéf. — (solde)</span>;
  }
  if (v.prixAchatInconnu) {
    return <span className="text-muted" title="Prix d'achat inconnu">Bénéf. —</span>;
  }
  const b = Math.round(v.benefice || 0);
  return (
    <span style={{ color: b < 0 ? '#dc2626' : '#6366f1', fontWeight: 600 }}
      title={v.prixAchatParPs ? `Prix d'achat : ${formatMontant(v.prixAchatParPs)} / pièce` : undefined}>
      Bénéf. {formatMontant(b)}
    </span>
  );
};

const TableauVentes = ({ ventes, groupement, formatMontant, couleur, offsetSticky = 0 }) => {
  const groupes = useMemo(() => {
    const map = {};
    ventes.forEach(v => {
      const cle = cleGroupe(v.timestamp, groupement);
      if (!map[cle]) map[cle] = { cle, entrees: [], total: 0, benefice: 0, nbTx: 0 };
      map[cle].entrees.push(v);
      map[cle].total += v.montant;
      map[cle].benefice += v.benefice || 0;
      map[cle].nbTx++;
    });
    return Object.values(map).sort((a, b) => b.cle > a.cle ? 1 : -1);
  }, [ventes, groupement]);

  if (ventes.length === 0) {
    return <p className="text-muted text-center py-4 small">Aucune vente sur cette période</p>;
  }

  return (
    <div>
      {groupes.map(g => (
        <div key={g.cle} className="mb-3">
          {/* En-tête groupe — collant sous l'en-tête de la carte ; borné à son groupe,
              il est poussé vers le haut et remplacé par celui du groupe suivant. */}
          <div className="d-flex align-items-center justify-content-between px-3 py-2 rounded-top"
            style={{ background: 'var(--bs-secondary-bg)', borderBottom: `3px solid ${couleur}`,
              position: 'sticky', top: offsetSticky, zIndex: 2 }}>
            <span className="fw-semibold small" style={{ color: 'var(--bs-body-color)' }}>{labelGroupe(g.cle, groupement)}</span>
            <span className="fw-bold" style={{ color: couleur }}>{formatMontant(g.total)}</span>
          </div>
          {/* Détail */}
          <div className="border rounded-bottom" style={{ borderTop: 'none', borderColor: 'var(--bs-border-color)' }}>
            {g.entrees.map((v, i) => (
              <div key={v.id} className="d-flex align-items-center gap-2 gap-md-3 px-2 px-md-3 py-2"
                style={{ borderBottom: i < g.entrees.length - 1 ? '1px solid #f8fafc' : 'none', fontSize: 'var(--txt-md)' }}>
                <div className="flex-grow-1 min-w-0">
                  <div className="d-flex align-items-center gap-2 min-w-0">
                    <span className="fw-semibold text-truncate" style={{ minWidth: 0, color: v.type === 'remise' ? '#dc2626' : 'var(--bs-body-color)' }}>
                      {v.produitNom}
                    </span>
                    {/* Produit supprimé depuis la vente : la vente reste comptée */}
                    {v.produitSupprime && (
                      <span className="badge rounded-pill flex-shrink-0" title="Ce produit a été supprimé, ses ventes restent comptées"
                        style={{ background: '#f3f4f6', color: '#6b7280', fontSize: 'var(--txt-xs)' }}>
                        supprimé
                      </span>
                    )}
                    {/* Produit en solde au moment de la vente : hors bénéfices */}
                    {v.enSolde && (
                      <span className="badge rounded-pill flex-shrink-0" title="Produit en solde : la vente compte dans le chiffre d'affaires mais pas dans le bénéfice"
                        style={{ background: '#fef3c7', color: '#b45309', fontSize: 'var(--txt-xs)' }}>
                        solde
                      </span>
                    )}
                    {/* Ancienne vente sans prix d'achat enregistré : non comptée dans le bénéfice */}
                    {v.prixAchatInconnu && (
                      <span className="badge rounded-pill flex-shrink-0" title="Prix d'achat inconnu : cette vente compte dans le chiffre d'affaires mais pas dans le bénéfice"
                        style={{ background: '#fef3c7', color: '#b45309', fontSize: 'var(--txt-xs)' }}>
                        prix d'achat inconnu
                      </span>
                    )}
                  </div>
                  <div className="text-muted" style={{ fontSize: 'var(--txt-sm)' }}>
                    {v.categorie ? `${v.categorie} · ` : ''}
                    {/* Quantité vendue : déjà reçue avec la vente (aucune lecture en plus) */}
                    {quantiteVendue(v) && <span className="fw-semibold" style={{ color: 'var(--bs-body-color)' }}>{quantiteVendue(v)} · </span>}
                    {v.details || 'Sortie'}
                  </div>
                </div>
                <div className="text-end flex-shrink-0">
                  <div className="fw-bold" style={{ color: v.type === 'remise' ? '#dc2626' : couleur }}>{formatMontant(v.montant)}</div>
                  {/* Bénéfice de la vente (une remise réduit directement le bénéfice) */}
                  {v.type !== 'remise' && (
                    <div style={{ fontSize: 'var(--txt-sm)' }}><Benefice v={v} formatMontant={formatMontant} /></div>
                  )}
                  <div className="text-muted" style={{ fontSize: 'var(--txt-sm)' }}>
                    {fmtDH(v.timestamp)}
                  </div>
                </div>
              </div>
            ))}
            {/* Pied */}
            <div className="px-3 py-1 d-flex justify-content-between align-items-center flex-wrap column-gap-3"
              style={{ background: 'var(--bs-secondary-bg)', borderTop: '1px solid var(--bs-border-color)', fontSize: 'var(--txt-base)' }}>
              <span className="text-muted">{g.nbTx} transaction(s)</span>
              <span className="d-flex gap-3 flex-wrap ms-auto text-nowrap">
                <span className="fw-semibold" style={{ color: '#6366f1' }}>Bénéf. {formatMontant(Math.round(g.benefice))}</span>
                <span className="fw-semibold" style={{ color: couleur }}>{formatMontant(g.total)}</span>
              </span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};

export default TableauVentes;
