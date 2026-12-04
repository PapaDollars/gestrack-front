// Page de gestion des produits avec prix d'achat masqué par mot de passe
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams, useNavigate, useOutletContext } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faPlus, faEye, faEyeSlash,
  faStore, faSpinner, faSearch, faClipboardList, faTags,
  faThumbtack, faGripVertical, faTimes, faFilter,
} from '@fortawesome/free-solid-svg-icons';
import useDragAndPin from '@/hooks/useDragAndPin';
import useIsMobile from '@/hooks/useIsMobile';
import { produitsAPI, magasinAPI, invalidateCache, estMisEnAttente } from '@/services/api';
import ModalProduitExistant from '@/pages/boutique/modals/ModalProduitExistant';
import {
  afficherStockDetails, statutStock, STATUT_STOCK, passeFiltreStock,
  trierRuptureEnFond, classeBadgeStock,
} from '@/services/unites';
import { useParametres } from '@/context/ParametresContext';
import { toast } from 'react-toastify';
import ModalProduit from '@/pages/boutique/modals/ModalProduit';
import ModalStock from '@/pages/boutique/modals/ModalStock';
import ModalMotDePasse from '@/pages/boutique/modals/ModalMotDePasse';
import ModalDetailProduit from '@/pages/boutique/modals/ModalDetailProduit';
import ModalConfirmation from '@/components/common/ModalConfirmation';
import AutocompleteFiltre from '@/components/common/AutocompleteFiltre';
import BarreRechercheCollante, { STYLE_CARTE_SOUS_BARRE } from '@/components/common/BarreRechercheCollante';
import { imageProduitParDefaut } from '@/utils/imageParDefaut'; // produit sans photo : nom de l'entreprise (forfait payant) ou GesTrack
import { categoriesAvecSoldes, dansCategorie, styleCategorie, iconeCategorie } from '@/utils/soldes';
import BadgesProduit from '@/components/produits/BadgesProduit';
import { prixBarre } from '@/utils/promotions';
import { faClipboardCheck } from '@fortawesome/free-solid-svg-icons';
import useInventaireEnCours from '@/hooks/useInventaireEnCours';
import ModalLancerInventaire from '@/pages/inventaire/modals/ModalLancerInventaire';
import BandeauInventaire from '@/pages/inventaire/components/BandeauInventaire';
import BadgeInventaire, { styleCarteInventaire } from '@/pages/inventaire/components/BadgeInventaire';
import { ROUTES } from '@/utils/url/frontend';
import { estModeLimite, moduleExclu, demanderPassagePro } from '@/utils/acces';
import ModalPromotions from '@/pages/boutique/modals/ModalPromotions';

