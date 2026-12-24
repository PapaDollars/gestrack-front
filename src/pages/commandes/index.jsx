// Page Commandes — toutes les commandes fournisseurs, tous fournisseurs confondus (comme la page
// Dettes à côté des Clients). Les commandes en cours d'abord ; un clic ouvre le détail (livraisons,
// modification, suppression) — mêmes fenêtres que la fiche d'un fournisseur.
// Statut choisi dans l'adresse (?statut=en-cours…) : le bouton « Commandes en cours » de la page
// Fournisseurs et le badge du menu y mènent directement.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useOutletContext, useSearchParams } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faClipboardList, faPlus, faSearch, faTimes, faSpinner, faBoxOpen, faLink, faFilter, faTruck, faFilePen, faCheck, faTrash,
} from '@fortawesome/free-solid-svg-icons';
import { toast } from 'react-toastify';
import { fournisseursAPI, fournisseursContactsAPI, produitsAPI, magasinAPI, estMisEnAttente } from '@/services/api';
import useIsMobile from '@/hooks/useIsMobile';
import useDepots, { nomDepot } from '@/hooks/useDepots';
import { fmtDH } from '@/utils/pdf';
import { imageOptimisee } from '@/utils/images';
import { ROUTES } from '@/utils/url/frontend';
import AutocompleteFiltre from '@/components/common/AutocompleteFiltre';
import ModalConfirmation from '@/components/common/ModalConfirmation';
import BarreRechercheCollante, { STYLE_CARTE_SOUS_BARRE } from '@/components/common/BarreRechercheCollante';
import ModalCommande from '@/pages/fournisseurs/modals/ModalCommande';
import ModalDetailCommande, { STATUTS } from '@/pages/fournisseurs/modals/ModalDetailCommande';
import { useBrouillons, supprimerBrouillon } from '@/services/brouillons';
import ModalResumeBrouillonCommande from '@/pages/commandes/ModalResumeBrouillonCommande';

const PAR_PAGE = 30;
const enCours = (c) => c.statut === 'EN_ATTENTE' || c.statut === 'EN_COURS';

// Filtres de statut (pastilles avec leur nombre)
const FILTRES_STATUT = [
  { val: 'en-cours',   label: 'En cours',            test: enCours },
  { val: 'EN_ATTENTE', label: 'En attente',          test: c => c.statut === 'EN_ATTENTE' },
  { val: 'EN_COURS',   label: 'Livraison partielle', test: c => c.statut === 'EN_COURS' },
  { val: 'LIVREE',     label: 'Livrées',             test: c => c.statut === 'LIVREE' },
  { val: 'toutes',     label: 'Toutes',              test: () => true },
];

// Ordre d'affichage des unités dans le total (les autres suivent, par ordre alphabétique)
const ORDRE_UNITES = ['ballo', 'crt', 'sac', 'dz', 'ps'];
// Additionne une quantité par unité : { ballo: 12, ps: 1000 } → « 12 ballo · 1 000 ps »
const totalParUnite = (liste, quantite) => {
  const totaux = {};
  for (const c of liste) {
    const q = quantite(c);
    if (q > 0) totaux[c.unite || 'ps'] = (totaux[c.unite || 'ps'] || 0) + q;
  }
  const rang = (u) => { const i = ORDRE_UNITES.indexOf(u); return i === -1 ? ORDRE_UNITES.length : i; };
  return Object.entries(totaux)
    .sort(([a], [b]) => rang(a) - rang(b) || a.localeCompare(b, 'fr'))
    .map(([u, q]) => `${q.toLocaleString('fr-FR')} ${u}`)
    .join(' · ');
};

