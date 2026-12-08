// Page détail d'un fournisseur — ses infos + toutes ses commandes (remplace l'ancien modal)
import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useParams, useNavigate, useOutletContext } from 'react-router-dom';
import useDepots, { nomDepot } from '@/hooks/useDepots';
import useIsMobile from '@/hooks/useIsMobile';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowLeft, faTruck, faPlus, faSpinner,
  faBoxOpen, faLink, faChevronDown, faChevronUp, faPhone, faInfoCircle,
} from '@fortawesome/free-solid-svg-icons';
import {
  fournisseursAPI, fournisseursContactsAPI, produitsAPI, magasinAPI, estMisEnAttente,
} from '@/services/api';
import { psParUnite } from '@/services/unites';
import { useParametres } from '@/context/ParametresContext';
import { toast } from 'react-toastify';
import ModalConfirmation from '@/components/common/ModalConfirmation';
import ModalCommande from '@/pages/fournisseurs/modals/ModalCommande';
import ModalDetailCommande, { STATUTS } from '@/pages/fournisseurs/modals/ModalDetailCommande';
import ModalApercuFournisseur from '@/pages/fournisseurs/modals/ModalApercuFournisseur';
import ModalFournisseurForm from '@/pages/fournisseurs/modals/ModalFournisseurForm';
import AutocompleteFiltre from '@/components/common/AutocompleteFiltre';
import { ROUTES } from '@/utils/url/frontend';
import { imageOptimisee } from '@/utils/images';

const PAR_PAGE = 18;

const STATUT_BOUTONS = [
  { val: '',            label: 'Tous les statuts' },
  { val: 'EN_ATTENTE',  label: 'En attente' },
  { val: 'EN_COURS',    label: 'En cours' },
  { val: 'LIVREE',      label: 'Tout livré' },
];

const SOURCE_BOUTONS = [
  { val: '',          label: 'Toutes sources' },
  { val: 'boutique',  label: 'Boutique' },
  { val: 'magasin',   label: 'Magasin' },
];