const Produits = () => {
  const isMobile = useIsMobile();
  const { formatMontant } = useParametres();
  const [searchParams, setSearchParams] = useSearchParams();
  const { appliquerOrdre, epingles, epingler, dragSur, onDragStart, onDragOver, onDragLeave, onDrop, onDragEnd } = useDragAndPin('produits');
  const [produits, setProduits] = useState([]);
  // Inventaire (versions Pro) : session en cours de ce lieu, bouton et fenêtre de lancement
  const { acces } = useOutletContext() || {};
  const navigateInventaire = useNavigate();
  const inventaire = useInventaireEnCours('boutique', acces);
  const [modalInventaire, setModalInventaire] = useState(false);
  const ouvrirInventaire = () => {
    if (estModeLimite(acces)) { demanderPassagePro(); return; }
    if (inventaire) navigateInventaire(ROUTES.inventaire('boutique'));
    else setModalInventaire(true);
  };
  const [filtres, setFiltres] = useState([]);
  const [recherche, setRecherche] = useState('');
  const [filtreCategorie, setFiltreCategorie] = useState('');
  const [filtreStock, setFiltreStock] = useState('');
  const [recherchePrix, setRecherchePrix] = useState('');
  const [chargement, setChargement] = useState(true);
  const [prixAchatAutorises, setPrixAchatAutorises] = useState({});
  const [prixAchatData, setPrixAchatData] = useState({});
  const [modalProduit, setModalProduit] = useState(false);
  const [produitEdite, setProduitEdite] = useState(null);
  const [modalStock, setModalStock] = useState(null);
  const [modalMdp, setModalMdp] = useState(null);
  const [confirmSuppr, setConfirmSuppr] = useState(null);
  const [idEnSuppression, setIdEnSuppression] = useState(null);
  const [modalDetail, setModalDetail] = useState(null);
  const [produitsMagasin, setProduitsMagasin] = useState([]);
  // Magasin à plusieurs dépôts (plan A.3) : un même produit existe une fois par dépôt — pour
  // l'import en boutique, une seule fois (la version du Dépôt principal en priorité)
  const produitsMagasinUniques = useMemo(() => {
    const parNom = new Map();
    [...produitsMagasin].sort((a, b) => (a.depotId ? 1 : 0) - (b.depotId ? 1 : 0)).forEach((p) => {
      const cle = (p.nom || '').trim().toLowerCase();
      if (!parNom.has(cle)) parNom.set(cle, p);
    });
    return [...parNom.values()];
  }, [produitsMagasin]);
  const [modalExistant, setModalExistant] = useState(false);
  const [modalPromotions, setModalPromotions] = useState(false);

  // Zone qui défile et position gardée pendant un rechargement de la liste
  const zoneRef = useRef(null);
  const carteFiltresRef = useRef(null); // mobile : bouton « Filtres » qui y ramène
  const positionAvantRechargement = useRef(null);

  const chargerProduits = async () => {
    try {
      let [boutiqueRes, magasinRes] = await Promise.all([
        produitsAPI.getAll(),
        magasinAPI.getAll(),
      ]);
      // Une panne réseau transitoire (fréquente en prod juste après un upload d'image) peut
      // avoir fait retomber la réponse sur le cache local périmé — on retente une fois pour
      // éviter d'afficher une liste obsolète (ex: produit tout juste créé manquant).
      if (boutiqueRes.fromCache || magasinRes.fromCache) {
        invalidateCache('produits', 'magasin');
        [boutiqueRes, magasinRes] = await Promise.all([
          produitsAPI.getAll(),
          magasinAPI.getAll(),
        ]);
      }
      // Position notée juste avant la mise à jour, remise en place après (voir plus bas)
      if (zoneRef.current) positionAvantRechargement.current = zoneRef.current.scrollTop;
      setProduits(boutiqueRes.data);
      // Liste affichée recalculée par l'effet des filtres (sans passer par la liste complète)
      setProduitsMagasin(magasinRes.data);
      // Le modal "Détails" garde sa propre copie du produit — sans ça, annuler un
      // mouvement de stock rafraîchit bien la liste derrière, mais le modal continue
      // d'afficher l'ancien stock tant qu'il reste ouvert.
      setModalDetail(d => d ? (boutiqueRes.data.find(p => p.id === d.id) || d) : d);
    } catch {
      toast.error('Erreur lors du chargement des produits');
    } finally {
      setChargement(false);
    }
  };

  useEffect(() => { chargerProduits(); }, []);

  useEffect(() => {
    window.addEventListener('gestrack:stock-updated', chargerProduits);
    return () => window.removeEventListener('gestrack:stock-updated', chargerProduits);
  }, []);

  // Ouverture directe d'un produit depuis un lien externe (ex: bouton "Réserver" d'un
  // message reçu du catalogue public) — attend que la liste soit chargée pour le retrouver,
  // puis nettoie le paramètre de l'URL pour ne pas rouvrir le modal à chaque rechargement.
  useEffect(() => {
    const id = searchParams.get('produit');
    if (!id || produits.length === 0) return;
    const p = produits.find(x => x.id === id);
    if (p) setModalDetail(p);
    else toast.error('Ce produit est introuvable (peut-être supprimé)');
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      next.delete('produit');
      return next;
    }, { replace: true });
  }, [produits, searchParams]); // eslint-disable-line

  // Catégories uniques pour le filtre
  const categories = categoriesAvecSoldes([...new Set(produits.map(p => p.categorie).filter(Boolean))].sort(), produits);


  // Avant l'affichage (useLayoutEffect) : après un rechargement, la liste ne passe jamais par un
  // état intermédiaire (vide ou non filtrée) qui ferait sauter la page
  useLayoutEffect(() => {
    let res = produits;
    if (recherche) {
      const t = recherche.toLowerCase();
      res = res.filter(p =>
        p.nom?.toLowerCase().includes(t) ||
        p.categorie?.toLowerCase().includes(t)
      );
    }
    if (filtreCategorie) {
      res = res.filter(p => dansCategorie(p, filtreCategorie));
    }
    // Recherche par prix : on compare les chiffres saisis à ceux du prix de vente
    // (« 1500 » trouve 1 500, « 15 » trouve aussi 15 000, 1 500…), espaces/séparateurs ignorés.
    const chiffresPrix = recherchePrix.replace(/\D/g, '');
    if (chiffresPrix) {
      res = res.filter(p => String(Math.round(p.prixVente || 0)).includes(chiffresPrix));
    }
    if (filtreStock) {
      res = res.filter(p => passeFiltreStock(p, filtreStock));
    }
    setFiltres(res);
  }, [recherche, filtreCategorie, filtreStock, recherchePrix, produits]);

  // Après un rechargement (action sur un produit) : la liste revient exactement à la position
  // d'avant, avant même l'affichage — on reste au niveau du produit modifié
  useLayoutEffect(() => {
    if (positionAvantRechargement.current === null || !zoneRef.current) return;
    zoneRef.current.scrollTop = positionAvantRechargement.current;
    positionAvantRechargement.current = null;
  }, [filtres]);

  // Demander le mot de passe pour voir le prix d'achat
  const demanderPrixAchat = (produit) => {
    setModalMdp(produit);
  };

  // Après vérification du mot de passe, charger le prix d'achat
  const onMdpValide = async (produit) => {
    try {
      const { data } = await produitsAPI.getPrixAchat(produit.id);
      setPrixAchatAutorises(prev => ({ ...prev, [produit.id]: true }));
      setPrixAchatData(prev => ({ ...prev, [produit.id]: data.prixAchat }));
    } catch {
      toast.error('Erreur lors du chargement du prix d\'achat');
    }
    setModalMdp(null);
  };

  const masquerPrixAchat = (produitId) => {
    setPrixAchatAutorises(prev => ({ ...prev, [produitId]: false }));
  };

  const supprimerProduit = async (id) => {
    setIdEnSuppression(id);
    try {
      const reponse = await produitsAPI.delete(id);
      if (estMisEnAttente(reponse)) return; // pas encore enregistré côté serveur, on laisse la modale ouverte
      toast.success('Produit supprimé');
      chargerProduits();
      setConfirmSuppr(null);
    } catch {
      toast.error('Erreur lors de la suppression');
    } finally {
      setIdEnSuppression(null);
    }
  };

  const ordonnerListe = (items) => {
    const ordered = appliquerOrdre(items);
    const epingle = ordered.filter(i => epingles.has(i.id));
    // Les produits non épinglés suivent l'ordre alphabétique plutôt que l'ordre
    // de glisser-déposer, qui n'a de sens que pour la sélection manuelle des épinglés.
    const libre = ordered.filter(i => !epingles.has(i.id))
      .sort((a, b) => (a.nom || '').localeCompare(b.nom || '', 'fr', { sensitivity: 'base' }));
    return [...trierRuptureEnFond(epingle), ...trierRuptureEnFond(libre)];
  };
  const ordonnes = ordonnerListe(filtres);

  const champRecherche = (
    <div className="input-group">
      <span className="input-group-text bg-body-secondary border-end-0">
        <FontAwesomeIcon icon={faSearch} className="text-muted" />
      </span>
      <input type="text" className="form-control border-start-0"
        placeholder="Rechercher un produit..."
        value={recherche} onChange={(e) => setRecherche(e.target.value)} />
      {recherche && (
        <button type="button" className="btn btn-light border" onClick={() => setRecherche('')}>
          <FontAwesomeIcon icon={faTimes} style={{ fontSize: 'var(--txt-sm)' }} />
        </button>
      )}
    </div>
  );
  // Filtres actifs hors recherche : chiffre du bouton « Filtres » (mobile)
  const nbFiltresActifs = (filtreCategorie ? 1 : 0) + (filtreStock ? 1 : 0) + (recherchePrix ? 1 : 0);

  const filtresJSX = (
    <div className={`card border-0 shadow-sm ${isMobile ? 'mb-3' : 'mb-0'}`} style={isMobile ? STYLE_CARTE_SOUS_BARRE : { borderRadius: 14 }}>
      {/* Mobile : suite de la barre de recherche collée (même carte, sans coupure) */}
        <div className={`card-body ${isMobile ? 'px-3 pb-3 pt-1' : 'p-3'}`}>
        <div className="row g-2 align-items-center">
          {/* Recherche (mobile : sortie de la carte, collée en haut — voir BarreRechercheCollante) */}
          {!isMobile && <div className="col-12 col-md-3">{champRecherche}</div>}

          {/* Catégorie */}
          <div className="col-6 col-md-2">
            <AutocompleteFiltre options={categories} value={filtreCategorie}
              onChange={setFiltreCategorie} placeholder="Catégories" styleOption={styleCategorie} iconeOption={iconeCategorie} />
          </div>

          {/* Stock */}
          <div className="col-6 col-md-2">
            <div className="input-group">
              <select className="form-select"
                value={filtreStock} onChange={(e) => setFiltreStock(e.target.value)}>
                <option value="">Tous stocks</option>
                <option value="rupture">Rupture (0)</option>
                <option value="faible">Stock faible (1-9)</option>
                <option value="stock">En stock (≥10)</option>
              </select>
              {filtreStock && (
                <button type="button" className="btn btn-light border" onClick={() => setFiltreStock('')}>
                  <FontAwesomeIcon icon={faTimes} style={{ fontSize: 'var(--txt-sm)' }} />
                </button>
              )}
            </div>
          </div>

          {/* Recherche par prix */}
          <div className="col-12 col-md-3">
            <div className="input-group">
              <span className="input-group-text bg-body-secondary border-end-0">
                <FontAwesomeIcon icon={faSearch} className="text-muted" />
              </span>
              <input type="text" inputMode="numeric" className="form-control border-start-0"
                placeholder="Recherche par prix..."
                value={recherchePrix} onChange={(e) => setRecherchePrix(e.target.value)} />
              {recherchePrix && (
                <button type="button" className="btn btn-light border" onClick={() => setRecherchePrix('')}>
                  <FontAwesomeIcon icon={faTimes} style={{ fontSize: 'var(--txt-sm)' }} />
                </button>
              )}
            </div>
          </div>

          {/* Bouton reset */}
          {(recherche || filtreCategorie || filtreStock || recherchePrix) && (
            <div className="col-auto">
              <button className="btn btn-sm d-flex align-items-center gap-1"
                style={{ background: 'rgba(239,68,68,0.12)', color: '#ef4444' }}
                onClick={() => { setRecherche(''); setFiltreCategorie(''); setFiltreStock(''); setRecherchePrix(''); }}>
                <FontAwesomeIcon icon={faFilter} style={{ fontSize: 'var(--txt-sm)' }} /> Réinitialiser
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%', overflow:'hidden' }}>

      {/* ── Titre — toujours fixe ── */}
      <div style={{ flexShrink: 0 }}>
      <div className="d-flex align-items-center justify-content-between mb-2 mb-md-3 flex-wrap gap-3">
        <div className="me-auto" style={{ flex: '1 1 0', minWidth: 0 }}>
          <h4 className="fw-bold mb-1" style={{ color: 'var(--bs-body-color)' }}>Boutique</h4>
          <p className="text-muted small mb-0">
            {filtres.length === produits.length
              ? `${produits.length} produit(s)`
              : `${filtres.length} produit(s) sur ${produits.length}`}
          </p>
        </div>
        {/* Mobile : titre + bouton principal sur la même ligne, les autres boutons en dessous */}
        {/* Mobile : les trois boutons sur une ligne, même largeur (libellés courts) */}
        <div className="col-12 col-md-auto order-2 order-md-1 d-flex gap-2 justify-content-md-end">
          <button className="btn d-flex align-items-center justify-content-center gap-2 flex-fill flex-md-grow-0 text-nowrap px-2 px-md-3"
            style={{ borderRadius: 10, background: '#fef3c7', color: '#b45309' }}
            onClick={() => setModalPromotions(true)}>
            <FontAwesomeIcon icon={faTags} /> Promotions
          </button>
          <button className="btn d-flex align-items-center justify-content-center gap-2 flex-fill flex-md-grow-0 text-nowrap px-2 px-md-3"
            style={{ borderRadius: 10, background: '#e0e7ff', color: '#3730a3' }}
            onClick={ouvrirInventaire}>
            <FontAwesomeIcon icon={faClipboardCheck} /> {inventaire && !isMobile ? 'Inventaire en cours' : 'Inventaire'}
          </button>
          <button className="btn d-flex align-items-center justify-content-center gap-2 flex-fill flex-md-grow-0 text-nowrap px-2 px-md-3"
            style={{ borderRadius: 10, background: '#dbeafe', color: '#1d4ed8' }}
            onClick={() => setModalExistant(true)}>
            <FontAwesomeIcon icon={faClipboardList} /> {isMobile ? 'Importer' : 'Importer produit'}
          </button>
        </div>
        <button className="btn text-white d-flex align-items-center gap-2 order-1 order-md-2 flex-shrink-0" style={{ background: '#00d4aa', borderRadius: 10 }}
            onClick={() => { setProduitEdite(null); setModalProduit(true); }}>
            <FontAwesomeIcon icon={faPlus} /> Nouveau produit
          </button>
      </div>
      </div>{/* fin titre */}

      {/* Inventaire en cours : progression et accès au comptage */}
      {inventaire && <BandeauInventaire session={inventaire} produits={produits} lieu='boutique' />}

      {/* ── Filtres — fixe desktop, dans le scroll mobile ── */}
      {/* Grand écran : la liste commence juste sous la carte des filtres (pas de marge entre les deux),
          pour que les produits disparaissent net sous la carte en défilant ; l'espace est dans la zone */}
      {!isMobile && (
        <div style={{ flexShrink: 0 }}>
          {filtresJSX}
        </div>
      )}

      {/* ── Zone scrollable ── */}
      {/* overflowAnchor 'none' : après une action, la vue reste où elle était. Sans ça, Chrome
          « suit » la carte du produit modifié — jusqu'en bas s'il passe en rupture (rangé en fin de liste). */}
      <div ref={zoneRef} style={{ flex:1, overflowY:'auto', overflowX:'hidden', minHeight:0, paddingTop: isMobile ? 0 : '0.75rem', overflowAnchor:'none' }}>
      {isMobile && (<>
        <BarreRechercheCollante nbFiltresActifs={nbFiltresActifs} zoneRef={zoneRef} cibleRef={carteFiltresRef}>
          {champRecherche}
        </BarreRechercheCollante>
        <div ref={carteFiltresRef} style={{ marginBottom: '0.75rem' }}>
          {filtresJSX}
        </div>
      </>)}
      {/* Grille produits */}
      {chargement ? (
        <div className="text-center py-5"><FontAwesomeIcon icon={faSpinner} spin size="2x" style={{ color: '#00d4aa' }} /></div>
      ) : filtres.length === 0 ? (
        <div className="text-center py-5 text-muted">
          <FontAwesomeIcon icon={faStore} size="3x" className="mb-3 d-block" />
          Aucun produit enregistré
        </div>
      ) : (
        <>
        <div className="row g-3">
          {ordonnes.map((produit) => {
            const prixVisible  = prixAchatAutorises[produit.id];
            const statut       = statutStock(produit);
            const estEpingle   = epingles.has(produit.id);
            const estCible     = dragSur === produit.id;

            return (
              <div
                key={produit.id}
                className="col-12 col-sm-4 col-xl-2"
                draggable
                onDragStart={(e) => onDragStart(e, produit.id)}
                onDragOver={(e)  => onDragOver(e, produit.id)}
                onDragLeave={onDragLeave}
                onDrop={(e)      => onDrop(e, produit.id, ordonnes)}
                onDragEnd={onDragEnd}
                style={{ cursor: 'grab', opacity: dragSur && !estCible && dragSur !== produit.id ? 0.5 : 1 }}
              >
                <div className="card border-0 shadow-sm h-100" style={{
                  borderRadius: 14,
                  border: estCible ? '2px solid #00d4aa' : '2px solid transparent',
                  transition: 'border 0.15s',
                  // Inventaire en cours : produits pas encore comptés estompés
                  ...styleCarteInventaire(inventaire, produit),
                }}>
                  {/* Image produit + grip + pin superposés */}
                  <div className="position-relative">
                    <BadgeInventaire session={inventaire} produit={produit} />
                    {produit.image ? (
                      <img draggable="false" src={produit.image} alt={produit.nom} className="card-img-top object-fit-cover"
                        style={{ aspectRatio: '3 / 2', height: 'auto', borderRadius: '14px 14px 0 0' }} />
                    ) : (
                      <img draggable="false" src={imageProduitParDefaut()} alt={produit.nom} className="card-img-top object-fit-cover"
                        style={{ aspectRatio: '3 / 2', height: 'auto', borderRadius: '14px 14px 0 0' }} />
                    )}
                    {/* Grip (coin bas-gauche) */}
                    <span className="position-absolute bottom-0 start-0 m-1"
                      style={{ background: 'rgba(0,0,0,0.35)', borderRadius: 6, padding: '2px 5px', lineHeight: 1 }}>
                      <FontAwesomeIcon icon={faGripVertical} style={{ color: '#fff', fontSize: 'var(--txt-sm)' }} />
                    </span>
                    {/* Pin (coin haut-droit) */}
                    <button
                      className="position-absolute top-0 end-0 m-1 btn btn-sm p-0"
                      style={{ background: estEpingle ? 'rgba(0,212,170,0.85)' : 'rgba(0,0,0,0.35)', borderRadius: 6, width: 26, height: 26, border: 'none' }}
                      title={estEpingle ? 'Désépingler' : 'Épingler en haut'}
                      onClick={(e) => { e.stopPropagation(); epingler(produit.id); }}
                    >
                      <FontAwesomeIcon icon={faThumbtack} style={{
                        fontSize: 'var(--txt-base)', color: '#fff',
                        transform: estEpingle ? 'none' : 'rotate(45deg)',
                        transition: 'all 0.2s',
                      }} />
                    </button>
                  </div>

                  <div className="card-body p-3 d-flex flex-column">
                    {/* Nom + stock — empilés (pas côte à côte) pour que la quantité ne soit
                        jamais coupée, quelle que soit sa longueur (ex: "1 ballo 55 dz") */}
                    <div className="mb-2">
                      <div className="fw-semibold text-truncate" style={{ color: 'var(--bs-body-color)' }}>{produit.nom}</div>
                      {/* Stock à gauche, badge « Soldes » à droite (passe à la ligne, toujours à droite, si la quantité est longue) */}
                      <div className="d-flex flex-wrap align-items-center column-gap-2">
                        <span className={`badge ${classeBadgeStock(statut)} mt-1`} style={{ fontSize: 'var(--txt-sm)' }}>
                          {afficherStockDetails(produit)}
                        </span>
                        {/* Nouveau, Vente Flash, Soldes */}
                        <div className="d-flex flex-wrap justify-content-end gap-1 mt-1 ms-auto">
                          <BadgesProduit produit={produit} gestion />
                        </div>
                      </div>
                    </div>

                    {/* Prix */}
                    <div className="d-flex flex-column gap-1 mb-2">
                      <div className="d-flex justify-content-between align-items-center">
                        <span className="text-muted small">Prix </span>
                        <span className="text-end">
                          {prixBarre(produit) > 0 && (
                            <s className="text-muted small me-2">{formatMontant(prixBarre(produit))}</s>
                          )}
                          <span className="fw-bold" style={{ color: '#00a881' }}>{formatMontant(produit.prixVente)}</span>
                        </span>
                      </div>
                      {/* <div className="d-flex justify-content-between align-items-center">
                        <span className="text-muted small">Prix d'achat</span>
                        <div className="d-flex align-items-center gap-2">
                          {prixVisible ? (
                            <>
                              <span className="fw-bold" style={{ color: '#6366f1' }}>
                                {formatMontant(prixAchatData[produit.id])}
                              </span>
                              <button className="btn btn-link p-0" onClick={() => masquerPrixAchat(produit.id)}
                                title="Masquer le prix d'achat">
                                <FontAwesomeIcon icon={faEyeSlash} className="text-muted" style={{ fontSize: 'var(--txt-md)' }} />
                              </button>
                            </>
                          ) : (
                            <>
                              <span className="text-muted" style={{ letterSpacing: 2 }}>••••••</span>
                              <button className="btn btn-link p-0" onClick={() => demanderPrixAchat(produit)}
                                title="Voir le prix d'achat">
                                <FontAwesomeIcon icon={faEye} className="text-muted" style={{ fontSize: 'var(--txt-md)' }} />
                              </button>
                            </>
                          )}
                        </div>
                      </div> */}
                    </div>

                    {statut === STATUT_STOCK.RUPTURE && (
                      <div className="alert alert-danger py-1 px-2 mb-2 small" style={{ borderRadius: 8 }}>
                        Rupture de stock
                      </div>
                    )}
                    {statut === STATUT_STOCK.FAIBLE && (
                      <div className="alert alert-warning py-1 px-2 mb-2 small" style={{ borderRadius: 8 }}>
                        ⚠ Stock faible
                      </div>
                    )}

                    {/* Détails du produit (vendre, ajuster, modifier, supprimer) — toujours en bas */}
                    <div className="mt-auto">
                      <div className="d-flex gap-2">
                        <button className="btn btn-sm flex-grow-1" style={{ background: 'var(--bs-secondary-bg)', color: 'var(--bs-body-color)', fontSize: 'var(--txt-base)' }}
                          onClick={() => setModalDetail(produit)}>
                          <FontAwesomeIcon icon={faEye} className="me-1" />Voir plus
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

</>
      )}
      </div>{/* fin zone scrollable */}

      {/* Modals */}
      {modalInventaire && (
        <ModalLancerInventaire lieuInitial='boutique' magasinExclu={moduleExclu(acces, 'magasin')}
          onFermer={() => setModalInventaire(false)} />
      )}
      {modalProduit && (
        <ModalProduit
          produit={produitEdite}
          onFermer={() => setModalProduit(false)}
          onSucces={() => { setModalProduit(false); chargerProduits(); }}
        />
      )}
      {modalStock && (
        <ModalStock
          produit={modalStock.produit}
          type={modalStock.type}
          onFermer={() => setModalStock(null)}
          onSucces={() => { setModalStock(null); chargerProduits(); }}
        />
      )}
      {modalMdp && (
        <ModalMotDePasse
          produit={modalMdp}
          onValide={() => onMdpValide(modalMdp)}
          onFermer={() => setModalMdp(null)}
        />
      )}
      {confirmSuppr && (
        <ModalConfirmation
          message={`Supprimer le produit "${confirmSuppr.nom}" ? Cette action est irréversible.`}
          onConfirmer={() => supprimerProduit(confirmSuppr.id)}
          chargement={idEnSuppression !== null}
          onAnnuler={() => setConfirmSuppr(null)}
        />
      )}
      {modalDetail && (
        <ModalDetailProduit
          produit={modalDetail}
          onFermer={() => setModalDetail(null)}
          onActualiser={chargerProduits}
          onModifier={(p) => { setModalDetail(null); setProduitEdite(p); setModalProduit(true); }}
          onSupprimer={(p) => { setModalDetail(null); setConfirmSuppr(p); }}
          onVendre={(p) => { setModalDetail(null); setModalStock({ produit: p, type: 'REDUCTION' }); }}
          onAjuster={(p) => { setModalDetail(null); setModalStock({ produit: p, type: 'AJUSTEMENT' }); }}
        />
      )}
      {modalPromotions && (
        <ModalPromotions produits={produits} api={produitsAPI} lieu="Boutique"
          onFermer={() => setModalPromotions(false)}
          onSucces={() => { setModalPromotions(false); chargerProduits(); }} />
      )}
      {modalExistant && (
        <ModalProduitExistant
          produits={produitsMagasinUniques}
          produitsActuels={produits}
          api={produitsAPI}
          onFermer={() => setModalExistant(false)}
          onSucces={() => { setModalExistant(false); chargerProduits(); }}
        />
      )}
    </div>
  );
};

export default Produits;