const Commandes = () => {
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [commandes, setCommandes]       = useState([]);
  const [fournisseurs, setFournisseurs] = useState([]);
  const [produits, setProduits]         = useState([]);
  const [chargement, setChargement]     = useState(true);
  // Liste des commandes non reçue : null | 'serveur' (hors connexion, serveur injoignable…) | 'lectureSeule'
  const [commandesIndisponibles, setCommandesIndisponibles] = useState(null);
  const [recherche, setRecherche]       = useState('');
  const [filtreFournisseur, setFiltreFournisseur] = useState('');
  const [filtreLieu, setFiltreLieu]     = useState(''); // '' | 'boutique' | 'magasin'
  const [nbAffichees, setNbAffichees]   = useState(PAR_PAGE);
  const zoneRef = useRef(null);
  const carteFiltresRef = useRef(null);
  const pastillesRef = useRef(null);

  const [modalForm, setModalForm]       = useState(null); // null | { commande, fournisseur, brouillon? }
  // Brouillons (gardés sur l'appareil, jamais envoyés) : pastille « Brouillons » des statuts
  const brouillons = useBrouillons('commandes');
  const [confirmSupprBrouillon, setConfirmSupprBrouillon] = useState(null);
  const [resumeBrouillon, setResumeBrouillon] = useState(null); // brouillon affiché en lecture seule
  const [modalDetailId, setModalDetailId] = useState(null);
  const [confirmSupprId, setConfirmSupprId] = useState(null);
  const [enSuppression, setEnSuppression] = useState(false);

  const { acces } = useOutletContext() || {};
  const { depots, nomPrincipal } = useDepots(acces);

  // Mêmes listes que la page Fournisseurs et la fiche fournisseur (cache mémoire : pas de
  // lecture Firestore en plus si elles sont déjà chargées)
  // Chargées séparément : sans connexion, la liste des commandes (pas gardée sur l'appareil) manque,
  // mais les fournisseurs viennent de la copie de l'appareil — on peut encore saisir une commande,
  // gardée en brouillon jusqu'au retour de la connexion.
  const charger = async () => {
    const [cmdRes, cntRes] = await Promise.allSettled([fournisseursAPI.getAll(), fournisseursContactsAPI.getAll()]);
    if (cmdRes.status === 'fulfilled' && Array.isArray(cmdRes.value?.data)) {
      setCommandes(cmdRes.value.data);
      setCommandesIndisponibles(null);
    } else {
      setCommandesIndisponibles(cmdRes.reason?.lectureSeule ? 'lectureSeule' : 'serveur');
    }
    if (cntRes.status === 'fulfilled' && Array.isArray(cntRes.value?.data)) setFournisseurs(cntRes.value.data);
    else toast.error('Fournisseurs non chargés (jamais ouverts avec connexion sur cet appareil)', { toastId: 'commandes-fournisseurs' });
    setChargement(false);
    // Photos et lieux de stockage des produits liés (pas bloquant pour afficher la liste)
    Promise.allSettled([produitsAPI.getAll(), magasinAPI.getAll()]).then(([b, m]) => {
      // Sans ces listes, les commandes s'affichent sans photo : le signaler dans la console
      if (b.status === 'rejected') console.warn('Commandes : produits de la Boutique non chargés (photos absentes)', b.reason?.response?.status || b.reason?.message);
      if (m.status === 'rejected') console.warn('Commandes : produits du Magasin non chargés (photos absentes)', m.reason?.response?.status || m.reason?.message);
      setProduits([
      ...(b.status === 'fulfilled' ? b.value.data : []).map(p => ({ ...p, source: 'boutique' })),
      ...(m.status === 'fulfilled' ? m.value.data : []).map(p => ({ ...p, source: 'magasin' })),
      ]);
    });
  };
  useEffect(() => { charger(); }, []);

  // Statut : celui de l'adresse ; sans précision, les commandes en cours (s'il y en a)
  const nbEnCours = commandes.filter(enCours).length;
  const statut = params.get('statut') || (chargement || nbEnCours > 0 ? 'en-cours' : 'toutes');
  const vueBrouillons = statut === 'brouillons';
  // Plus aucun brouillon : retour aux commandes en cours / toutes
  useEffect(() => { if (vueBrouillons && brouillons.length === 0) setParams({}, { replace: true }); }, [vueBrouillons, brouillons.length]); // eslint-disable-line
  // Rouvre un brouillon au formulaire (modification d'une commande existante si c'en était une)
  const ouvrirBrouillon = (b, valider = false) => {
    const commande = b.commandeId ? commandes.find(c => c.id === b.commandeId) || null : null;
    const f = b.etat?.fournisseur ? fournisseurs.find(x => x.id === b.etat.fournisseur.id) || b.etat.fournisseur : null;
    setModalForm({ commande, fournisseur: commande ? f : null, brouillon: b, valider });
  };
  const choisirStatut = (val) => { setParams({ statut: val }, { replace: true }); setNbAffichees(PAR_PAGE); };

  const produitDe = (c) => produits.find(p => p.id === c.produitId && p.source === (c.produitSource || 'magasin'));
  const imageDe = (c) => c.imageUrl || produitDe(c)?.image || null;
  const nomFournisseur = (c) => fournisseurs.find(f => f.id === c.fournisseurId)?.nom || c.nomFournisseur || 'Fournisseur';
  const lieuCommande = (c) => {
    if (c.produitSource !== 'magasin') return 'Boutique';
    if (depots.length === 0) return 'Magasin';
    return nomDepot(depots, produitDe(c)?.depotId ?? c.depotId ?? null, nomPrincipal);
  };

  // Téléphone : la ligne des statuts défile de côté — amène la pastille choisie à l'écran
  useEffect(() => {
    const rangee = pastillesRef.current;
    const active = rangee?.querySelector('[aria-selected="true"]');
    if (!rangee || !active || rangee.scrollWidth <= rangee.clientWidth) return;
    rangee.scrollTo({ left: Math.max(0, active.offsetLeft - rangee.offsetLeft - 16), behavior: 'smooth' });
  }, [statut, chargement, isMobile]);

  const testStatut = FILTRES_STATUT.find(f => f.val === statut)?.test || (() => true);
  const filtrees = useMemo(() => {
    const t = recherche.toLowerCase().trim();
    return commandes
      .filter(testStatut)
      .filter(c => !filtreFournisseur || nomFournisseur(c) === filtreFournisseur)
      .filter(c => !filtreLieu || (filtreLieu === 'magasin' ? c.produitSource === 'magasin' : c.produitSource !== 'magasin'))
      .filter(c => !t || c.produitNom?.toLowerCase().includes(t) || nomFournisseur(c).toLowerCase().includes(t)
        || c.categorie?.toLowerCase().includes(t))
      // En cours d'abord, puis les livrées — dans chaque groupe, les plus récentes en tête
      // (une nouvelle commande apparaît tout en haut de la liste)
      .sort((a, b) => {
        if (enCours(a) !== enCours(b)) return enCours(a) ? -1 : 1;
        return enCours(a)
          ? (b.createdAt || '').localeCompare(a.createdAt || '')
          : (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '');
      });
  }, [commandes, fournisseurs, statut, recherche, filtreFournisseur, filtreLieu]); // eslint-disable-line

  // Quantités des commandes affichées (filtres compris), additionnées par unité
  const totalCommande = useMemo(() => totalParUnite(filtrees, c => c.quantiteCommandee || 0), [filtrees]);
  const totalRestant  = useMemo(() => totalParUnite(filtrees,
    c => c.statut === 'LIVREE' ? 0 : Math.max(0, (c.quantiteCommandee || 0) - (c.quantiteLivree || 0))), [filtrees]);

  const nomsFournisseurs = useMemo(() => [...new Set(commandes.map(nomFournisseur))].sort((a, b) => a.localeCompare(b, 'fr')),
    [commandes, fournisseurs]); // eslint-disable-line

  const modalDetail = commandes.find(c => c.id === modalDetailId) || null;
  const confirmSuppr = commandes.find(c => c.id === confirmSupprId) || null;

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

  if (chargement) return (
    <div className="d-flex justify-content-center align-items-center" style={{ height: 300 }}>
      <FontAwesomeIcon icon={faSpinner} spin size="2x" style={{ color: '#00d4aa' }} />
    </div>
  );

  const filtreActif = recherche || filtreFournisseur || filtreLieu;
  const affichees = filtrees.slice(0, nbAffichees);

  const nbFiltresActifs = [recherche, filtreFournisseur, filtreLieu].filter(Boolean).length;
  const reinitialiser = () => { setRecherche(''); setFiltreFournisseur(''); setFiltreLieu(''); };
  // Téléphone : une ligne qui défile de côté (au lieu de plusieurs lignes empilées)
  const ligneDefilante = { overflowX: 'auto', scrollbarWidth: 'none', marginRight: -16, paddingRight: 16 };

  const champRecherche = (
    <div className="input-group">
      <span className="input-group-text bg-body-secondary border-end-0"><FontAwesomeIcon icon={faSearch} className="text-muted" /></span>
      <input className="form-control border-start-0" placeholder="Produit, fournisseur, catégorie..."
        value={recherche} onChange={e => { setRecherche(e.target.value); setNbAffichees(PAR_PAGE); }} />
      {recherche && (
        <button type="button" className="btn btn-light border" aria-label="Effacer la recherche" onClick={() => setRecherche('')}>
          <FontAwesomeIcon icon={faTimes} />
        </button>
      )}
    </div>
  );

  const selectLieu = (
    <select className="form-select" aria-label="Lieu de stockage" value={filtreLieu}
      onChange={e => { setFiltreLieu(e.target.value); setNbAffichees(PAR_PAGE); }}>
      <option value="">{isMobile ? 'Tous les lieux' : 'Boutique et magasin'}</option>
      <option value="boutique">Boutique</option>
      <option value="magasin">Magasin</option>
    </select>
  );

  const boutonReinitialiser = (
    <button type="button" className="btn w-100 d-flex align-items-center justify-content-center gap-2 text-nowrap"
      style={{ background: 'rgba(239,68,68,0.12)', color: '#ef4444' }}
      onClick={reinitialiser}>
      <FontAwesomeIcon icon={faFilter} /> Réinitialiser
    </button>
  );

  const resumeJSX = totalCommande && (
    <div className={`small text-muted d-flex flex-wrap ${isMobile ? 'pb-2 px-1' : 'mb-3'}`} style={{ columnGap: '1rem', rowGap: 2 }}>
      <span>Commandé : <strong style={{ color: 'var(--bs-body-color)' }}>{totalCommande}</strong></span>
      {totalRestant && <span>Restant : <strong style={{ color: '#dc2626' }}>{totalRestant}</strong></span>}
    </div>
  );

  // Pastille « Brouillons », placée juste après « En cours »
  const pastilleBrouillons = () => {
    const actif = vueBrouillons;
    return (
      <button type="button" role="tab" aria-selected={actif}
        className="btn btn-sm rounded-pill d-flex align-items-center gap-2 fw-semibold flex-shrink-0 text-nowrap"
        style={{
          border: `1px solid ${actif ? '#d97706' : 'rgba(245,158,11,0.6)'}`,
          background: actif ? '#d97706' : 'rgba(245,158,11,0.08)', color: actif ? '#fff' : '#b45309',
        }}
        onClick={() => choisirStatut('brouillons')}>
        <FontAwesomeIcon icon={faFilePen} /> Brouillons
        <span className="badge rounded-pill" style={{ background: actif ? 'rgba(255,255,255,0.25)' : 'rgba(245,158,11,0.2)', color: 'inherit' }}>{brouillons.length}</span>
      </button>
    );
  };

  const pastillesJSX = (
    <div className={`d-flex gap-2 ${isMobile ? 'flex-nowrap pb-2' : 'flex-wrap mb-3'}`} role="tablist" aria-label="Statut des commandes" ref={pastillesRef}
      style={isMobile ? ligneDefilante : undefined}>
      {FILTRES_STATUT.map(f => {
        const actif = statut === f.val;
        const n = commandes.filter(f.test).length;
        return (
          <React.Fragment key={f.val}>
          <button type="button" role="tab" aria-selected={actif}
            className="btn btn-sm rounded-pill d-flex align-items-center gap-2 fw-semibold flex-shrink-0 text-nowrap"
            style={{
              border: `1px solid ${actif ? '#00a881' : 'var(--bs-border-color)'}`,
              background: actif ? '#00a881' : 'var(--bs-body-bg)', color: actif ? '#fff' : 'var(--bs-body-color)',
            }}
            onClick={() => choisirStatut(f.val)}>
            {f.label}
            <span className="badge rounded-pill" style={{ background: actif ? 'rgba(255,255,255,0.25)' : 'var(--bs-secondary-bg)', color: 'inherit' }}>{n}</span>
          </button>
          {f.val === 'en-cours' && brouillons.length > 0 && pastilleBrouillons()}
          </React.Fragment>
        );
      })}
    </div>
  );

  const filtresJSX = isMobile ? (
    // Téléphone : suite de la barre de recherche collée (même carte) ; fournisseur et lieu côte à
    // côte, la carte part avec la liste quand on fait défiler (le bouton « Filtres » y ramène)
    <div className="card border-0 shadow-sm mb-3" style={STYLE_CARTE_SOUS_BARRE}>
      <div className="card-body px-3 pb-3 pt-1">
        <div className="row g-2">
          <div className="col-6">
            <AutocompleteFiltre options={nomsFournisseurs} value={filtreFournisseur}
              onChange={(v) => { setFiltreFournisseur(v); setNbAffichees(PAR_PAGE); }} placeholder="Fournisseurs" />
          </div>
          <div className="col-6">{selectLieu}</div>
          {filtreActif && <div className="col-12">{boutonReinitialiser}</div>}
        </div>
      </div>
    </div>
  ) : (
    <div className="card border-0 shadow-sm mb-3" style={{ borderRadius: 14, flexShrink: 0 }}>
      <div className="card-body p-3">
        {pastillesJSX}
        {resumeJSX}
        <div className="row g-2 align-items-center">
          <div className="col-md-4">{champRecherche}</div>
          <div className="col-md">
            <AutocompleteFiltre options={nomsFournisseurs} value={filtreFournisseur}
              onChange={(v) => { setFiltreFournisseur(v); setNbAffichees(PAR_PAGE); }} placeholder="Tous les fournisseurs" />
          </div>
          <div className="col-md">{selectLieu}</div>
          {filtreActif && <div className="col-md-auto">{boutonReinitialiser}</div>}
        </div>
      </div>
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      {/* ── Titre ── */}
      {/* Titre ; le bouton reste en haut à droite, même sur téléphone */}
      <div className="d-flex align-items-start justify-content-between mb-3 gap-2" style={{ flexShrink: 0 }}>
        <div className="flex-grow-1 min-w-0">
          <h4 className="fw-bold mb-1" style={{ color: 'var(--bs-body-color)' }}>
            <FontAwesomeIcon icon={faClipboardList} className="me-2" style={{ color: '#00d4aa' }} />
            Commandes
          </h4>
          <p className="text-muted small mb-0">
            {commandes.length} commande(s) · {nbEnCours} en cours
            {/* Téléphone : sans le lien vers les fournisseurs (déjà dans le menu) */}
            {!isMobile && <> · <Link to={ROUTES.fournisseurs}>{fournisseurs.length} fournisseur(s)</Link></>}
          </p>
        </div>
        <button type="button" className="btn text-white d-flex align-items-center gap-2 flex-shrink-0"
          style={{ background: '#00d4aa', borderRadius: 10 }} onClick={() => setModalForm({ commande: null, fournisseur: null })}>
          <FontAwesomeIcon icon={faPlus} /> Nouvelle<span className="d-none d-sm-inline">commande</span>
        </button>
      </div>

      {commandesIndisponibles && (
        <div className="d-flex align-items-center gap-2 flex-wrap small px-3 py-2 mb-3 rounded-3"
          style={{ background: 'rgba(245,158,11,0.12)', color: '#92400e', flexShrink: 0 }}>
          <span className="flex-grow-1">
            {commandesIndisponibles === 'lectureSeule' ? 'La liste des commandes n\'est pas disponible en lecture seule.' : (<>
              <strong>Hors ligne ou serveur injoignable</strong> : la liste des commandes n'est pas disponible.
              Vous pouvez quand même passer une commande : elle sera gardée dans les brouillons, à valider quand la connexion revient.
            </>)}
          </span>
          <button type="button" className="btn btn-sm btn-light" onClick={() => { setChargement(true); charger(); }}>
            Réessayer
          </button>
        </div>
      )}

      {!isMobile && filtresJSX}
      {/* Téléphone : statuts au-dessus de la recherche, hors de la zone qui défile (toujours visibles) */}
      {isMobile && (commandes.length > 0 || brouillons.length > 0) && <div style={{ flexShrink: 0 }}>{pastillesJSX}{!vueBrouillons && resumeJSX}</div>}

      {/* ── Liste (seule zone qui défile ; sur téléphone les filtres défilent avec elle) ── */}
      <div ref={zoneRef} style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', minHeight: 0 }}>
        {isMobile && commandes.length > 0 && !vueBrouillons && (<>
          {/* Recherche collée en haut + bouton « Filtres » pour revenir aux filtres (comme les autres pages) */}
          <BarreRechercheCollante nbFiltresActifs={nbFiltresActifs} zoneRef={zoneRef} cibleRef={carteFiltresRef}>
            {champRecherche}
          </BarreRechercheCollante>
          <div ref={carteFiltresRef}>{filtresJSX}</div>
        </>)}
        {vueBrouillons ? (
          <div className="row g-3" style={{ paddingBottom: '1rem' }}>
            <div className="col-12">
              <div className="small px-3 py-2 rounded-3" style={{ background: 'rgba(245,158,11,0.10)', color: '#92400e' }}>
                Gardées sur cet appareil seulement : rien n'est envoyé au serveur tant que vous ne validez pas.
                Elles sont perdues si les données du navigateur sont effacées.
              </div>
            </div>
            {brouillons.map(b => (
              <div key={b.id} className="col-12 col-lg-6">
                <div className="card border-0 shadow-sm h-100 d-flex flex-row overflow-hidden" role="button" tabIndex={0}
                  style={{ borderRadius: 14, cursor: 'pointer', border: '1.5px dashed #f59e0b' }}
                  onClick={() => setResumeBrouillon(b)}
                  onKeyDown={(e) => { if (e.key === 'Enter') setResumeBrouillon(b); }}>
                  <div className="flex-shrink-0 d-flex align-items-center justify-content-center"
                    style={{ width: isMobile ? 96 : 132, background: 'var(--bs-secondary-bg)' }}>
                    {b.imageUrl
                      ? <img src={imageOptimisee(b.imageUrl, 400)} alt="" loading="lazy" className="w-100 h-100" style={{ objectFit: 'contain' }} />
                      : <FontAwesomeIcon icon={faFilePen} size="2x" style={{ color: '#d97706', opacity: 0.6 }} />}
                  </div>
                  <div className="flex-grow-1 min-w-0 d-flex flex-column gap-1" style={{ padding: '10px 12px' }}>
                    <div className="d-flex align-items-start justify-content-between gap-2">
                      <div className="fw-bold text-truncate" style={{ color: 'var(--bs-body-color)', fontSize: 'var(--txt-lg)' }}>
                        {b.produitNom || 'Produit non choisi'}
                      </div>
                      <span className="badge flex-shrink-0" style={{ background: 'rgba(245,158,11,0.15)', color: '#b45309', fontSize: 'var(--txt-xs)' }}>
                        {b.commandeId ? 'Modification' : 'Brouillon'}
                      </span>
                    </div>
                    <div className="small text-muted text-truncate">
                      <FontAwesomeIcon icon={faTruck} className="me-1" style={{ fontSize: 11 }} />
                      {b.fournisseurNom || 'Fournisseur'} · {fmtDH(b.updatedAt)}
                    </div>
                    {b.quantite && <div className="small text-muted">{b.quantite} {b.unite}</div>}
                    {/* Une seule ligne : « Supprimer » en icône seule pour que les trois tiennent */}
                    <div className="d-flex gap-2 mt-auto pt-1 flex-nowrap" onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
                      <button type="button" className="btn btn-sm flex-shrink-0 d-flex align-items-center justify-content-center"
                        title="Supprimer le brouillon" aria-label="Supprimer le brouillon"
                        style={{ background: 'rgba(239,68,68,0.12)', color: '#ef4444', width: 36 }}
                        onClick={() => setConfirmSupprBrouillon(b)}>
                        <FontAwesomeIcon icon={faTrash} />
                      </button>
                      <button type="button" className="btn btn-sm flex-fill d-flex align-items-center justify-content-center gap-1" title="Modifier le brouillon"
                        style={{ background: 'rgba(59,130,246,0.12)', color: '#2563eb', minWidth: 0, flex: '1 1 0' }}
                        onClick={() => ouvrirBrouillon(b)}>
                        <FontAwesomeIcon icon={faFilePen} />Modifier
                      </button>
                      <button type="button" className="btn btn-sm flex-fill d-flex align-items-center justify-content-center gap-1 text-white"
                        style={{ background: '#00d4aa', minWidth: 0, flex: '1 1 0' }} title="Enregistrer la commande sur le serveur"
                        onClick={() => ouvrirBrouillon(b, true)}>
                        <FontAwesomeIcon icon={faCheck} />Valider
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : filtrees.length === 0 ? (
          <div className="text-center py-5 text-muted">
            <FontAwesomeIcon icon={faBoxOpen} size="3x" className="mb-3 d-block mx-auto" style={{ color: '#cbd5e1' }} />
            {commandes.length === 0 ? (
              <>
                <p>{commandesIndisponibles ? 'Commandes non chargées' : 'Aucune commande fournisseur pour le moment'}</p>
                <button type="button" className="btn text-white" style={{ background: '#00d4aa', borderRadius: 10 }}
                  onClick={() => setModalForm({ commande: null, fournisseur: null })}>
                  <FontAwesomeIcon icon={faPlus} className="me-2" />Passer une première commande
                </button>
              </>
            ) : filtreActif || statut !== 'toutes'
              ? 'Aucune commande pour ces filtres'
              : 'Aucune commande'}
          </div>
        ) : (
          <div className="row g-3" style={{ paddingBottom: '1rem' }}>
            {affichees.map(c => {
              // « En cours » désigne ici en attente + partielle (pastille) : la carte dit « Livraison partielle »
              const cfg  = c.statut === 'EN_COURS'
                ? { ...STATUTS.EN_COURS, label: 'Livraison partielle' }
                : (STATUTS[c.statut] || STATUTS.EN_ATTENTE);
              const commandee = c.quantiteCommandee || 0;
              const livree = c.quantiteLivree || 0;
              const pct  = commandee > 0 ? Math.min(100, Math.round((livree / commandee) * 100)) : 0;
              const reste = commandee - livree;
              const image = imageDe(c);
              return (
                <div key={c.id} className="col-12 col-lg-6 col-carte-commande">
                  {/* Carte : grande photo sur toute la hauteur à gauche, infos à droite */}
                  <div className="card border-0 shadow-sm h-100 d-flex flex-row overflow-hidden" role="button" tabIndex={0}
                    style={{ borderRadius: 14, cursor: 'pointer', minHeight: isMobile ? 100 : 132 }}
                    onClick={() => setModalDetailId(c.id)}
                    onKeyDown={(e) => { if (e.key === 'Enter') setModalDetailId(c.id); }}>
                    {/* Photo entière, au format des photos produits (3:2, comme les cartes de la Boutique) */}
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
                      {/* Fournisseur : seul son nom mène à sa fiche (souligné au survol) ; la date
                          reste du simple texte — un clic dessus ouvre le détail comme le reste de la carte */}
                      <div className="small d-flex align-items-center gap-1 min-w-0" style={{ color: 'var(--bs-secondary-color)' }}>
                        <FontAwesomeIcon icon={faTruck} className="flex-shrink-0" style={{ fontSize: 11 }} />
                        <button type="button" className="btn btn-link p-0 border-0 small text-truncate lien-fournisseur"
                          style={{ color: 'inherit', fontSize: 'inherit', minWidth: 0 }}
                          title={`Voir les commandes de ${nomFournisseur(c)}`}
                          onClick={(e) => { e.stopPropagation(); navigate(ROUTES.fournisseur(c.fournisseurId)); }}
                          onKeyDown={(e) => e.stopPropagation()}>
                          {nomFournisseur(c)}
                        </button>
                        <span className="flex-shrink-0">
                          · {isMobile ? fmtDH(c.createdAt).split(' ')[0].slice(0, 5) : fmtDH(c.createdAt).split(' ')[0]}
                        </span>
                      </div>
                      <div className="progress mt-1" style={{ height: 6, borderRadius: 3 }}>
                        <div className="progress-bar" style={{ width: `${pct}%`, background: c.statut === 'LIVREE' ? '#16a34a' : '#00d4aa' }} />
                      </div>
                      {!isMobile && (
                        <div className="text-muted" style={{ fontSize: 'var(--txt-sm)' }}>{livree} / {commandee} {c.unite} · {pct}%</div>
                      )}
                      <div className="d-flex align-items-center justify-content-between flex-wrap gap-1 column-gap-2 mt-auto pt-1">
                        {reste > 0
                          ? <span className="small" style={{ color: '#dc2626' }}>{isMobile ? 'Reste' : 'Restant :'} {reste} {c.unite}</span>
                          : <span className="small text-muted">{isMobile ? `${livree} / ${commandee} ${c.unite}` : ''}</span>}
                        {/* Téléphone : le statut passe en bas (place pour le nom) ; le lieu est dans le détail */}
                        {isMobile ? (
                          <span className="badge flex-shrink-0" style={{ background: cfg.bg, color: cfg.color, fontSize: 'var(--txt-xs)' }}>
                            {c.statut === 'EN_COURS' ? 'Partielle' : cfg.label}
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
            {filtrees.length > nbAffichees && (
              <div className="col-12 text-center">
                <button type="button" className="btn btn-light" onClick={() => setNbAffichees(n => n + PAR_PAGE)}>
                  Afficher plus ({filtrees.length - nbAffichees} restante{filtrees.length - nbAffichees > 1 ? 's' : ''})
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Fenêtres (les mêmes que la fiche d'un fournisseur) ── */}
      {modalForm && (
        <ModalCommande key={modalForm.brouillon ? `${modalForm.brouillon.id}-${!!modalForm.valider}` : 'form'}
          commande={modalForm.commande} brouillon={modalForm.brouillon || null} validerAuto={!!modalForm.valider}
          fournisseur={modalForm.fournisseur} fournisseurs={fournisseurs}
          onFermer={() => setModalForm(null)}
          onSucces={() => { setModalForm(null); charger(); }} />
      )}
      {modalDetail && (
        <ModalDetailCommande
          commande={modalDetail}
          produit={produitDe(modalDetail)}
          onFermer={() => setModalDetailId(null)}
          onActualiser={charger}
          onModifier={() => {
            const f = fournisseurs.find(x => x.id === modalDetail.fournisseurId) || { id: modalDetail.fournisseurId, nom: nomFournisseur(modalDetail) };
            setModalDetailId(null);
            setModalForm({ commande: modalDetail, fournisseur: f });
          }}
          onSupprimer={() => { setModalDetailId(null); setConfirmSupprId(modalDetail.id); }}
        />
      )}
      {resumeBrouillon && (
        <ModalResumeBrouillonCommande
          brouillon={resumeBrouillon}
          onFermer={() => setResumeBrouillon(null)}
          onModifier={() => { ouvrirBrouillon(resumeBrouillon); setResumeBrouillon(null); }}
          onValider={() => { ouvrirBrouillon(resumeBrouillon, true); setResumeBrouillon(null); }}
          onSupprimer={() => { setConfirmSupprBrouillon(resumeBrouillon); setResumeBrouillon(null); }}
        />
      )}
      {confirmSupprBrouillon && (
        <ModalConfirmation
          message={`Supprimer le brouillon "${confirmSupprBrouillon.produitNom || 'sans nom'}" ? Il n'a jamais été envoyé : il sera perdu.`}
          onConfirmer={() => { supprimerBrouillon('commandes', confirmSupprBrouillon.id); setConfirmSupprBrouillon(null); toast.success('Brouillon supprimé'); }}
          onAnnuler={() => setConfirmSupprBrouillon(null)}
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
    </div>
  );
};

export default Commandes;
