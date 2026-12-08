// Modal détail commande fournisseur — enregistrement et validation des livraisons
import React, { useState } from 'react';
import { imageOptimisee } from '@/utils/images';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faEdit, faTrash, faTimes, faSpinner, faLink, faCheck } from '@fortawesome/free-solid-svg-icons';
import { fournisseursAPI, invalidateCache, estMisEnAttente } from '@/services/api';
import { psParUnite } from '@/services/unites';
import { useParametres } from '@/context/ParametresContext';
import { toast } from 'react-toastify';
import { useOutletContext } from 'react-router-dom';
import { moduleExclu } from '@/utils/acces';
import useDepots, { nomDepot } from '@/hooks/useDepots';
import ModalConfirmation from '@/components/common/ModalConfirmation';

export const STATUTS = {
  EN_ATTENTE: { label: 'En attente',   bg: '#fff3cd', color: '#856404' },
  EN_COURS:   { label: 'En cours',     bg: '#e0f2fe', color: '#0369a1' },
  LIVREE:     { label: 'Tout livré ✓', bg: '#d1e7dd', color: '#0f5132' },
};

const ModalDetailCommande = ({ commande, produit = null, onFermer, onActualiser, onModifier, onSupprimer }) => {
  const photo = commande.imageUrl || produit?.image || null;
  const { formatMontant } = useParametres();
  const [quantite, setQuantite] = useState('');
  const [date, setDate]         = useState(new Date().toISOString().split('T')[0]);
  const [envoi, setEnvoi]       = useState(false);
  const [validation, setValidation]             = useState(null);
  const [aSupprimer, setASupprimer]             = useState(null); // livraison non validée à supprimer
  const [suppression, setSuppression]           = useState(false);
  // Plan sans magasin (ex. A.1) : le produit est forcément stocké en boutique
  const { acces } = useOutletContext() || {};
  const sansMagasin = moduleExclu(acces, 'magasin');
  // Destination d'un nouveau produit : 'boutique', ou un dépôt du Magasin ('principal' ou son
  // identifiant — plusieurs dépôts : plan A.3)
  const { actifs: depots, depots: tousDepots, nomPrincipal } = useDepots(acces);
  const [destination, setDestination] = useState(sansMagasin ? 'boutique' : (commande.depotId || 'principal'));
  const destinations = [
    { val: 'boutique', label: 'Boutique' },
    ...(sansMagasin ? [] : depots.length === 0
      ? [{ val: 'principal', label: 'Magasin' }]
      : [{ val: 'principal', label: nomPrincipal }, ...depots.map(d => ({ val: d.id, label: d.nom }))]),
  ];
  // Produit lié : son dépôt quand il est au Magasin
  const lieuProduitLie = commande.produitSource === 'magasin'
    ? (tousDepots.length > 0 ? nomDepot(tousDepots, produit?.depotId ?? commande.depotId ?? null, nomPrincipal) : 'le Magasin')
    : 'la Boutique';

  const estNouveauProduit = !commande.produitId;
  // prixUnitaire est toujours un prix par pièce — un ballo/carton/sac contient plusieurs
  // pièces, donc le total ne se calcule pas en multipliant directement par la quantité
  // commandée (en ballo) mais par le nombre réel de pièces que ça représente. Le ratio
  // (dz/ballo...) appartient au produit lié — c'est lui qui fait foi, pas la commande.
  const ratioCommande = psParUnite(commande.unite || 'ps', produit || commande);
  const restant = commande.quantiteCommandee - (commande.quantiteLivree || 0);
  const pct     = Math.min(100, Math.round(((commande.quantiteLivree || 0) / commande.quantiteCommandee) * 100));
  const cfg     = STATUTS[commande.statut] || STATUTS.EN_ATTENTE;
  // Déjà enregistré : livré + livraisons en attente (une nouvelle livraison ne peut pas dépasser la commande)
  const arrondi = (n) => Math.round(n * 1000) / 1000;
  const dejaEnregistre = arrondi((commande.livraisons || []).reduce((t, l) => t + (Number(l.quantite) || 0), 0));
  const resteAEnregistrer = arrondi(commande.quantiteCommandee - dejaEnregistre);
  // Livraison en attente qui ferait dépasser la commande si on la validait (ex. enregistrée deux fois)
  const enTrop = (l) => !l.valide && arrondi((commande.quantiteLivree || 0) + (Number(l.quantite) || 0)) > commande.quantiteCommandee;

  const supprimerLivraison = async () => {
    setSuppression(true);
    try {
      const reponse = await fournisseursAPI.supprimerLivraison(commande.id, aSupprimer.id);
      if (estMisEnAttente(reponse)) { setASupprimer(null); return; }
      toast.success('Livraison supprimée');
      setASupprimer(null);
      onActualiser();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erreur lors de la suppression');
    } finally { setSuppression(false); }
  };

  const enregistrerLivraison = async () => {
    if (!quantite || parseFloat(quantite) <= 0) { toast.error('Quantité invalide'); return; }
    if (parseFloat(quantite) > resteAEnregistrer) {
      toast.error(resteAEnregistrer > 0
        ? `Cette livraison dépasse la commande : vous pouvez encore enregistrer ${resteAEnregistrer} ${commande.unite} au plus (livrés + en attente).`
        : 'Toute la commande est déjà enregistrée en livraisons. Supprimez une livraison en trop avant d\'en ajouter une autre.');
      return;
    }
    setEnvoi(true);
    try {
      const reponse = await fournisseursAPI.ajouterLivraison(commande.id, { quantite: parseFloat(quantite), date });
      if (estMisEnAttente(reponse)) return; // pas encore enregistré côté serveur
      toast.success('Livraison enregistrée');
      setQuantite('');
      invalidateCache('produits', 'magasin');
      window.dispatchEvent(new CustomEvent('gestrack:stock-updated'));
      onActualiser();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erreur');
    } finally { setEnvoi(false); }
  };

  const validerLivraison = async (livraisonId) => {
    setValidation(livraisonId);
    try {
      const data = !estNouveauProduit ? {} : destination === 'boutique'
        ? { produitSource: 'boutique' }
        : { produitSource: 'magasin', depotId: destination === 'principal' ? null : destination };
      const reponse = await fournisseursAPI.validerLivraison(commande.id, livraisonId, data);
      if (estMisEnAttente(reponse)) return; // pas encore enregistré côté serveur
      toast.success('Stock mis à jour avec succès');
      invalidateCache('produits', 'magasin');
      window.dispatchEvent(new CustomEvent('gestrack:stock-updated'));
      onActualiser();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erreur lors de la validation');
    } finally { setValidation(null); }
  };

  return (
    <div className="modal d-block" style={{ background: 'rgba(0,0,0,0.5)', zIndex: 1055 }}>
      <div className="modal-dialog modal-lg modal-dialog-scrollable">
        <div className="modal-content border-0" style={{ borderRadius: 16, background: 'var(--bs-body-bg)' }}>
          {/* Mobile : titre + fermer sur la 1re ligne, actions sur la 2e ; écran large : une ligne */}
          <div className="modal-header border-0 px-3 px-sm-4 pt-4 pb-0 flex-wrap align-items-start gap-2">
            <div className="flex-grow-1 min-w-0 d-flex align-items-center gap-3" style={{ flexBasis: 0 }}>
              {/* Photo du produit : déjà en mémoire (commande ou produit lié), aucune lecture en plus */}
              {photo && (
                <img src={imageOptimisee(photo, 400)} alt="" className="flex-shrink-0 rounded-3"
                  style={{ width: 108, aspectRatio: '3 / 2', objectFit: 'contain', background: 'var(--bs-secondary-bg)' }} />
              )}
              <div className="min-w-0">
                <h5 className="fw-bold mb-0 text-break" style={{ color: 'var(--bs-body-color)' }}>{commande.produitNom}</h5>
                {commande.nomFournisseur && <div className="text-muted small">{commande.nomFournisseur}</div>}
              </div>
            </div>
            <div className="d-flex align-items-center justify-content-end gap-2 order-last order-sm-0 col-12 col-sm-auto">
              <button className="btn btn-sm d-flex align-items-center gap-1"
                style={{ background: 'rgba(239,68,68,0.12)', color: '#ef4444', borderRadius: 8 }}
                onClick={onSupprimer}>
                <FontAwesomeIcon icon={faTrash} /> Supprimer
              </button>
              <button className="btn btn-sm d-flex align-items-center gap-1"
                style={{ background: 'rgba(99,102,241,0.12)', color: '#6366f1', borderRadius: 8 }}
                onClick={onModifier}>
                <FontAwesomeIcon icon={faEdit} /> Modifier
              </button>
            </div>
            <button className="btn btn-light btn-sm rounded-circle flex-shrink-0 ms-sm-2" onClick={onFermer}>
              <FontAwesomeIcon icon={faTimes} />
            </button>
          </div>
          <div className="modal-body px-3 px-sm-4 pb-4">

            {/* Enregistrer une livraison */}
            {commande.statut !== 'LIVREE' && (
              <div className="mb-4">
                <div className="row g-2">
                  <div className="col-12 col-sm">
                    <label className="form-label small fw-bold text-muted mb-1">Quantité reçue ({commande.unite})</label>
                    <input type="number" inputMode="decimal" min="0.1" step="any" className="form-control" autoFocus
                      placeholder={`0 ${commande.unite}`}
                      value={quantite} onChange={e => setQuantite(e.target.value)} />
                  </div>
                  <div className="col-12 col-sm">
                    <label className="form-label small fw-bold text-muted mb-1">Date de réception</label>
                    <input type="date" className="form-control" value={date} onChange={e => setDate(e.target.value)} />
                  </div>
                </div>
              </div>
            )}

            {/* Stocker dans — uniquement pour nouveaux produits non encore liés */}
            {estNouveauProduit && commande.statut !== 'LIVREE' && (
              <div className="mb-4 p-3 rounded-2"
                style={{ background: 'rgba(59,130,246,0.06)', border: '1px solid rgba(59,130,246,0.2)' }}>
                <div className="fw-semibold small mb-2" style={{ color: '#3b82f6' }}>
                  Où stocker ce produit à la livraison ?
                </div>
                <div className="d-flex gap-2 flex-wrap">
                  {destinations.map(s => (
                    <button key={s.val} type="button" className="btn btn-sm flex-grow-1" aria-pressed={destination === s.val}
                      style={{
                        background: destination === s.val ? '#16a34a' : 'var(--bs-secondary-bg)',
                        color:      destination === s.val ? '#fff'    : 'var(--bs-secondary-color)',
                        borderRadius: 8, minHeight: 38,
                      }}
                      onClick={() => setDestination(s.val)}>
                      {s.label}
                    </button>
                  ))}
                </div>
                {sansMagasin && (
                  <div className="small text-muted mt-2">Le magasin de réserve n'est pas inclus dans votre plan : le produit sera stocké en boutique.</div>
                )}
              </div>
            )}

            {/* Résumé */}
            <div className="p-3 rounded-3 mb-4" style={{ background: 'var(--bs-secondary-bg)' }}>
              <div className="d-flex align-items-center justify-content-between mb-2">
                <span className="text-muted small">Progression</span>
                <span className="badge" style={{ background: cfg.bg, color: cfg.color }}>{cfg.label}</span>
              </div>
              <div className="progress mb-2" style={{ height: 8 }}>
                <div className="progress-bar"
                  style={{ width: `${pct}%`, background: commande.statut === 'LIVREE' ? '#16a34a' : '#00d4aa' }} />
              </div>
              <div className="d-flex justify-content-between flex-wrap column-gap-3 row-gap-1" style={{ fontSize: 'var(--txt-md)' }}>
                <span className="text-muted">Commandé : <strong>{commande.quantiteCommandee} {commande.unite}</strong></span>
                <span className="text-muted">Livré : <strong>{commande.quantiteLivree || 0} {commande.unite}</strong></span>
                <span style={{ color: restant > 0 ? '#dc2626' : '#16a34a' }}>Restant : <strong>{restant} {commande.unite}</strong></span>
              </div>
              {commande.prixUnitaire > 0 && (
                <div className="mt-2 small text-muted">
                  {(commande.prixAchatBrut > 0 || commande.prixTransport > 0) ? (() => {
                    // Prix par pièce = brut + transport ; totaux sur toutes les pièces commandées
                    const pieces = commande.quantiteCommandee * ratioCommande;
                    return (<>
                      <div>Prix par pièce : brut {formatMontant(commande.prixAchatBrut || 0)} + transport {formatMontant(commande.prixTransport || 0)} = <strong>{formatMontant(commande.prixUnitaire)}</strong></div>
                      <div>Total estimé brut : <strong>{formatMontant(pieces * (commande.prixAchatBrut || 0))}</strong></div>
                      <div>Total estimé avec transport : <strong>{formatMontant(pieces * commande.prixUnitaire)}</strong></div>
                    </>);
                  })() : (
                    <div>Prix par pièce : {formatMontant(commande.prixUnitaire)} — Total estimé : {formatMontant(commande.quantiteCommandee * ratioCommande * commande.prixUnitaire)}</div>
                  )}
                </div>
              )}
              {commande.produitId && (
                <div className="mt-2 small d-flex align-items-center gap-1" style={{ color: '#00a881' }}>
                  <FontAwesomeIcon icon={faLink} style={{ fontSize: 'var(--txt-xs)' }} />
                  Lié au produit dans {lieuProduitLie}
                </div>
              )}
            </div>

            {/* Liste des livraisons — scroll après 3 */}
            <div>
              <div className="fw-semibold small text-muted text-uppercase mb-2" style={{ letterSpacing: 1 }}>
                Livraisons ({(commande.livraisons || []).length})
              </div>
              {(commande.livraisons || []).length === 0 ? (
                <p className="text-muted small text-center py-3">Aucune livraison enregistrée</p>
              ) : (
                <div className="d-flex flex-column gap-2">
                  {[...(commande.livraisons || [])].reverse().map(l => (
                    <div key={l.id} className="d-flex align-items-center flex-wrap gap-2 gap-sm-3 p-3 rounded-2"
                      style={{ background: l.valide ? 'rgba(22,163,74,0.06)' : 'var(--bs-secondary-bg)', border: `1px solid ${l.valide ? '#bbf7d0' : 'var(--bs-border-color)'}` }}>
                      <div className="flex-grow-1 min-w-0">
                        <div className="fw-semibold" style={{ color: 'var(--bs-body-color)', fontSize: 'var(--txt-lg)' }}>
                          {l.quantite} {commande.unite}
                        </div>
                        {/* Validée : la phrase verte suffit (date et heure de l'ajout au stock) */}
                        {l.valide && l.valideLe ? (
                          <div className="small" style={{ color: '#16a34a' }}>
                            <FontAwesomeIcon icon={faCheck} className="me-1" />
                            Ajouté au stock le {new Date(l.valideLe).toLocaleDateString('fr-FR')} à {new Date(l.valideLe).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', 'h')}
                          </div>
                        ) : (
                          <div className="text-muted small">{new Date(l.date).toLocaleDateString('fr-FR')}</div>
                        )}
                      </div>
                      {!l.valide && (
                        // Livraison en trop : bouton à droite de la quantité, texte en dessous (masqué sur mobile)
                        <div className={`d-flex gap-2 ${enTrop(l) ? 'flex-column align-items-end ms-auto flex-shrink-0' : 'align-items-center col-12 col-sm-auto'}`}>
                          <button className="btn btn-sm flex-shrink-0"
                            style={{ background: 'rgba(239,68,68,0.12)', color: '#ef4444', borderRadius: 8, fontSize: 'var(--txt-base)' }}
                            onClick={() => setASupprimer(l)}>
                            <FontAwesomeIcon icon={faTrash} className="me-1" />Supprimer
                          </button>
                          {enTrop(l) ? (
                            <span className="small fw-semibold d-none d-md-block" style={{ color: '#c2410c' }}>
                              En trop : dépasse la quantité commandée
                            </span>
                          ) : (
                            <button className="btn btn-sm text-white flex-grow-1"
                              style={{ background: '#00d4aa', borderRadius: 8, fontSize: 'var(--txt-base)' }}
                              disabled={validation === l.id}
                              onClick={() => validerLivraison(l.id)}>
                              {validation === l.id
                                ? <FontAwesomeIcon icon={faSpinner} spin />
                                : <><FontAwesomeIcon icon={faCheck} className="me-1" />Cliquer ici pour valider → Stock</>}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {commande.notes && (
              <div className="mt-3 p-2 rounded-2 small text-muted" style={{ background: 'var(--bs-secondary-bg)' }}>
                {commande.notes}
              </div>
            )}
          </div>
          {commande.statut !== 'LIVREE' && (
            <div className="modal-footer border-0 px-3 px-sm-4 pb-4">
              <button className="btn text-white d-flex align-items-center justify-content-center gap-2 col-12 col-sm-auto m-0"
                style={{ background: '#00d4aa', borderRadius: 10, minWidth: 160 }}
                disabled={envoi} onClick={enregistrerLivraison}>
                {envoi ? <FontAwesomeIcon icon={faSpinner} spin /> : <>+ Enregistrer la livraison</>}
              </button>
            </div>
          )}
        </div>
      </div>
      {aSupprimer && (
        <ModalConfirmation
          message={`Supprimer la livraison de ${aSupprimer.quantite} ${commande.unite} du ${new Date(aSupprimer.date).toLocaleDateString('fr-FR')} ? Elle n'a pas encore été ajoutée au stock.`}
          chargement={suppression}
          onConfirmer={supprimerLivraison}
          onAnnuler={() => setASupprimer(null)}
        />
      )}
    </div>
  );
};

export default ModalDetailCommande;
