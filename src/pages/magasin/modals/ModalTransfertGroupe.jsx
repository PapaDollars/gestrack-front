// Modal : transfert groupé magasin → boutique, ou vers un autre dépôt (plusieurs dépôts : plan A.3)
import React, { useEffect, useState, useRef } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faSpinner, faSearch, faTimes, faExchangeAlt, faCheck, faBoxOpen, faClockRotateLeft, faStore, faWarehouse, faCircleCheck, faArrowRight } from '@fortawesome/free-solid-svg-icons';
import { magasinAPI } from '@/services/api';
import { afficherStockDetails, sousUnites, psParUnite } from '@/services/unites';
import { toast } from 'react-toastify';
import SuggestionProduit from '@/components/produits/SuggestionProduit';
import { useParametres } from '@/context/ParametresContext';
import { imageOptimisee } from '@/utils/images';
import ListeTransferts from '@/pages/magasin/components/ListeTransferts';

// ── Modal de transfert groupé magasin → boutique ────────────────────────────────────────
// Même principe que l'ajout de produits à une facture : une recherche en haut (suggestions
// qui se ferment dès qu'on choisit), et les produits choisis listés séparément en dessous,
// entièrement visibles d'un coup pour vérifier/ajuster avant de confirmer — pas besoin de
// re-rechercher chaque produit déjà ajouté pour le retrouver.
// destinationsDepots : autres dépôts possibles [{ cle: 'principal' | id, nom }] — vide = vers la
// boutique seulement (comportement d'origine)
// historique : { depot, nomLieu, avecDepots } — onglet « Historique » (voir ListeTransferts)
// nomSource : dépôt d'où partent les produits (null en vue « Tous les dépôts »)

// Une destination possible : carte cliquable (la boutique ou un dépôt), cochée quand choisie
// compacte : beaucoup de destinations (plus de 4) → cartes plus basses, sans sous-titre
const CarteDestination = ({ actif, icone, nom, detail, compacte, onClick }) => (
  <button type="button" role="radio" aria-checked={actif} onClick={onClick} title={nom}
    className="btn text-start d-flex align-items-center gap-2 position-relative"
    style={{
      width: '100%', minWidth: 0, padding: compacte ? '7px 22px 7px 10px' : '10px 22px 10px 12px', borderRadius: 12,
      border: `2px solid ${actif ? '#00a881' : 'var(--bs-border-color)'}`,
      background: actif ? 'rgba(0,168,129,0.08)' : 'var(--bs-body-bg)',
      boxShadow: actif ? '0 4px 12px rgba(0,168,129,0.18)' : 'none',
      transition: 'border-color 0.15s, background 0.15s',
    }}>
    <span className="d-flex align-items-center justify-content-center flex-shrink-0"
      style={{ width: compacte ? 28 : 34, height: compacte ? 28 : 34, borderRadius: 9, background: actif ? '#00a881' : 'var(--bs-tertiary-bg)', color: actif ? '#fff' : 'var(--bs-secondary-color)' }}>
      <FontAwesomeIcon icon={icone} />
    </span>
    <span style={{ minWidth: 0, lineHeight: 1.2 }}>
      {/* Nom long (« Entrepôt Bassa zone industrielle ») : sur 2 lignes au plus, en entier au survol */}
      <span className="fw-semibold" style={{
        color: 'var(--bs-body-color)', fontSize: 14, overflowWrap: 'anywhere',
        display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
      }}>{nom}</span>
      {!compacte && <span className="d-block text-muted text-truncate" style={{ fontSize: 11.5 }}>{detail}</span>}
    </span>
    {actif && <FontAwesomeIcon icon={faCircleCheck} className="position-absolute" style={{ top: 6, right: 7, color: '#00a881', fontSize: 13 }} />}
  </button>
);

