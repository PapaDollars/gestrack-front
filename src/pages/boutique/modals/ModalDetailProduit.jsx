// Modal de détail d'un produit avec historique de stock
import React, { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCashRegister,
  faTimes, faBox, faEye, faEyeSlash, faSpinner,
  faArrowUp, faArrowDown, faPlusCircle, faMinusCircle, faRotateLeft, faRotate, faClipboardCheck, faWarehouse,
  faEdit, faTrash, faHistory, faChevronDown, faChevronUp, faClock,
} from '@fortawesome/free-solid-svg-icons';
import { produitsAPI, estMisEnAttente } from '@/services/api';
import { fmtDH } from '@/utils/pdf';
import { afficherStockDetails } from '@/services/unites';
import { toast } from 'react-toastify';
import { imageProduitParDefaut } from '@/utils/imageParDefaut'; // produit sans photo : nom de l'entreprise (forfait payant) ou GesTrack
import ModalConfirmation from '@/components/common/ModalConfirmation';
import { prixBarre } from '@/utils/promotions';

// libelleVendre / iconeVendre : « Vendre » en boutique, « Transférer » au magasin (même sortie de stock)
// onTransfererDepot (Magasin à plusieurs dépôts, plan A.3) : bouton « Autre dépôt »
const ModalDetailProduit = ({ produit, api = produitsAPI, onFermer, onActualiser, onVendre, libelleVendre = 'Vendre', iconeVendre = faCashRegister, onModifier, onSupprimer, onAjuster, onTransfererDepot }) => {
  const [historique, setHistorique]       = useState([]);
  const [chargHisto, setChargHisto]       = useState(false);
  const [histoVisible, setHistoVisible]   = useState(false);
  const [historiqueCharge, setHistoriqueCharge] = useState(false);
  const [prixVisible, setPrixVisible]     = useState(false);
  const [prixAchat, setPrixAchat]         = useState(null);
  const [motDePasse, setMotDePasse]       = useState('');
  const [showMdpInput, setShowMdpInput]   = useState(false);
  const [erreurMdp, setErreurMdp]         = useState('');
  const [chargMdp, setChargMdp]           = useState(false);
  const [confirmAnnul, setConfirmAnnul]   = useState(null); // historique entry à annuler
  const [annulCharg, setAnnulCharg]       = useState(false);
  const [detailsOuverts, setDetailsOuverts] = useState(() => new Set()); // ids des lignes d'historique dépliées
  const [nbAffiches, setNbAffiches]       = useState(10); // affichage par tranches, "Voir encore plus"
  const PAR_TRANCHE = 10;

  const formatMontant = (m) =>
    new Intl.NumberFormat('fr-CM', { style: 'currency', currency: 'XAF', maximumFractionDigits: 0 }).format(m);

  const chargerHistorique = async () => {
    setChargHisto(true);
    try {
      const { data } = await api.getHistorique(produit.id);
      setHistorique(data);
      setHistoriqueCharge(true);
      setNbAffiches(PAR_TRANCHE);
    } catch {
      toast.error('Impossible de charger l\'historique');
    } finally {
      setChargHisto(false);
    }
  };

  // Chargé uniquement à la demande (clic sur "Voir"), pas à l'ouverture de la modale — et à
  // chaque réouverture, l'affichage repart des 5 plus récents plutôt que de garder l'étendue
  // précédente.
  const toggleHistorique = () => {
    setHistoVisible(v => {
      if (!v) setNbAffiches(PAR_TRANCHE);
      return !v;
    });
    if (!historiqueCharge) chargerHistorique();
  };

  // Annuler un mouvement de stock
  const annuler = async () => {
    if (!confirmAnnul) return;
    setAnnulCharg(true);
    try {
      const reponse = await api.annulerMouvement(produit.id, confirmAnnul.id);
      if (estMisEnAttente(reponse)) return; // pas encore enregistré côté serveur
      toast.success(reponse?.data?.message || 'Mouvement annulé');
      setConfirmAnnul(null);
      await chargerHistorique();
      onActualiser?.();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erreur lors de l\'annulation');
    } finally {
      setAnnulCharg(false);
    }
  };

  // Vérifier le code de l'application (≠ mot de passe de connexion)
  const validerMotDePasse = async (e) => {
    e.preventDefault();
    setErreurMdp('');
    setChargMdp(true);
    try {
      await api.verifierMdp(motDePasse);
      const { data } = await api.getPrixAchat(produit.id);
      setPrixAchat(data.prixAchat);
      setPrixVisible(true);
      setShowMdpInput(false);
      setMotDePasse('');
    } catch (e) {
      setErreurMdp(e.response?.status === 403
        ? 'Code incorrect (par défaut 1234 — modifiable dans Paramètres › Mon compte › Sécurité)'
        : (e.response?.data?.message || 'Serveur injoignable — réessayez dans un instant'));
    } finally {
      setChargMdp(false);
    }
  };

  const stockEnPs = produit.stockEnPieces ?? produit.quantiteStock ?? 0;
  const stockFaible = stockEnPs <= 5;

  const labelAction = (action) => {
    const cfg = {
      AJOUT:                  { icon: faArrowUp,     color: '#16a34a', label: 'Entrée' },
      REDUCTION:              { icon: faArrowDown,   color: '#ea580c', label: 'Sortie' },
      REDUCTION_STOCK:        { icon: faArrowDown,   color: '#ea580c', label: 'Sortie' },
      CREATION:               { icon: faPlusCircle,  color: '#6366f1', label: 'Création' },
      SUPPRESSION:            { icon: faMinusCircle, color: '#ef4444', label: 'Suppression' },
      ANNULATION:             { icon: faRotateLeft,  color: '#9ca3af', label: 'Annulé' },
      LIVRAISON_EN_ATTENTE:   { icon: faClock,       color: '#f59e0b', label: 'En attente' },
      AJUSTEMENT:             { icon: faRotate,      color: '#6366f1', label: 'Ajustement' },
      // Correction faite à la validation d'un inventaire (« Inventaire du 25/11/2026 : −3 ps »)
      INVENTAIRE:             { icon: faClipboardCheck, color: '#0891b2', label: 'Inventaire' },
      // Transfert entre dépôts (plan A.3) : sortie d'un dépôt, entrée dans l'autre
      TRANSFERT_DEPOT:        { icon: faWarehouse,   color: '#0891b2', label: 'Transfert dépôt' },
    };
    return cfg[action] || { icon: faBox, color: '#6b7280', label: action };
  };

  return (
    <div className="modal d-block" style={{ background: 'rgba(0,0,0,0.5)', zIndex: 1050 }} onClick={(e) => e.target === e.currentTarget && onFermer()}>
      <div className="modal-dialog modal-lg modal-dialog-scrollable">
        <div className="modal-content border-0" style={{ borderRadius: 16, background: 'var(--bs-body-bg)' }}>

          {/* En-tête */}
          {/* Titre + fermer sur la 1re ligne ; actions en dessous sur mobile, entre les deux sur grand écran */}
          <div className="modal-header border-0 px-4 pt-4 pb-0 d-flex flex-wrap align-items-center row-gap-2">
            <h5 className="fw-semibold text-nowrap mb-0 order-1" style={{ color: 'var(--bs-body-color)' }}>Détails du produit</h5>
            <div className="justify-content-end justify-content-md-start d-flex align-items-center gap-2 flex-wrap order-3 order-md-2 col-12 col-md-auto ms-md-auto">
              {/* Vendre : sortie de stock (anciennement bouton « Sortie » des cartes) */}
              {onVendre && (
                <button className="btn btn-sm d-flex align-items-center gap-1"
                  style={{ background: 'rgba(22,163,74,0.15)', color: '#16a34a', borderRadius: 8 }}
                  onClick={() => { onFermer(); onVendre(produit); }}>
                  <FontAwesomeIcon icon={iconeVendre} style={{ fontSize: 12 }} /> {libelleVendre}
                </button>
              )}
              {onTransfererDepot && (
                <button className="btn btn-sm d-flex align-items-center gap-1"
                  style={{ background: 'rgba(8,145,178,0.15)', color: '#0891b2', borderRadius: 8 }}
                  onClick={() => { onFermer(); onTransfererDepot(produit); }}>
                  <FontAwesomeIcon icon={faWarehouse} style={{ fontSize: 12 }} /> Autre dépôt
                </button>
              )}
              {onSupprimer && (
                <button className="btn btn-sm d-flex align-items-center gap-1"
                  style={{ background: 'rgba(239,68,68,0.15)', color: '#ef4444', borderRadius: 8 }}
                  onClick={() => { onFermer(); onSupprimer(produit); }}>
                  <FontAwesomeIcon icon={faTrash} style={{ fontSize: 12 }} /> Supprimer
                </button>
              )}
              {onAjuster && (
                <button className="btn btn-sm d-flex align-items-center gap-1"
                  style={{ background: 'rgba(245,158,11,0.18)', color: '#d97706', borderRadius: 8 }}
                  title="Corriger le stock suite à un inventaire"
                  onClick={() => { onFermer(); onAjuster(produit); }}>
                  <FontAwesomeIcon icon={faRotate} style={{ fontSize: 12 }} /> Ajuster
                </button>
              )}
              {onModifier && (
                <button className="btn btn-sm d-flex align-items-center gap-1"
                  style={{ background: 'rgba(99,102,241,0.15)', color: '#6366f1', borderRadius: 8 }}
                  onClick={() => { onFermer(); onModifier(produit); }}>
                  <FontAwesomeIcon icon={faEdit} style={{ fontSize: 12 }} /> Modifier
                </button>
              )}
            </div>
            <button className="btn btn-light btn-sm rounded-circle ms-auto ms-md-4 order-2 order-md-3" onClick={onFermer}>
              <FontAwesomeIcon icon={faTimes} />
            </button>
          </div>

          <div className="modal-body px-4 pb-4">
            {/* Photo + infos principales */}
            <div className="d-flex gap-4 mb-4 flex-wrap flex-sm-nowrap">
              {produit.image ? (
                <img src={produit.image} alt={produit.nom} className="rounded object-fit-cover flex-shrink-0"
                  style={{ width: 120, height: 120 }} />
              ) : (
                <img src={imageProduitParDefaut()} alt="produit" className="rounded object-fit-cover flex-shrink-0"
                  style={{ width: 120, height: 120 }} />
              )}
              <div className="flex-grow-1">
                <h5 className="fw-bold mb-1" style={{ color: 'var(--bs-body-color)' }}>{produit.nom}</h5>
                <span className="badge mb-2" style={{ background: '#e0f2fe', color: '#0369a1', fontSize: 12 }}>
                  {produit.categorie}
                </span>
                {produit.description && (
                  <p className="text-muted small mb-0">{produit.description}</p>
                )}
              </div>
            </div>

            {/* Cartes infos */}
            {/* Stock, prix de vente, prix d'achat : trois cartes de même largeur (1/3 chacune) */}
            <div className="row g-3 mb-4">
              {/* Stock */}
              <div className="col-12 col-sm-4">
                <div className="card border-0 h-100" style={{ background: stockFaible ? '#fef2f2' : '#f0fdf4', borderRadius: 10 }}>
                  <div className="card-body p-3 text-center">
                    <div className="small mb-1" style={{ color: stockFaible ? '#991b1b' : '#166534' }}>Stock</div>
                    <div className="fw-bold fs-5" style={{ color: stockFaible ? '#dc2626' : '#16a34a' }}>
                      {afficherStockDetails(produit)}
                    </div>
                    {stockFaible && <div className="small mt-1" style={{ color: '#dc2626' }}>⚠ Faible</div>}
                  </div>
                </div>
              </div>

              {/* Prix de vente */}
              <div className="col-12 col-sm-4">
                <div className="card border-0 h-100" style={{ background: 'rgba(22,163,74,0.15)', borderRadius: 10 }}>
                  <div className="card-body p-3 text-center">
                    <div className="small mb-1" style={{ color: '#166534' }}>Prix vente</div>
                    {prixBarre(produit) > 0 && <s className="text-muted small d-block">{formatMontant(prixBarre(produit))}</s>}
                    <div className="fw-bold" style={{ color: '#00a881', fontSize: 14 }}>{formatMontant(produit.prixVente)}</div>
                  </div>
                </div>
              </div>

              {/* Prix d'achat */}
              <div className="col-12 col-sm-4">
                <div className="card border-0 h-100" style={{ background: '#f5f3ff', borderRadius: 10 }}>
                  <div className="card-body p-3 text-center">
                    <div className="small mb-1" style={{ color: '#4338ca' }}>Prix d'achat</div>
                    {prixVisible ? (
                      <div className="d-flex align-items-center justify-content-center gap-2">
                        <span className="fw-bold" style={{ color: '#6366f1', fontSize: 16 }}>
                          {formatMontant(prixAchat)}
                        </span>
                        <button className="btn btn-sm btn-link p-0" onClick={() => { setPrixVisible(false); setPrixAchat(null); }}>
                          <FontAwesomeIcon icon={faEyeSlash} className="text-muted" />
                        </button>
                      </div>
                    ) : showMdpInput ? (
                      <form onSubmit={validerMotDePasse} className="d-flex gap-2 align-items-start flex-wrap">
                        <div className="flex-grow-1">
                          <input type="password" className={`form-control form-control-sm ${erreurMdp ? 'is-invalid' : ''}`}
                            placeholder="Code de l'application..." autoComplete="one-time-code" name="code-application"
                            value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} autoFocus />
                          {erreurMdp && <div className="invalid-feedback d-block" style={{ fontSize: 11 }}>{erreurMdp}</div>}
                        </div>
                        <button type="submit" className="btn btn-sm text-white" style={{ background: '#6366f1' }} disabled={chargMdp}>
                          {chargMdp ? <FontAwesomeIcon icon={faSpinner} spin /> : 'OK'}
                        </button>
                        <button type="button" className="btn btn-sm btn-light" onClick={() => { setShowMdpInput(false); setErreurMdp(''); }}>
                          <FontAwesomeIcon icon={faTimes} />
                        </button>
                      </form>
                    ) : (
                      <div className="d-flex align-items-center justify-content-center gap-2 flex-wrap">
                        <span className="text-muted" style={{ letterSpacing: 3 }}>••••••</span>
                        <button className="btn btn-sm text-white" style={{ background: '#6366f1', fontSize: 11 }}
                          onClick={() => setShowMdpInput(true)}>
                          <FontAwesomeIcon icon={faEye} className="me-1" />Voir
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Historique des mouvements de stock */}
            <div>
              <div className="d-flex align-items-center justify-content-between mb-2">
                <div className="fw-semibold small" style={{ color: 'var(--bs-body-color)' }}>Historique des mouvements de stock</div>
                <button className="btn btn-sm btn-light d-flex align-items-center gap-1"
                  onClick={toggleHistorique}>
                  <FontAwesomeIcon icon={faHistory} style={{ fontSize: 11 }} />
                  {histoVisible ? 'Masquer' : 'Voir'}
                  <FontAwesomeIcon icon={histoVisible ? faChevronUp : faChevronDown} style={{ fontSize: 10 }} />
                </button>
              </div>
              {histoVisible && chargHisto ? (
                <div className="text-center py-3">
                  <FontAwesomeIcon icon={faSpinner} spin className="text-muted" />
                </div>
              ) : histoVisible && historique.length === 0 ? (
                <div className="text-muted small text-center py-3">Aucun mouvement enregistré</div>
              ) : histoVisible ? (() => {
                const historiqueFiltre = historique.filter(h => h.action !== 'ANNULATION');
                const historiqueAffiche = historiqueFiltre.slice(0, nbAffiches);
                const resteAAfficher = historiqueFiltre.length - historiqueAffiche.length;
                return (
                <div className="d-flex flex-column gap-2" style={{ maxHeight: 400, overflowY: 'auto' }}>
                  {historiqueAffiche
                    .map((h) => {
                      const { icon, color, label } = labelAction(h.action);
                      // Quantité affichée à partir du champ quantitePs (toujours enregistré,
                      // y compris pour les sorties automatiques liées à une facture — avant,
                      // seuls les mouvements manuels l'affichaient car ça extrayait le nombre
                      // depuis le texte "details", qui ne le contient pas pour une facture).
                      const qteAffichee = h.quantitePs != null
                        ? afficherStockDetails({ ...produit, unitePrincipale: h.uniteEntree || produit.unitePrincipale, stockEnPieces: h.quantitePs })
                        : null;
                      return (
                        <div key={h.id} className="d-flex align-items-center justify-content-between p-2 rounded"
                          style={{ background: h.annule ? 'rgba(156,163,175,0.08)' : 'var(--bs-secondary-bg)', fontSize: 12, opacity: h.annule ? 0.6 : 1 }}>
                          <div className="d-flex align-items-center gap-2 flex-wrap min-w-0">
                            <FontAwesomeIcon icon={icon} style={{ color, width: 14, flexShrink: 0 }} />
                            <span className="fw-semibold" style={{ color }}>{label}</span>
                            {h.annule && <span className="badge" style={{ background: '#f3f4f6', color: '#9ca3af', fontSize: 10 }}>annulé</span>}
                            {qteAffichee && (
                              <span className="fw-semibold" style={{ color }}>
                                {['AJOUT', 'CREATION', 'LIVRAISON_EN_ATTENTE'].includes(h.action) ? '+' : '-'}{qteAffichee}
                              </span>
                            )}
                            {h.montantVente > 0 && (
                              <span className="fw-semibold" style={{ color: '#16a34a' }}>
                                {formatMontant(h.montantVente)}
                              </span>
                            )}
                            {h.details && (
                              <span className="text-muted" style={{ cursor: 'pointer', ...(detailsOuverts.has(h.id) ? {} : { maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }) }}
                                title={detailsOuverts.has(h.id) ? '' : h.details}
                                onClick={() => setDetailsOuverts(prev => {
                                  const n = new Set(prev);
                                  n.has(h.id) ? n.delete(h.id) : n.add(h.id);
                                  return n;
                                })}>
                                · {h.details}
                              </span>
                            )}
                          </div>
                          <div className="d-flex align-items-center gap-2 flex-shrink-0 ms-2">
                            <span className="text-muted" style={{ fontSize: 11 }}>{fmtDH(h.timestamp)}</span>
                            {['AJOUT', 'REDUCTION', 'REDUCTION_STOCK'].includes(h.action) && !h.annule && (
                              <button className="btn btn-sm flex-shrink-0"
                                style={{ background: 'rgba(239,68,68,0.1)', color: '#ef4444', borderRadius: 6, padding: '2px 8px' }}
                                title="Annuler ce mouvement"
                                onClick={() => setConfirmAnnul(h)}>
                                <FontAwesomeIcon icon={faRotateLeft} style={{ fontSize: 11 }} />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  {resteAAfficher > 0 && (
                    <button type="button" className="btn btn-sm btn-light w-100"
                      onClick={() => setNbAffiches(n => n + PAR_TRANCHE)}>
                      Voir encore plus
                    </button>
                  )}
                </div>
                );
              })() : null}
            </div>
          </div>
        </div>
      </div>

      {confirmAnnul && (
        <ModalConfirmation
          message={/^Transf(éré à la boutique|ert depuis magasin)/.test(confirmAnnul.details || '')
            ? `Annuler ce transfert ? Il sera annulé des deux côtés : le stock ${confirmAnnul.action === 'AJOUT' ? 'retourne au magasin' : 'revient au magasin et quitte la boutique'}.`
            : `Annuler cette ${confirmAnnul.action === 'AJOUT' ? 'entrée' : 'sortie'} de stock ? Le stock sera recalculé en conséquence.`}
          onConfirmer={annuler}
          chargement={annulCharg}
          onAnnuler={() => setConfirmAnnul(null)}
        />
      )}
    </div>
  );
};

export default ModalDetailProduit;
