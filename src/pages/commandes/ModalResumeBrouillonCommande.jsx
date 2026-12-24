// Résumé d'une commande en brouillon (lecture seule) : fournisseur, produit, quantité, prix.
// Les boutons du bas mènent aux actions : Modifier (formulaire), Valider (envoi), Supprimer.
import React from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faFilePen, faCheck, faTrash, faTimes, faTruck, faBoxOpen } from '@fortawesome/free-solid-svg-icons';
import { fmtDH } from '@/utils/pdf';
import { imageOptimisee } from '@/utils/images';
import { useParametres } from '@/context/ParametresContext';

const unite = (u, custom) => (u === '__custom__' ? (custom || 'ps') : (u || 'ps'));

const Ligne = ({ label, children }) => (
  <div className="d-flex justify-content-between gap-3 py-1" style={{ borderBottom: '1px solid var(--bs-border-color)' }}>
    <span className="text-muted small">{label}</span>
    <span className="small fw-semibold text-end" style={{ color: 'var(--bs-body-color)' }}>{children}</span>
  </div>
);

const ModalResumeBrouillonCommande = ({ brouillon, onFermer, onModifier, onValider, onSupprimer }) => {
  const { formatMontant } = useParametres();
  const e = brouillon.etat || {};
  const form = e.form || {};
  const fp = e.formProduit || {};
  const nouveau = e.type === 'nouveau';
  const uniteCmd = nouveau ? unite(fp.unitePrincipale, fp.uniteCustom) : unite(form.unite, form.uniteCustom);
  // Nouveau produit : quantité saisie par niveaux (ex. 2 ballo + 3 dz + 4 ps)
  const quantite = nouveau
    ? [fp.stockNiveau1, fp.stockNiveau2, fp.stockNiveau3].filter(v => Number(v) > 0).join(' + ') || '—'
    : (form.quantiteCommandee ? `${form.quantiteCommandee} ${uniteCmd}` : '—');
  const prixUnite = form.prixUnite || uniteCmd;
  const brut = parseFloat(form.prixAchatBrut) || 0;
  const transport = parseFloat(form.prixTransport) || 0;
  const image = brouillon.imageUrl || e.imageUrl;

  return (
    <div className="modal d-block" style={{ background: 'rgba(0,0,0,0.5)', zIndex: 1055 }}
      onClick={(ev) => ev.target === ev.currentTarget && onFermer()}>
      <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable">
        <div className="modal-content border-0" style={{ borderRadius: 16, background: 'var(--bs-body-bg)' }}>
          <div className="modal-header border-0 px-4 pt-4 pb-2">
            <div className="min-w-0">
              <h5 className="fw-bold mb-0" style={{ color: 'var(--bs-body-color)' }}>
                <FontAwesomeIcon icon={faFilePen} className="me-2" style={{ color: '#d97706' }} />
                {brouillon.commandeId ? 'Modification en brouillon' : 'Commande en brouillon'}
              </h5>
              <div className="text-muted small">Gardée sur cet appareil · {fmtDH(brouillon.updatedAt)}</div>
            </div>
            <button className="btn btn-light btn-sm rounded-circle ms-auto" onClick={onFermer} aria-label="Fermer">
              <FontAwesomeIcon icon={faTimes} />
            </button>
          </div>

          <div className="modal-body px-4 pt-2 d-flex flex-column gap-3">
            <div className="d-flex align-items-center gap-3">
              <div className="rounded-3 d-flex align-items-center justify-content-center flex-shrink-0 overflow-hidden"
                style={{ width: 84, height: 64, background: 'var(--bs-secondary-bg)' }}>
                {image
                  ? <img src={imageOptimisee(image, 200)} alt="" className="w-100 h-100" style={{ objectFit: 'contain' }} />
                  : <FontAwesomeIcon icon={faBoxOpen} size="lg" className="text-muted" />}
              </div>
              <div className="min-w-0">
                <div className="fw-bold text-truncate" style={{ color: 'var(--bs-body-color)', fontSize: 'var(--txt-lg)' }}>
                  {brouillon.produitNom || 'Produit non choisi'}
                </div>
                <div className="small text-muted">
                  {nouveau ? 'Nouveau produit' : 'Produit existant'}
                  {brouillon.produitSource && ` · ${brouillon.produitSource === 'magasin' ? 'Magasin' : 'Boutique'}`}
                </div>
              </div>
            </div>

            <div>
              <Ligne label={<><FontAwesomeIcon icon={faTruck} className="me-1" />Fournisseur</>}>
                {e.fournisseur?.nom || brouillon.fournisseurNom || '—'}
              </Ligne>
              <Ligne label="Quantité commandée">{nouveau && quantite !== '—' ? `${quantite} (${uniteCmd})` : quantite}</Ligne>
              <Ligne label="Prix d'achat brut">{brut > 0 ? `${formatMontant(brut)} / ${prixUnite}` : '—'}</Ligne>
              <Ligne label="Transport">{transport > 0 ? `${formatMontant(transport)} / ${prixUnite}` : '—'}</Ligne>
              {brut + transport > 0 && (
                <Ligne label="Prix d'achat total">{formatMontant(brut + transport)} / {prixUnite}</Ligne>
              )}
              {nouveau && Number(fp.prixVente) > 0 && (
                <Ligne label="Prix de vente">{formatMontant(Number(fp.prixVente))} / {fp.prixUnite || uniteCmd}</Ligne>
              )}
              {fp.categorie && <Ligne label="Catégorie">{fp.categorie}</Ligne>}
              {fp.description && <Ligne label="Description">{fp.description}</Ligne>}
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

export default ModalResumeBrouillonCommande;