const ModalTransfertGroupe = ({ produits, produitsBoutique, destinationsDepots = [], historique, nomSource = null, onFermer, onSucces }) => {
  const [onglet, setOnglet] = useState('transferer'); // 'transferer' | 'historique'
  const [destination, setDestination] = useState('boutique');
  const nomDestination = destination === 'boutique' ? 'la boutique' : (destinationsDepots.find(d => d.cle === destination)?.nom || 'le dépôt');
  const { formatMontant } = useParametres();
  const [recherche, setRecherche] = useState('');
  const [dropOuvert, setDropOuvert] = useState(false);
  const refRecherche = useRef(null);
  const [panier, setPanier]       = useState([]); // [{produitId, nom, produit, quantite, unite, uniteOptions, maxUnites, produitBoutiqueId, creerBoutique, cibleLabel}]
  const [envoi, setEnvoi]         = useState(false);
  const [resultats, setResultats] = useState(null); // [{produitId, nom, success, message}]

  useEffect(() => {
    const h = (e) => { if (refRecherche.current && !refRecherche.current.contains(e.target)) setDropOuvert(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const t = recherche.trim().toLowerCase();
  const suggestions = (t ? produits.filter(p => p.nom?.toLowerCase().includes(t) || p.categorie?.toLowerCase().includes(t)) : produits)
    .filter(p => !panier.find(l => l.produitId === p.id)) // déjà dans le panier → plus dans les suggestions
    .slice(0, 20);

  const resoudreCible = (p) => {
    const dejaLie = p.produitLieId
      ? produitsBoutique.find(b => b.id === p.produitLieId)
      : produitsBoutique.find(b => (b.nom || '').trim().toLowerCase() === (p.nom || '').trim().toLowerCase());
    return {
      produitBoutiqueId: dejaLie?.id || null,
      creerBoutique: !dejaLie,
      cibleLabel: dejaLie ? `→ lié à "${dejaLie.nom}" en boutique` : '→ sera créé en boutique',
    };
  };

  const ajouter = (p) => {
    const unite = p.unitePrincipale || p.unite || 'ps';
    const maxUnites = Math.floor((p.stockEnPieces ?? 0) / psParUnite(unite, p));
    setPanier(prev => [
      { produitId: p.id, nom: p.nom, produit: p, unite, uniteOptions: sousUnites(unite), maxUnites, quantite: '', ...resoudreCible(p) },
      ...prev,
    ]);
    setRecherche('');
    setDropOuvert(false);
  };

  const majQuantite = (produitId, val) => {
    setPanier(prev => prev.map(l => l.produitId === produitId
      ? { ...l, quantite: val === '' ? '' : Math.max(0, Math.min(l.maxUnites, parseInt(val) || 0)) }
      : l));
  };

  // Changer d'unité change le maximum disponible — la quantité déjà saisie est gardée telle
  // quelle (ex. « 2 » reste « 2 » en passant de ps à dz), seulement ramenée au nouveau maximum
  // si elle le dépasse.
  const majUnite = (produitId, nouvelleUnite) => {
    setPanier(prev => prev.map(l => {
      if (l.produitId !== produitId) return l;
      const maxUnites = Math.floor((l.produit.stockEnPieces ?? 0) / psParUnite(nouvelleUnite, l.produit));
      const quantite = l.quantite === '' ? '' : Math.min(l.quantite, maxUnites);
      return { ...l, unite: nouvelleUnite, maxUnites, quantite };
    }));
  };

  const retirer = (produitId) => setPanier(prev => prev.filter(l => l.produitId !== produitId));

  const confirmerTransfert = async () => {
    if (panier.length === 0) { toast.error('Ajoutez au moins un produit'); return; }
    const incompletes = panier.filter(l => !(parseInt(l.quantite) > 0));
    if (incompletes.length > 0) {
      toast.error(`Indiquez une quantité pour : ${incompletes.map(l => l.nom).join(', ')}`);
      return;
    }
    setEnvoi(true);
    try {
      const { data } = destination === 'boutique'
        ? await magasinAPI.transfertGroupe(panier.map(l => ({
          produitId: l.produitId, quantite: l.quantite, unite: l.unite,
          produitBoutiqueId: l.produitBoutiqueId, creerBoutique: l.creerBoutique,
        })))
        : await magasinAPI.transfertDepot({
          depotId: destination === 'principal' ? null : destination,
          transferts: panier.map(l => ({ produitId: l.produitId, quantite: l.quantite, unite: l.unite })),
        });
      const reussis = (data.resultats || []).filter(r => r.success).length;
      const echoues = (data.resultats || []).length - reussis;
      if (reussis > 0) toast.success(`${reussis} produit(s) transféré(s) vers ${nomDestination}`);
      if (echoues > 0) {
        setResultats(data.resultats);
        setPanier(prev => prev.filter(l => data.resultats.find(r => r.produitId === l.produitId && !r.success)));
      } else {
        onSucces();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erreur lors du transfert');
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <div className="modal d-block" style={{ background: 'rgba(0,0,0,0.5)', zIndex: 1055 }}>
      <div className="modal-dialog modal-lg modal-fullscreen-sm-down modal-dialog-scrollable">
        <div className="modal-content border-0" style={{ borderRadius: 16, background: 'var(--bs-body-bg)' }}>
          <div className="modal-header border-0 px-4 pt-4 pb-2">
            <h5 className="fw-bold mb-0" style={{ color: 'var(--bs-body-color)' }}>
              <FontAwesomeIcon icon={faExchangeAlt} className="me-2" style={{ color: '#00d4aa' }} />
              {destinationsDepots.length > 0 ? 'Transférer' : 'Transférer à la boutique'}
            </h5>
            <button className="btn btn-light btn-sm rounded-circle ms-auto" onClick={onFermer}>
              <FontAwesomeIcon icon={faTimes} />
            </button>
          </div>

          {/* Onglets : faire un transfert / voir les transferts passés */}
          {historique && (
            // Vrais onglets (soulignés), pour ne pas les confondre avec les filtres de l'historique
            <div className="mx-4 d-flex gap-3" style={{ borderBottom: '1px solid var(--bs-border-color)' }}>
              {[['transferer', 'Nouveau transfert', faExchangeAlt], ['historique', 'Historique', faClockRotateLeft]].map(([cle, libelle, icone]) => (
                <button key={cle} type="button" className="btn rounded-0 px-1 py-2 d-flex align-items-center gap-2"
                  style={{
                    marginBottom: -1,
                    borderBottom: `3px solid ${onglet === cle ? '#00d4aa' : 'transparent'}`,
                    color: onglet === cle ? 'var(--bs-body-color)' : 'var(--bs-secondary-color)',
                    fontWeight: onglet === cle ? 600 : 400,
                  }}
                  onClick={() => setOnglet(cle)}>
                  <FontAwesomeIcon icon={icone} style={{ color: onglet === cle ? '#00d4aa' : undefined }} /> {libelle}
                </button>
              ))}
            </div>
          )}

          <div className="modal-body px-4 pt-0 d-flex flex-column gap-3" style={{ minHeight: '50vh' }}>
            {onglet === 'historique' ? (
              <div className="pt-2"><ListeTransferts {...historique} /></div>
            ) : (<>
            {/* Destination : défile avec la liste (seule la recherche reste fixée en haut) */}
            {destinationsDepots.length > 0 && (
              <div className="pt-3">
                <div className="d-flex align-items-center flex-wrap gap-2 mb-2 small">
                  <span className="fw-semibold" style={{ color: 'var(--bs-body-color)' }}>Vers où ?</span>
                  {nomSource && (
                    <span className="text-muted">
                      Depuis <strong>{nomSource}</strong>
                      <FontAwesomeIcon icon={faArrowRight} className="mx-1" style={{ fontSize: 10 }} />
                      <strong style={{ color: '#00a881' }}>{nomDestination}</strong>
                    </span>
                  )}
                </div>
                {/* Grille : 2 colonnes sur téléphone, autant que la place le permet sur ordinateur */}
                <div role="radiogroup" aria-label="Destination du transfert"
                  style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 8 }}>
                  {[{ cle: 'boutique', nom: 'La boutique', detail: 'Pour la vente', icone: faStore },
                    ...destinationsDepots.map(d => ({ cle: d.cle, nom: d.nom, detail: 'Dépôt', icone: faWarehouse }))]
                    .map(d => (
                      <CarteDestination key={d.cle} actif={destination === d.cle} icone={d.icone} nom={d.nom} detail={d.detail}
                          compacte={destinationsDepots.length >= 4}
                        onClick={() => { setDestination(d.cle); setResultats(null); }} />
                    ))}
                </div>
              </div>
            )}
            {/* Recherche fixée en haut pendant que la liste défile — suggestions qui se ferment dès qu'on choisit un produit */}
            <div ref={refRecherche} className="pt-3 pb-1"
              style={{ position: 'sticky', top: 0, zIndex: 10, background: 'var(--bs-body-bg)' }}>
              <div className="input-group">
                <span className="input-group-text bg-body-secondary border-end-0">
                  <FontAwesomeIcon icon={faSearch} className="text-muted" />
                </span>
                <input type="text" className="form-control border-start-0" autoFocus
                  placeholder="Rechercher un produit du magasin..."
                  value={recherche}
                  onChange={e => { setRecherche(e.target.value); setDropOuvert(true); }}
                  onFocus={() => setDropOuvert(true)} />
              </div>
              {dropOuvert && suggestions.length > 0 && (
                <div className="rounded-2 border mt-1"
                  style={{ position: 'absolute', zIndex: 5, width: '100%', maxHeight: 260, overflowY: 'auto', background: 'var(--bs-body-bg)' }}>
                  {suggestions.map(p => (
                    <SuggestionProduit key={p.id} produit={p} detail={afficherStockDetails(p)}
                      prix={p.prixVente > 0 ? formatMontant(p.prixVente) : null}
                      onChoisir={() => ajouter(p)} />
                  ))}
                </div>
              )}
            </div>

            {/* Produits choisis — tous visibles d'un coup pour vérifier avant de confirmer */}
            {panier.length > 0 ? (
              <div>
                <div className="small fw-bold text-muted text-uppercase mb-2" style={{ letterSpacing: 1 }}>
                  Produits sélectionnés ({panier.length})
                </div>
                <div className="d-flex flex-column gap-2">
                  {panier.map(l => {
                    const erreur = resultats?.find(r => r.produitId === l.produitId && !r.success);
                    return (
                      <div key={l.produitId} className="p-3 rounded-3 d-flex align-items-center gap-3 flex-wrap"
                        style={{ background: erreur ? 'rgba(239,68,68,0.08)' : 'var(--bs-secondary-bg)' }}>
                        {/* Photo + nom gardés ensemble (les champs passent dessous sur mobile) */}
                        <div className="d-flex align-items-center gap-3 flex-grow-1 min-w-0">
                          {l.produit?.image
                            ? <img src={imageOptimisee(l.produit.image, 120)} alt="" loading="lazy"
                                className="rounded-2 flex-shrink-0"
                                style={{ width: 48, height: 48, objectFit: 'cover', background: '#f8fafc' }} />
                            : <div className="rounded-2 flex-shrink-0 d-flex align-items-center justify-content-center"
                                style={{ width: 48, height: 48, background: 'var(--bs-body-bg)' }}>
                                <FontAwesomeIcon icon={faBoxOpen} className="text-muted" />
                              </div>}
                          <div className="flex-grow-1 min-w-0">
                            <div className="d-flex align-items-baseline gap-2 min-w-0">
                              <span className="fw-semibold text-truncate" style={{ color: 'var(--bs-body-color)' }}>{l.nom}</span>
                              {l.produit?.prixVente > 0 && (
                                <span className="fw-bold flex-shrink-0" style={{ color: '#00a881', fontSize: 'var(--txt-sm)' }}>{formatMontant(l.produit.prixVente)}</span>
                              )}
                            </div>
                            <div className="small text-muted">{destination === 'boutique' ? l.cibleLabel : `→ vers ${nomDestination}`}</div>
                            {erreur && <div className="small" style={{ color: '#ef4444' }}>{erreur.message}</div>}
                          </div>
                        </div>
                        <div className="d-flex align-items-center gap-2">
                          <input type="number" inputMode="numeric" min="0" max={l.maxUnites} className="form-control form-control-sm text-center"
                            placeholder="0" style={{ width: 70 }}
                            value={l.quantite} onChange={e => majQuantite(l.produitId, e.target.value)} />
                          <select className="form-select form-select-sm" style={{ width: 90 }}
                            value={l.unite} onChange={e => majUnite(l.produitId, e.target.value)}>
                            {l.uniteOptions.map(u => <option key={u} value={u}>{u}</option>)}
                          </select>
                          <span className="small text-muted text-nowrap">/ {l.maxUnites} dispo</span>
                        </div>
                        <button className="btn btn-sm flex-shrink-0"
                          style={{ background: 'rgba(239,68,68,0.12)', color: '#ef4444', borderRadius: 8 }}
                          onClick={() => retirer(l.produitId)}>
                          <FontAwesomeIcon icon={faTimes} style={{ fontSize: 'var(--txt-sm)' }} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <p className="text-muted text-center py-4 mb-0">Recherchez un produit ci-dessus pour l'ajouter au transfert.</p>
            )}
            </>)}
          </div>

          <div className="modal-footer border-0 px-4 pb-4">
            <button className="btn" style={{ color: 'var(--bs-body-color)' }} onClick={onFermer}>Fermer</button>
            {onglet === 'transferer' && <button className="btn text-white d-flex align-items-center gap-2"
              style={{ background: '#00d4aa', borderRadius: 10 }}
              disabled={envoi || panier.length === 0}
              onClick={confirmerTransfert}>
              {envoi ? <FontAwesomeIcon icon={faSpinner} spin /> : <FontAwesomeIcon icon={faCheck} />}
              Confirmer le transfert {panier.length > 0 && `(${panier.length})`}
            </button>}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ModalTransfertGroupe;
