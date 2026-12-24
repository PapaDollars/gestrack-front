// Résumé d'une facture en brouillon (lecture seule) : client, produits, remise, total, paiement.
// Les boutons du bas mènent aux actions : Modifier (formulaire), Valider (envoi), Supprimer.
import React from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faFilePen, faCheck, faTrash, faTimes, faUser, faBoxOpen } from '@fortawesome/free-solid-svg-icons';
import { fmtDH } from '@/utils/pdf';
import { MOYENS } from '@/pages/factures/constants';

const ModalResumeBrouillon = ({ brouillon, formatMontant, onFermer, onModifier, onValider, onSupprimer }) => {
  const e = brouillon.etat || {};
  const lignes = e.lignes || [];
  const client = e.client;
  const sousTotal = lignes.reduce((s, l) => s + (Number(l.sousTotal) || 0), 0);
  const remise = e.remiseActive ? Math.min(sousTotal, Math.max(0, parseFloat(e.remise) || 0)) : 0;
  const total = Math.max(0, sousTotal - remise);
  const avance = e.avecDette ? (parseFloat(e.avance) || 0) : 0;
  const om = parseFloat(e.paiementOM) || 0;
  const mtn = parseFloat(e.paiementMTN) || 0;
  const especes = Math.max(0, total - om - mtn);
  const libelleMoyen = MOYENS.find(m => m.val === e.moyenPaiement)?.label || 'Espèces';

  return (
    <div className="modal d-block" style={{ background: 'rgba(0,0,0,0.5)', zIndex: 1050 }}
      onClick={(ev) => ev.target === ev.currentTarget && onFermer()}>
      <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable">
        <div className="modal-content border-0" style={{ borderRadius: 16, background: 'var(--bs-body-bg)' }}>
          <div className="modal-header border-0 px-4 pt-4 pb-2">
            <div className="min-w-0">
              <h5 className="fw-bold mb-0" style={{ color: 'var(--bs-body-color)' }}>
                <FontAwesomeIcon icon={faFilePen} className="me-2" style={{ color: '#d97706' }} />
                {brouillon.numero ? `${brouillon.numero} (modification)` : 'Facture en brouillon'}
              </h5>
              <div className="text-muted small">Gardée sur cet appareil · {fmtDH(brouillon.updatedAt)}</div>
            </div>
            <button className="btn btn-light btn-sm rounded-circle ms-auto" onClick={onFermer} aria-label="Fermer">
              <FontAwesomeIcon icon={faTimes} />
            </button>
          </div>

          <div className="modal-body px-4 pt-2 d-flex flex-column gap-3">
            {/* Client */}
            <div className="d-flex align-items-center gap-2 p-2 rounded-2" style={{ background: 'var(--bs-secondary-bg)' }}>
              <FontAwesomeIcon icon={faUser} className="text-muted" />
              {client ? (
                <div className="min-w-0">
                  <div className="fw-semibold" style={{ color: 'var(--bs-body-color)' }}>{`${client.prenom || ''} ${client.nom || ''}`.trim()}</div>
                  {client.telephone && <div className="text-muted small">{client.telephone}</div>}
                </div>
              ) : <span className="text-muted">Client non choisi</span>}
            </div>

            {/* Produits */}
            <div>
              <div className="small fw-bold text-muted text-uppercase mb-2" style={{ letterSpacing: 1 }}>Produits ({lignes.length})</div>
              {lignes.length === 0 ? (
                <div className="text-muted small">Aucun produit</div>
              ) : (
                <div className="rounded-3" style={{ border: '1px solid var(--bs-border-color)' }}>
                  {lignes.map((l, i) => (
                    <div key={`${l.produitId}__${l.source}`} className="d-flex align-items-center gap-2 px-3 py-2"
                      style={{ borderBottom: i < lignes.length - 1 ? '1px solid var(--bs-border-color)' : 'none' }}>
                      {l.image
                        ? <img src={l.image} alt="" className="rounded flex-shrink-0" style={{ width: 32, height: 32, objectFit: 'contain' }} />
                        : <FontAwesomeIcon icon={faBoxOpen} className="flex-shrink-0" style={{ color: '#00a881', width: 32 }} />}
                      <div className="flex-grow-1 min-w-0">
                        <div className="fw-semibold text-truncate" style={{ color: 'var(--bs-body-color)', fontSize: 'var(--txt-md)' }}>{l.nom}</div>
                        <div className="text-muted" style={{ fontSize: 'var(--txt-sm)' }}>
                          {l.quantite || 0} {l.unite || 'ps'} × {formatMontant(Number(l.prixUnitaire) || 0)}
                          {' · '}{l.source === 'magasin' ? 'Magasin' : 'Boutique'}
                        </div>
                      </div>
                      <div className="fw-bold text-nowrap" style={{ color: '#1d4ed8' }}>{formatMontant(Number(l.sousTotal) || 0)}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Totaux et paiement */}
            <div className="p-3 rounded-3 border d-flex flex-column gap-1" style={{ borderColor: 'var(--bs-border-color)' }}>
              {remise > 0 && (<>
                <div className="d-flex justify-content-between small"><span className="text-muted">Sous-total</span><span>{formatMontant(sousTotal)}</span></div>
                <div className="d-flex justify-content-between small" style={{ color: '#d97706' }}>
                  <span>Remise{e.remiseMotif ? ` (${e.remiseMotif})` : ''}</span><span>− {formatMontant(remise)}</span>
                </div>
              </>)}
              <div className="d-flex justify-content-between align-items-center">
                <span className="fw-semibold" style={{ color: 'var(--bs-body-color)' }}>Total</span>
                <span className="fw-bold fs-5" style={{ color: '#1d4ed8' }}>{formatMontant(total)}</span>
              </div>
              {e.avecDette ? (<>
                {avance > 0 && (
                  <div className="d-flex justify-content-between small"><span className="text-muted">Avance ({libelleMoyen})</span><span>{formatMontant(avance)}</span></div>
                )}
                <div className="d-flex justify-content-between small fw-semibold" style={{ color: '#dc2626' }}>
                  <span>Dette (reste à payer)</span><span>{formatMontant(Math.max(0, total - avance))}</span>
                </div>
              </>) : (
                <div className="small text-muted">
                  Payée : {[
                    especes > 0 && `Espèces ${formatMontant(especes)}`,
                    om > 0 && `OM ${formatMontant(om)}`,
                    mtn > 0 && `MTN ${formatMontant(mtn)}`,
                  ].filter(Boolean).join(' · ') || formatMontant(0)}
                </div>
              )}
            </div>
          </div>

          <div className="modal-footer border-0 px-4 pb-4 d-flex gap-2">
            <button type="button" className="btn d-flex align-items-center gap-2 me-auto"
              style={{ background: 'rgba(239,68,68,0.12)', color: '#ef4444' }} onClick={onSupprimer}>
              <FontAwesomeIcon icon={faTrash} /> Supprimer
            </button>
            <button type="button" className="btn d-flex align-items-center gap-2" style={{ background: 'rgba(59,130,246,0.12)', color: '#2563eb' }} onClick={onModifier}>
              <FontAwesomeIcon icon={faFilePen} /> Modifier
            </button>
            <button type="button" className="btn text-white d-flex align-items-center gap-2"
              style={{ background: '#00d4aa' }} onClick={onValider}>
              <FontAwesomeIcon icon={faCheck} /> Valider
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ModalResumeBrouillon;