const DetailFournisseur = () => {
  const isMobile = useIsMobile();
  const { fournisseurId } = useParams();
  const navigate = useNavigate();
  const { formatMontant } = useParametres();

  const [fournisseur, setFournisseur] = useState(null);
  const [commandes, setCommandes]     = useState([]);
  const [produits, setProduits]       = useState([]);
  const [chargement, setChargement]   = useState(true);

  const [filtreStatut, setFiltreStatut]   = useState('');
  const [filtreProduit, setFiltreProduit] = useState('');
  const [filtreSource, setFiltreSource]   = useState('');
  const [page, setPage]                   = useState(1);

  const [modalForm, setModalForm]         = useState(null); // null | 'new' | commande
  const [modalDetailId, setModalDetailId] = useState(null);
  const [confirmSupprId, setConfirmSupprId] = useState(null);
  const [enSuppression, setEnSuppression]   = useState(false);

  // Aperçu/édition/suppression des infos du fournisseur lui-même (pas de ses commandes) —
  // même raccourci que sur la carte de la liste des fournisseurs.
  const [apercuOuvert, setApercuOuvert]                 = useState(false);
  const [modalFournisseurForm, setModalFournisseurForm] = useState(false);
  const [confirmSupprFournisseur, setConfirmSupprFournisseur] = useState(false);
  const [enSuppressionFournisseur, setEnSuppressionFournisseur] = useState(false);

  const charger = async () => {
    try {
      const [{ data: contacts }, { data: cmd }, { data: boutique }, { data: magasin }] = await Promise.all([
        fournisseursContactsAPI.getAll(),
        fournisseursAPI.getAll(),
        produitsAPI.getAll(),
        magasinAPI.getAll(),
      ]);
      setFournisseur(contacts.find(c => c.id === fournisseurId) || null);
      setCommandes(cmd.filter(c => c.fournisseurId === fournisseurId));
      setProduits([
        ...boutique.map(p => ({ ...p, source: 'boutique' })),
        ...magasin.map(p  => ({ ...p, source: 'magasin'  })),
      ]);
    } catch { toast.error('Erreur lors du chargement'); }
    finally { setChargement(false); }
  };

  useEffect(() => { charger(); }, [fournisseurId]); // eslint-disable-line

  const modalDetail = commandes.find(c => c.id === modalDetailId) || null;
  const confirmSuppr = commandes.find(c => c.id === confirmSupprId) || null;

  // Ratio de conversion (dz/ballo, ps/crt, ps/sac) : celui du produit lié fait foi — la
  // commande peut ne pas l'avoir (ou plus l'avoir à jour) si le produit a été modifié depuis.
  const produitDe = (c) => produits.find(p => p.id === c.produitId && p.source === c.produitSource);
  // Lieu de stockage affiché sur la carte : Boutique, Magasin, ou le nom du dépôt (plusieurs dépôts)
  const { acces } = useOutletContext() || {};
  const { depots, nomPrincipal } = useDepots(acces);
  const lieuCommande = (c) => {
    if (c.produitSource !== 'magasin') return 'Boutique';
    if (depots.length === 0) return 'Magasin';
    return nomDepot(depots, produitDe(c)?.depotId ?? c.depotId ?? null, nomPrincipal);
  };
  const ratioCommande = (c) => psParUnite(c.unite || 'ps', produitDe(c) || c);

  const apresSucces = () => { setModalForm(null); charger(); };

  const supprimerCommande = async () => {
    setEnSuppression(true);
    try {
      const reponse = await fournisseursAPI.delete(confirmSupprId);
      if (estMisEnAttente(reponse)) return; // pas encore enregistré côté serveur
      toast.success('Commande supprimée');
      setConfirmSupprId(null);
      charger();
    } catch { toast.error('Erreur lors de la suppression'); }
    finally { setEnSuppression(false); }
  };

  const apresSuccesFournisseur = () => { setModalFournisseurForm(false); charger(); };

  // Supprimer le fournisseur lui-même (pas une commande) — plus rien à afficher ici une
  // fois fait, on retourne à la liste.
  const supprimerFournisseur = async () => {
    setEnSuppressionFournisseur(true);
    try {
      const reponse = await fournisseursContactsAPI.delete(fournisseurId);
      if (estMisEnAttente(reponse)) return; // pas encore enregistré côté serveur
      toast.success('Fournisseur supprimé');
      navigate(ROUTES.fournisseurs);
    } catch { toast.error('Erreur lors de la suppression'); }
    finally { setEnSuppressionFournisseur(false); }
  };

  // Liste des produits déjà commandés à ce fournisseur — pour le filtre rapide
  const produitsUniques = useMemo(() =>
    [...new Set(commandes.map(c => c.produitNom).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr')),
    [commandes]
  );

  // Comme sur la carte du fournisseur : « en cours » = toute commande pas encore entièrement
  // livrée (en attente + partiellement livrée)
  const nbParStatut = useMemo(() => commandes.reduce((acc, c) => {
    acc[c.statut] = (acc[c.statut] || 0) + 1;
    if (c.statut !== 'LIVREE') acc.NON_LIVREE = (acc.NON_LIVREE || 0) + 1;
    return acc;
  }, {}), [commandes]);

  const filtrees = useMemo(() => {
    setPage(1);
    // Commandes pas encore livrées en premier (ordre d'origine conservé sinon)
    const triees = [...commandes].sort((a, b) => (a.statut === 'LIVREE') - (b.statut === 'LIVREE'));
    return triees.filter(c => {
      if (filtreStatut === 'NON_LIVREE') { if (c.statut === 'LIVREE') return false; }
      else if (filtreStatut && c.statut !== filtreStatut) return false;
      if (filtreProduit && c.produitNom !== filtreProduit) return false;
      if (filtreSource && c.produitSource !== filtreSource) return false;
      return true;
    });
  }, [commandes, filtreStatut, filtreProduit, filtreSource]);

  // Un même produit peut être commandé plusieurs fois — stats cumulées toutes commandes
  // confondues (indépendamment des autres filtres) dès qu'un produit précis est choisi.
  const statsProduit = useMemo(() => {
    if (!filtreProduit) return null;
    const cmds = commandes.filter(c => c.produitNom === filtreProduit);
    if (cmds.length === 0) return null;
    const totalCommande = cmds.reduce((s, c) => s + (c.quantiteCommandee || 0), 0);
    const totalLivree   = cmds.reduce((s, c) => s + (c.quantiteLivree || 0), 0);
    // prixUnitaire est un prix par pièce — on multiplie par le nombre réel de pièces
    // (quantité commandée × ratio de l'unité), pas directement par la quantité en ballo/carton.
    const montantTotal  = cmds.reduce((s, c) => s + (c.quantiteCommandee || 0) * ratioCommande(c) * (c.prixUnitaire || 0), 0);
    return {
      nbCommandes: cmds.length,
      totalCommande, totalLivree,
      totalRestant: totalCommande - totalLivree,
      montantTotal,
      unite: cmds[0].unite,
    };
  }, [commandes, filtreProduit]);

  // Zone qui défile : remise en haut quand on change de page (la pagination reste fixe en bas)
  const zoneRef = useRef(null);
  useEffect(() => { zoneRef.current?.scrollTo({ top: 0 }); }, [page]);
  const totalPages   = Math.max(1, Math.ceil(filtrees.length / PAR_PAGE));
  const pageCourante = Math.min(page, totalPages);
  const paginees     = filtrees.slice((pageCourante - 1) * PAR_PAGE, pageCourante * PAR_PAGE);

  // Photo de la commande : celle jointe à la commande (nouveau produit), sinon celle du
  // produit existant lié en boutique/magasin.
  const imageDe = (c) => c.imageUrl || produits.find(p => p.id === c.produitId && p.source === c.produitSource)?.image || null;

  if (chargement) return (
    <div className="d-flex justify-content-center align-items-center" style={{ height: 300 }}>
      <FontAwesomeIcon icon={faSpinner} spin size="2x" style={{ color: '#00d4aa' }} />
    </div>
  );

  if (!fournisseur) return (
    <div className="text-center py-5 text-muted">
      <FontAwesomeIcon icon={faTruck} size="3x" className="mb-3 d-block" style={{ color: '#cbd5e1' }} />
      <p>Fournisseur introuvable</p>
      <button className="btn btn-light" onClick={() => navigate(ROUTES.fournisseurs)}>
        <FontAwesomeIcon icon={faArrowLeft} className="me-2" />Retour aux fournisseurs
      </button>
    </div>
  );

  // Boutons de filtre — communs aux deux affichages (ordinateur / mobile)
  const styleFiltre = (actif, couleur) => ({
    background: actif ? couleur : '#f1f5f9', color: actif ? '#fff' : '#64748b',
    borderRadius: 8, border: 'none', whiteSpace: 'nowrap', flexShrink: 0,
  });
  const boutonsStatut = STATUT_BOUTONS.map(s => (
    <button key={s.val} type="button" className="btn btn-sm"
      style={styleFiltre(filtreStatut === s.val, '#203a43')}
      onClick={() => setFiltreStatut(s.val)}>
      {/* Sur mobile « Tous » suffit, pour tenir sur une ligne */}
      {isMobile && !s.val ? 'Tous' : s.label}
      {s.val && nbParStatut[s.val] > 0 && <span className="ms-1 fw-semibold">({nbParStatut[s.val]})</span>}
    </button>
  ));
  const boutonsSource = SOURCE_BOUTONS.map(s => (
    <button key={s.val} type="button" className="btn btn-sm"
      style={styleFiltre(filtreSource === s.val, '#00d4aa')}
      onClick={() => setFiltreSource(s.val)}>
      {isMobile && !s.val ? 'Toutes' : s.label}
    </button>
  ));
  // Même badge que sur la carte du fournisseur, au bout à droite des filtres —
  // cliquer n'affiche que les commandes pas encore entièrement livrées
  const badgeEnCours = nbParStatut.NON_LIVREE > 0 && (
    <button type="button" className="btn btn-sm fw-semibold ms-auto"
      style={{ ...styleFiltre(filtreStatut === 'NON_LIVREE', '#856404'), ...(filtreStatut === 'NON_LIVREE' ? {} : { background: '#fff3cd', color: '#856404' }) }}
      title="Afficher seulement les commandes pas encore entièrement livrées"
      onClick={() => setFiltreStatut(filtreStatut === 'NON_LIVREE' ? '' : 'NON_LIVREE')}>
      {nbParStatut.NON_LIVREE} en cours
    </button>
  );

  const filtresJSX = (
    <>
      <div className="card border-0 shadow-sm mb-3" style={{ borderRadius: 14 }}>
        <div className={isMobile ? 'card-body p-2' : 'card-body p-3'}>
          {isMobile ? (
            // Mobile : recherche pleine largeur, puis une ligne par groupe de filtres
            // (statuts : ligne qui glisse sur le côté si elle déborde)
            <div className="d-flex flex-column gap-2">
              <AutocompleteFiltre options={produitsUniques} value={filtreProduit}
                onChange={setFiltreProduit} placeholder="Tous les produits" />
              <div className="d-flex gap-1 overflow-auto" style={{ scrollbarWidth: 'none' }}>
                {boutonsStatut}
              </div>
              <div className="d-flex gap-1 align-items-center">
                {boutonsSource}
                {badgeEnCours}
              </div>
            </div>
          ) : (
            <div className="d-flex flex-wrap gap-2 align-items-center">
              <div style={{ width: 350 }}>
                <AutocompleteFiltre options={produitsUniques} value={filtreProduit}
                  onChange={setFiltreProduit} placeholder="Tous les produits" />
              </div>
              <span className="vr mx-1" style={{ opacity: 0.3 }} />
              {boutonsStatut}
              <span className="vr mx-1" style={{ opacity: 0.3 }} />
              {boutonsSource}
              {badgeEnCours}
            </div>
          )}
        </div>
      </div>

      {/* Stats cumulées du produit sélectionné — un même produit pouvant être commandé plusieurs fois */}
      {statsProduit && (
        <div className="p-3 rounded-3 mb-3" style={{ background: 'rgba(0,212,170,0.08)', border: '1px solid rgba(0,212,170,0.25)' }}>
          <div className="fw-semibold small mb-2" style={{ color: '#00a881' }}>
            {filtreProduit} — {statsProduit.nbCommandes} commande{statsProduit.nbCommandes > 1 ? 's' : ''} au total
          </div>
          <div className="row g-2 text-center">
            <div className="col-6 col-md-3">
              <div className="fw-bold" style={{ color: 'var(--bs-body-color)' }}>{statsProduit.totalCommande} {statsProduit.unite}</div>
              <div className="text-muted" style={{ fontSize: 'var(--txt-xs)' }}>Commandé</div>
            </div>
            <div className="col-6 col-md-3">
              <div className="fw-bold" style={{ color: '#16a34a' }}>{statsProduit.totalLivree} {statsProduit.unite}</div>
              <div className="text-muted" style={{ fontSize: 'var(--txt-xs)' }}>Livré</div>
            </div>
            <div className="col-6 col-md-3">
              <div className="fw-bold" style={{ color: statsProduit.totalRestant > 0 ? '#dc2626' : '#16a34a' }}>{statsProduit.totalRestant} {statsProduit.unite}</div>
              <div className="text-muted" style={{ fontSize: 'var(--txt-xs)' }}>Restant</div>
            </div>
            <div className="col-6 col-md-3">
              <div className="fw-bold" style={{ color: 'var(--bs-body-color)' }}>{formatMontant(statsProduit.montantTotal)}</div>
              <div className="text-muted" style={{ fontSize: 'var(--txt-xs)' }}>Montant total</div>
            </div>
          </div>
        </div>
      )}
    </>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>

      {/* En-tête — toujours fixe */}
      <div style={{ flexShrink: 0 }}>
        {/* Mobile : tout sur une ligne — Retour et « Nouvelle commande » réduits à leur icône */}
        <div className={`d-flex align-items-center mb-3 ${isMobile ? 'gap-2' : 'gap-3 flex-wrap'}`}>
          <button className="btn btn-light btn-sm flex-shrink-0" title="Retour" onClick={() => navigate(ROUTES.fournisseurs)}>
            <FontAwesomeIcon icon={faArrowLeft} className={isMobile ? '' : 'me-2'} />{!isMobile && 'Retour'}
          </button>
          <div className={`d-flex align-items-center flex-grow-1 min-w-0 ${isMobile ? 'gap-2' : 'gap-3'}`}>
            <div className="d-flex align-items-center justify-content-center flex-shrink-0"
              style={{ width: 44, height: 44, borderRadius: '50%', background: 'rgba(0,212,170,0.15)', color: '#00a881', fontWeight: 700, fontSize: 'var(--txt-xl)' }}>
              {fournisseur.nom?.[0]?.toUpperCase() || '?'}
            </div>
            <div className="min-w-0">
              <div className="d-flex align-items-center gap-2">
                <h5 className="fw-bold mb-0 text-truncate" style={{ color: 'var(--bs-body-color)' }}>{fournisseur.nom}</h5>
                <button className="btn btn-sm rounded-circle flex-shrink-0"
                  style={{ width: 30, height: 30, padding: 0, background: 'var(--bs-secondary-bg)', color: 'var(--bs-body-color)' }}
                  title="Voir / modifier le fournisseur"
                  onClick={() => setApercuOuvert(true)}>
                  <FontAwesomeIcon icon={faInfoCircle} style={{ fontSize: 13 }} />
                </button>
              </div>
              <div className="text-muted small d-flex gap-2 flex-wrap">
                {fournisseur.telephone && <span><FontAwesomeIcon icon={faPhone} className="me-1" style={{ fontSize: 'var(--txt-xs)' }} />{fournisseur.telephone}</span>}
                {fournisseur.ville && <span>· {fournisseur.ville}</span>}
              </div>
            </div>
          </div>
          <div className="d-flex align-items-center gap-2 ms-auto flex-shrink-0">
            <button className={`btn text-white d-flex align-items-center justify-content-center gap-2 ${isMobile ? 'rounded-circle p-0' : ''}`}
              style={{ background: '#00d4aa', borderRadius: isMobile ? '50%' : 10, ...(isMobile ? { width: 40, height: 40 } : {}) }}
              title="Nouvelle commande"
              onClick={() => setModalForm('new')}>
              <FontAwesomeIcon icon={faPlus} />{!isMobile && ' Nouvelle commande'}
            </button>
          </div>
        </div>
      </div>

      {/* Filtres — toujours fixes en haut (compacts, même sur mobile) : la liste défile dessous */}
      <div style={{ flexShrink: 0 }}>
        {filtresJSX}
      </div>

      {/* Zone scrollable */}
      <div ref={zoneRef} style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', minHeight: 0 }}>

        {filtrees.length === 0 ? (
          <div className="text-center py-5 text-muted">
            <FontAwesomeIcon icon={faTruck} size="2x" className="mb-3 d-block" style={{ color: '#cbd5e1' }} />
            {commandes.length === 0 ? (
              <>
                <p>Aucune commande pour ce fournisseur</p>
                <button className="btn text-white" style={{ background: '#00d4aa', borderRadius: 10 }}
                  onClick={() => setModalForm('new')}>
                  <FontAwesomeIcon icon={faPlus} className="me-2" />Créer la première commande
                </button>
              </>
            ) : 'Aucun résultat pour ces filtres'}
          </div>
        ) : (
          <>
            <div className="row g-3">
              {paginees.map(c => {
                const cfg  = STATUTS[c.statut] || STATUTS.EN_ATTENTE;
                const pct  = Math.min(100, Math.round(((c.quantiteLivree || 0) / c.quantiteCommandee) * 100));
                const rest = c.quantiteCommandee - (c.quantiteLivree || 0);
                const image = imageDe(c);
                return (
                  <div key={c.id} className="col-12 col-lg-6 col-carte-commande">
                    {/* Même carte que la page Commandes : photo entière (format 3:2) sur toute la hauteur à gauche */}
                    <div className="card border-0 shadow-sm h-100 d-flex flex-row overflow-hidden" role="button" tabIndex={0}
                      style={{ borderRadius: 14, cursor: 'pointer', minHeight: isMobile ? 100 : 132 }}
                      onClick={() => setModalDetailId(c.id)}
                      onKeyDown={(e) => { if (e.key === 'Enter') setModalDetailId(c.id); }}>
                      <div className="flex-shrink-0 d-flex align-items-center justify-content-center"
                        style={{ width: isMobile ? 132 : 198, background: 'var(--bs-secondary-bg)' }}>
                        {image
                          ? <img src={imageOptimisee(image, 400)} alt="" loading="lazy" className="w-100 h-100" style={{ objectFit: 'contain' }} />
                          : <FontAwesomeIcon icon={faBoxOpen} size="2x" className="text-muted" style={{ opacity: 0.5 }} />}
                      </div>
                      <div className="flex-grow-1 min-w-0 d-flex flex-column gap-1" style={{ padding: isMobile ? '10px 12px' : '12px 14px' }}>
                        <div className="d-flex align-items-start justify-content-between gap-2">
                          <div className="fw-bold text-truncate" style={{ color: 'var(--bs-body-color)', fontSize: 'var(--txt-lg)' }}>
                            {c.produitNom}
                          </div>
                          {!isMobile && (
                            <span className="badge flex-shrink-0" style={{ background: cfg.bg, color: cfg.color, fontSize: 'var(--txt-xs)' }}>
                              {cfg.label}
                            </span>
                          )}
                        </div>
                        {c.createdAt && (
                          <div className="small" style={{ color: 'var(--bs-secondary-color)' }}>
                            Commandé le {new Date(c.createdAt).toLocaleDateString('fr-FR')}
                          </div>
                        )}
                        <div className="progress mt-1" style={{ height: 6, borderRadius: 3 }}>
                          <div className="progress-bar"
                            style={{ width: `${pct}%`, background: c.statut === 'LIVREE' ? '#16a34a' : '#00d4aa' }} />
                        </div>
                        {!isMobile && (
                          <div className="text-muted" style={{ fontSize: 'var(--txt-sm)' }}>{c.quantiteLivree || 0} / {c.quantiteCommandee} {c.unite} · {pct}%</div>
                        )}
                        <div className="d-flex align-items-center justify-content-between flex-wrap gap-1 column-gap-2 mt-auto pt-1">
                          {rest > 0
                            ? <span className="small" style={{ color: '#dc2626' }}>{isMobile ? 'Reste' : 'Restant :'} {rest} {c.unite}</span>
                            : <span className="small text-muted">{isMobile ? `${c.quantiteLivree || 0} / ${c.quantiteCommandee} ${c.unite}` : ''}</span>}
                          {/* Téléphone : le statut passe en bas (place pour le nom) ; le lieu est dans le détail */}
                          {isMobile ? (
                            <span className="badge flex-shrink-0" style={{ background: cfg.bg, color: cfg.color, fontSize: 'var(--txt-xs)' }}>
                              {cfg.label}
                            </span>
                          ) : c.produitSource && (
                            <span className="badge flex-shrink-0"
                              style={{ background: c.produitSource === 'magasin' ? '#dbeafe' : '#dcfce7', color: c.produitSource === 'magasin' ? '#1e40af' : '#166534', fontSize: 'var(--txt-xs)' }}>
                              <FontAwesomeIcon icon={faLink} className="me-1" style={{ fontSize: 'var(--txt-xs)' }} />
                              {lieuCommande(c)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

          </>
        )}
      </div>

      {/* Pagination — fixe en bas, hors de la zone qui défile */}
      {totalPages > 1 && (
        <div className="d-flex align-items-center justify-content-between px-1 py-2"
          style={{ flexShrink: 0, borderTop: '1px solid var(--bs-border-color)' }}>
          <span className="text-muted small">Page {pageCourante} / {totalPages}</span>
          <div className="d-flex gap-1">
            <button className="btn btn-sm btn-light" disabled={pageCourante === 1}
              onClick={() => setPage(p => p - 1)}>
              <FontAwesomeIcon icon={faChevronDown} style={{ rotate: '90deg' }} />
            </button>
            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter(p => Math.abs(p - pageCourante) <= 2)
              .map(p => (
                <button key={p} className={`btn btn-sm ${p === pageCourante ? 'text-white' : 'btn-light'}`}
                  style={p === pageCourante ? { background: '#00d4aa' } : {}}
                  onClick={() => setPage(p)}>{p}</button>
              ))}
            <button className="btn btn-sm btn-light" disabled={pageCourante === totalPages}
              onClick={() => setPage(p => p + 1)}>
              <FontAwesomeIcon icon={faChevronUp} style={{ rotate: '90deg' }} />
            </button>
          </div>
        </div>
      )}

      {/* Modals */}
      {modalForm !== null && (
        <ModalCommande
          commande={modalForm === 'new' ? null : modalForm}
          fournisseur={fournisseur}
          onFermer={() => setModalForm(null)}
          onSucces={apresSucces}
        />
      )}
      {modalDetail && (
        <ModalDetailCommande
          commande={modalDetail}
          produit={produitDe(modalDetail)}
          onFermer={() => setModalDetailId(null)}
          onActualiser={charger}
          onModifier={() => { setModalDetailId(null); setModalForm(modalDetail); }}
          onSupprimer={() => { setModalDetailId(null); setConfirmSupprId(modalDetail.id); }}
        />
      )}
      {confirmSuppr && (
        <ModalConfirmation
          message={`Supprimer la commande "${confirmSuppr.produitNom}" ? Cette action est irréversible.`}
          onConfirmer={supprimerCommande}
          chargement={enSuppression}
          onAnnuler={() => setConfirmSupprId(null)}
        />
      )}
      <ModalApercuFournisseur
        fournisseur={apercuOuvert ? fournisseur : null}
        onFermer={() => setApercuOuvert(false)}
        onModifier={() => { setApercuOuvert(false); setModalFournisseurForm(true); }}
        onSupprimer={() => { setApercuOuvert(false); setConfirmSupprFournisseur(true); }}
      />
      {modalFournisseurForm && (
        <ModalFournisseurForm
          contact={fournisseur}
          onFermer={() => setModalFournisseurForm(false)}
          onSucces={apresSuccesFournisseur}
        />
      )}
      {confirmSupprFournisseur && (
        <ModalConfirmation
          message={
            commandes.length > 0
              ? `Supprimer "${fournisseur.nom}" supprimera aussi ses ${commandes.length} commande(s) et leur historique de livraisons. Cette action est irréversible.`
              : `Supprimer le fournisseur "${fournisseur.nom}" ?`
          }
          onConfirmer={supprimerFournisseur}
          chargement={enSuppressionFournisseur}
          onAnnuler={() => setConfirmSupprFournisseur(false)}
        />
      )}
    </div>
  );
};

export default DetailFournisseur;
