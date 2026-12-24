// Page Factures — historique + modal création/modification
import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useOutletContext, useSearchParams, useLocation, useNavigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPlus, faSpinner, faSearch, faReceipt, faChevronLeft, faChevronRight, faTimes, faFilter, faFilePen, faCheck, faTrash } from '@fortawesome/free-solid-svg-icons';
import { clientsAPI, produitsAPI, magasinAPI, facturesAPI, estMisEnAttente, invalidateCache } from '@/services/api';
import { fmtDH } from '@/utils/pdf';
import { useParametres } from '@/context/ParametresContext';
import { toast } from 'react-toastify';
import ModalConfirmation from '@/components/common/ModalConfirmation';
import ModalFacture from '@/pages/factures/modals/ModalFacture';
import ModalDetailFacture from '@/pages/factures/modals/ModalDetailFacture';
import ModalRemiseFacture from '@/pages/factures/modals/ModalRemiseFacture';
import ModalResumeBrouillon from '@/pages/factures/modals/ModalResumeBrouillon';
import { resteAPayer } from '@/utils/factures';
import { libellePayee, dateCourteFacture } from '@/pages/factures/constants';
import useIsMobile from '@/hooks/useIsMobile';
import useDepots, { nomDepot } from '@/hooks/useDepots';
import { useBrouillons, supprimerBrouillon } from '@/services/brouillons';

const PAR_PAGE = 50;

// ── Page principale ───────────────────────────────────────────────────────────
const Factures = () => {
  const { formatMontant } = useParametres();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  // Facture ouverte depuis les dettes d'un client (« Voir la facture ») : la fermer ramène
  // directement à ces dettes, au lieu de laisser sur la liste des factures. Ouverte depuis
  // cette page, la fermeture reste sur la liste des factures, comme avant.
  const retourDettes = useRef(!!location.state?.retourDettes);
  // Mobile : liste des factures un niveau plus petite, avec la date sur la ligne des produits
  const isMobile = useIsMobile();

  const [clients, setClients]   = useState([]);
  const [produits, setProduits] = useState([]);
  // Magasin à plusieurs dépôts (plan A.3) : nom du dépôt affiché dans la recherche de produits
  const { acces } = useOutletContext() || {};
  const { depots, nomPrincipal } = useDepots(acces);
  const produitsAvecDepot = useMemo(() => (depots.length === 0 ? produits : produits.map(p => (
    p._source === 'magasin' ? { ...p, _depotNom: nomDepot(depots, p.depotId, nomPrincipal) } : p
  ))), [produits, depots, nomPrincipal]);
  const [factures, setFactures] = useState([]);
  const [chargement, setChargement] = useState(true);
  // Liste des factures non reçue : null | 'serveur' (hors connexion, serveur injoignable, limite
  // atteinte…) | 'lectureSeule' (essai ou abonnement terminé)
  const [facturesIndisponibles, setFacturesIndisponibles] = useState(null);
  const [recherche, setRecherche] = useState('');
  const [montantMin, setMontantMin] = useState(0);
  const [montantMax, setMontantMax] = useState(null); // null = pas de plafond (suit le max des factures)
  // Jour choisi dans le calendrier (AAAA-MM-JJ, heure locale) — vide = toutes les dates
  const [dateJour, setDateJour] = useState('');

  const [modalForm, setModalForm]         = useState(null);
  // Brouillons (gardés sur l'appareil) : liste affichée à la place des factures, et brouillon
  // ouvert dans la fenêtre de facture ({ brouillon, valider })
  const brouillons = useBrouillons('factures');
  const [vue, setVue] = useState('factures'); // 'factures' | 'brouillons'
  const [modalBrouillon, setModalBrouillon] = useState(null);
  const [confirmSupprBrouillon, setConfirmSupprBrouillon] = useState(null);
  const [resumeBrouillon, setResumeBrouillon] = useState(null); // brouillon affiché en lecture seule
  const [factureDetail, setFactureDetail] = useState(null);
  const [modalRemise, setModalRemise]     = useState(null);
  const [confirmSuppr, setConfirmSuppr]   = useState(null);
  const [enSuppression, setEnSuppression] = useState(false);
  const [page, setPage] = useState(1);
  const scrollRef = useRef(null);

  // Chaque liste est chargée séparément : sans connexion, la liste des factures (pas gardée sur
  // l'appareil) manque, mais clients et produits viennent de la copie de l'appareil — on peut
  // encore saisir une facture, gardée en brouillon jusqu'au retour de la connexion.
  const charger = async () => {
    const [cRes, bRes, mRes, fRes] = await Promise.allSettled([
      clientsAPI.getAll(),
      produitsAPI.getAll(),
      magasinAPI.getAll(),
      facturesAPI.getAll(),
    ]);
    const donnees = (r) => (r.status === 'fulfilled' && Array.isArray(r.value?.data) ? r.value.data : null);
    setClients(donnees(cRes) || []);
    setProduits([
      ...(donnees(bRes) || []).map(p => ({ ...p, _source: 'boutique' })),
      ...(donnees(mRes) || []).map(p => ({ ...p, _source: 'magasin' })),
    ].sort((a, b) => a.nom?.localeCompare(b.nom, 'fr')));
    if (donnees(fRes)) { setFactures(donnees(fRes)); setFacturesIndisponibles(null); }
    else setFacturesIndisponibles(fRes.reason?.lectureSeule ? 'lectureSeule' : 'serveur');
    const manquants = [
      !donnees(cRes) && 'clients',
      !donnees(bRes) && 'produits de la boutique',
      !donnees(mRes) && 'produits du magasin',
    ].filter(Boolean);
    if (manquants.length) {
      toast.error(`Non chargés (jamais ouverts avec connexion sur cet appareil) : ${manquants.join(', ')}`,
        { toastId: 'factures-chargement' });
    }
    setChargement(false);
  };

  useEffect(() => { charger(); }, []);

  // Ouvrir automatiquement la facture ciblée par ?id= (ex: depuis les dettes)
  useEffect(() => {
    const id = searchParams.get('id');
    if (!id || factures.length === 0) return;
    const f = factures.find(x => x.id === id);
    if (f) {
      setFactureDetail(f);
      setSearchParams({}, { replace: true }); // nettoyer l'URL
    }
  }, [searchParams, factures]); // eslint-disable-line

  // Facture ouverte depuis les dettes d'un client : une fois l'action terminée (ou annulée), retour
  // à ces dettes. Renvoie true si la page est quittée.
  const revenirAuxDettes = () => {
    if (!retourDettes.current) return false;
    retourDettes.current = false;
    navigate(-1);
    return true;
  };

  const apresSucces = (data) => {
    setFactures(prev => {
      const idx = prev.findIndex(f => f.id === data.id);
      if (idx >= 0) { const n = [...prev]; n[idx] = data; return n; }
      return [data, ...prev];
    });
    setModalForm(null);
    invalidateCache('produits', 'magasin');
    window.dispatchEvent(new CustomEvent('gestrack:stock-updated'));
  };

  const supprimer = async () => {
    if (!confirmSuppr) return;
    setEnSuppression(true);
    try {
      const reponse = await facturesAPI.delete(confirmSuppr.id);
      if (estMisEnAttente(reponse)) return; // pas encore enregistré côté serveur
      toast.success('Facture supprimée');
      setFactures(prev => prev.filter(f => f.id !== confirmSuppr.id));
      setConfirmSuppr(null);
      invalidateCache('produits', 'magasin');
      window.dispatchEvent(new CustomEvent('gestrack:stock-updated'));
      revenirAuxDettes();
    } catch {
      toast.error('Erreur lors de la suppression');
    } finally {
      setEnSuppression(false);
    }
  };

  const montantMaxPossible = useMemo(() => Math.max(0, ...factures.map(f => f.montantTotal || 0)), [factures]);
  const montantMaxEffectif = montantMax ?? montantMaxPossible;

  const facturesFiltrees = useMemo(() => {
    const t = recherche.toLowerCase().trim();
    return factures.filter(f => {
      if (t && !(
        f.numero?.toLowerCase().includes(t) ||
        `${f.clientPrenom} ${f.clientNom}`.toLowerCase().includes(t) ||
        f.clientTelephone?.includes(t)
      )) return false;
      if (dateJour) {
        const d = new Date(f.createdAt);
        if (isNaN(d)) return false;
        const jour = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        if (jour !== dateJour) return false;
      }
      const m = f.montantTotal || 0;
      return m >= montantMin && m <= montantMaxEffectif;
    });
  }, [factures, recherche, montantMin, montantMaxEffectif, dateJour]);

  const filtresActifs = recherche || dateJour || montantMin > 0 || (montantMax !== null && montantMax < montantMaxPossible);
  const reinitialiserFiltres = () => { setRecherche(''); setDateJour(''); setMontantMin(0); setMontantMax(null); setPage(1); };

  const totalPages   = Math.max(1, Math.ceil(facturesFiltrees.length / PAR_PAGE));
  const pageCourante = Math.min(page, totalPages);
  const facturesPag  = facturesFiltrees.slice((pageCourante - 1) * PAR_PAGE, pageCourante * PAR_PAGE);

  // Plus aucun brouillon : retour à la liste des factures
  useEffect(() => { if (vue === 'brouillons' && brouillons.length === 0) setVue('factures'); }, [vue, brouillons.length]);

  // Remonte la liste en haut à chaque changement de page — sinon le clic sur « suivant »,
  // fait tout en bas, laisse la vue sur le bas de la nouvelle page.
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [pageCourante]);

  if (chargement) return (
    <div className="d-flex justify-content-center align-items-center" style={{ height: 300 }}>
      <FontAwesomeIcon icon={faSpinner} spin size="2x" style={{ color: '#00d4aa' }} />
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>

      {/* Titre fixe */}
      <div style={{ flexShrink: 0 }}>
        <div className="d-flex align-items-center justify-content-between mb-3 flex-wrap gap-2">
          <div>
            <h4 className="fw-bold mb-1" style={{ color: 'var(--bs-body-color)' }}>
              <FontAwesomeIcon icon={faReceipt} className="me-2" style={{ color: '#00d4aa' }} />
              Factures
            </h4>
            <p className="text-muted small mb-0">
              {facturesIndisponibles ? 'Liste des factures indisponible' : `${factures.length} facture(s) au total`}
            </p>
          </div>
          <button className="ms-auto btn text-white d-flex align-items-center gap-2"
            style={{ background: '#00d4aa', borderRadius: 10 }}
            onClick={() => setModalForm('new')}>
            <FontAwesomeIcon icon={faPlus} /> Nouvelle facture
          </button>
        </div>

        {facturesIndisponibles && (
          <div className="d-flex align-items-center gap-2 flex-wrap small px-3 py-2 mb-2 rounded-3"
            style={{ background: 'rgba(245,158,11,0.12)', color: '#92400e' }}>
            <span className="flex-grow-1">
              {facturesIndisponibles === 'lectureSeule' ? 'La liste des factures n\'est pas disponible en lecture seule.' : (<>
                <strong>Hors ligne ou serveur injoignable</strong> : la liste des factures n'est pas disponible.
                Vous pouvez quand même créer une facture : elle sera gardée dans les brouillons, à valider quand la connexion revient.
              </>)}
            </span>
            <button type="button" className="btn btn-sm btn-light" onClick={() => { setChargement(true); charger(); }}>
              Réessayer
            </button>
          </div>
        )}

        {/* Factures enregistrées / brouillons gardés sur l'appareil */}
        {brouillons.length > 0 && (
          <div className="d-flex gap-2 mb-2" role="tablist" aria-label="Factures ou brouillons">
            {[
              { val: 'factures',   label: 'Factures',   n: factures.length },
              { val: 'brouillons', label: 'Brouillons', n: brouillons.length, icone: faFilePen },
            ].map(o => {
              const actif = vue === o.val;
              const couleur = o.val === 'brouillons' ? '#d97706' : '#00a881';
              return (
                <button key={o.val} type="button" role="tab" aria-selected={actif}
                  className="btn btn-sm rounded-pill d-flex align-items-center gap-2 fw-semibold text-nowrap"
                  style={{
                    border: `1px solid ${actif ? couleur : 'var(--bs-border-color)'}`,
                    background: actif ? couleur : 'var(--bs-body-bg)', color: actif ? '#fff' : 'var(--bs-body-color)',
                  }}
                  onClick={() => setVue(o.val)}>
                  {o.icone && <FontAwesomeIcon icon={o.icone} />}
                  {o.label}
                  <span className="badge rounded-pill" style={{ background: actif ? 'rgba(255,255,255,0.25)' : 'var(--bs-secondary-bg)', color: 'inherit' }}>{o.n}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Barre de recherche + filtres date et montant */}
        {factures.length > 0 && vue === 'factures' && (
          <div className="row g-2 align-items-end mb-2">
            <div className="col-12 col-lg-4">
              <div className="input-group">
                <span className="input-group-text bg-body-secondary border-end-0">
                  <FontAwesomeIcon icon={faSearch} className="text-muted" style={{ fontSize: 'var(--txt-md)' }} />
                </span>
                <input type="text" className="form-control border-start-0"
                  placeholder="Rechercher par N°, client, téléphone..."
                  value={recherche} onChange={e => { setRecherche(e.target.value); setPage(1); }} />
                {recherche && (
                  <button className="btn btn-light border" onClick={() => setRecherche('')}>
                    <FontAwesomeIcon icon={faTimes} style={{ fontSize: 'var(--txt-base)' }} />
                  </button>
                )}
              </div>
            </div>
            <div className="col-12 col-md-4 col-lg-3">
              <label className="form-label small text-muted mb-0">Date</label>
              <div className="input-group">
                <input type="date" className="form-control" value={dateJour}
                  onChange={e => { setDateJour(e.target.value); setPage(1); }} />
                {dateJour && (
                  <button className="btn btn-light border" title="Toutes les dates"
                    onClick={() => { setDateJour(''); setPage(1); }}>
                    <FontAwesomeIcon icon={faTimes} style={{ fontSize: 'var(--txt-base)' }} />
                  </button>
                )}
              </div>
            </div>
            {montantMaxPossible > 0 && (
              <>
                <div className="col-6 col-md">
                  <label className="form-label small text-muted mb-0">
                    <FontAwesomeIcon icon={faFilter} className="me-1" />Min : <strong>{formatMontant(montantMin)}</strong>
                  </label>
                  <input type="range" className="form-range range-vert d-block" min={0} max={montantMaxPossible} step={1000}
                    style={{ '--vert-fin': `${montantMaxPossible ? montantMin / montantMaxPossible * 100 : 0}%` }}
                    value={montantMin}
                    onChange={e => { setMontantMin(Math.min(+e.target.value, montantMaxEffectif)); setPage(1); }} />
                </div>
                <div className="col-6 col-md">
                  <label className="form-label small text-muted mb-0">Max : <strong>{formatMontant(montantMaxEffectif)}</strong></label>
                  <input type="range" className="form-range range-vert d-block" min={0} max={montantMaxPossible} step={1000}
                    style={{ '--vert-debut': `${montantMaxPossible ? montantMaxEffectif / montantMaxPossible * 100 : 100}%`, '--vert-fin': '100%' }}
                    value={montantMaxEffectif}
                    onChange={e => {
                      const v = Math.max(+e.target.value, montantMin);
                      setMontantMax(v >= montantMaxPossible ? null : v);
                      setPage(1);
                    }} />
                </div>
              </>
            )}
            {filtresActifs && (
              <div className="col-12 col-md-auto">
                <button className="btn d-flex align-items-center gap-1"
                  style={{ background: 'rgba(239,68,68,0.12)', color: '#ef4444' }}
                  onClick={reinitialiserFiltres}>
                  <FontAwesomeIcon icon={faFilter} style={{ fontSize: 'var(--txt-sm)' }} /> Réinitialiser
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Zone scrollable — historique */}
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', paddingTop: '0.25rem' }}>
        {vue === 'brouillons' ? (
          <div className="card border-0 shadow-sm" style={{ borderRadius: 14, overflow: 'hidden', flex: '0 1 auto', minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            <div className="small px-3 px-sm-4 py-2" style={{ background: 'rgba(245,158,11,0.10)', color: '#92400e', flexShrink: 0 }}>
              Gardés sur cet appareil seulement : ni envoyés au serveur, ni retirés du stock.
              Ils sont perdus si les données du navigateur sont effacées.
            </div>
            <div style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', overflowX: 'hidden' }}>
              {brouillons.map((b, i) => {
                const nomClient = `${b.clientPrenom || ''} ${b.clientNom || ''}`.trim() || 'Client non choisi';
                const titre = b.numero ? `${b.numero} (modification)` : 'Brouillon';
                // Même présentation qu'une vraie facture (icône, numéro, client, nombre de produits
                // et date, montant à droite), avec les actions du brouillon en dessous
                const boutons = (
                  <div className={`d-flex gap-2 ${isMobile ? 'mt-2' : 'flex-shrink-0'}`} onClick={e => e.stopPropagation()}>
                    <button type="button" className="btn btn-sm flex-fill d-flex align-items-center justify-content-center gap-1" title="Supprimer le brouillon"
                      style={{ background: 'rgba(239,68,68,0.12)', color: '#ef4444', minWidth: 0, ...(isMobile && { flex: '1 1 0' }) }}
                      onClick={() => setConfirmSupprBrouillon(b)}>
                      <FontAwesomeIcon icon={faTrash} />Supprimer
                    </button>
                    <button type="button" className="btn btn-sm flex-fill d-flex align-items-center justify-content-center gap-1" title="Modifier le brouillon"
                      style={{ background: 'rgba(59,130,246,0.12)', color: '#2563eb', minWidth: 0, ...(isMobile && { flex: '1 1 0' }) }}
                      onClick={() => setModalBrouillon({ brouillon: b, valider: false })}>
                      <FontAwesomeIcon icon={faFilePen} />Modifier
                    </button>
                    <button type="button" className="btn btn-sm flex-fill d-flex align-items-center justify-content-center gap-1 text-white"
                      style={{ background: '#00d4aa', minWidth: 0, ...(isMobile && { flex: '1 1 0' }) }} title="Enregistrer la facture sur le serveur"
                      onClick={() => setModalBrouillon({ brouillon: b, valider: true })}>
                      <FontAwesomeIcon icon={faCheck} />Valider
                    </button>
                  </div>
                );
                return (
                  <div key={b.id}
                    className={`px-2 px-sm-4 ${isMobile ? '' : 'py-2'}`}
                    style={{
                      borderBottom: i < brouillons.length - 1 ? '1px solid var(--bs-border-color)' : 'none',
                      ...(isMobile && { paddingTop: 10, paddingBottom: 10 }),
                      cursor: 'pointer',
                    }}
                    onClick={() => setResumeBrouillon(b)}>
                    <div className="d-flex align-items-center gap-2">
                      {/* Icône */}
                      <div className="d-flex align-items-center justify-content-center rounded-circle flex-shrink-0"
                        style={{ width: isMobile ? 28 : 34, height: isMobile ? 28 : 34, background: 'rgba(245,158,11,0.15)' }}>
                        <FontAwesomeIcon icon={faFilePen} style={{ color: '#d97706', fontSize: isMobile ? 'var(--txt-base)' : 'var(--txt-lg)' }} />
                      </div>

                      {/* Infos principales */}
                      <div className="flex-grow-1 min-w-0">
                        <div className="fw-semibold" style={{ color: 'var(--bs-body-color)', ...(isMobile && { fontSize: 'var(--txt-base)', lineHeight: 1.3 }) }}>
                          {titre}
                          <span className="text-muted fw-normal ms-1 d-none d-sm-inline">· {nomClient}</span>
                        </div>
                        <div className="text-muted d-sm-none text-truncate" style={{ fontSize: 'var(--txt-sm)', lineHeight: 1.3 }}>{nomClient}</div>
                        <div className="text-muted" style={{ fontSize: isMobile ? 'var(--txt-xs)' : 'var(--txt-sm)' }}>
                          {b.nbProduits || 0} produit(s) · {isMobile ? dateCourteFacture(b.updatedAt) : fmtDH(b.updatedAt)}
                        </div>
                      </div>

                      {!isMobile && boutons}

                      {/* Montant + état */}
                      <div className="text-end flex-shrink-0">
                        <div className="fw-bold" style={{ color: '#1d4ed8', ...(isMobile && { fontSize: 'var(--txt-md)' }) }}>{formatMontant(b.montantTotal || 0)}</div>
                        <div style={{ fontSize: isMobile ? 'var(--txt-xs)' : 'var(--txt-sm)', color: '#d97706' }}>Non envoyée</div>
                      </div>
                    </div>
                    {isMobile && boutons}
                  </div>
                );
              })}
            </div>
          </div>
        ) : factures.length === 0 && facturesIndisponibles === 'serveur' ? (
          <div className="text-center py-5 text-muted">
            <FontAwesomeIcon icon={faReceipt} size="3x" className="mb-3 d-block mx-auto" style={{ color: '#cbd5e1' }} />
            <p>Factures non chargées (pas de connexion)</p>
            <button className="btn text-white" style={{ background: '#00d4aa', borderRadius: 10 }}
              onClick={() => setModalForm('new')}>
              <FontAwesomeIcon icon={faPlus} className="me-2" /> Nouvelle facture (brouillon)
            </button>
          </div>
        ) : factures.length === 0 ? (
          <div className="text-center py-5 text-muted">
            <FontAwesomeIcon icon={faReceipt} size="3x" className="mb-3 d-block" style={{ color: '#cbd5e1' }} />
            <p>Aucune facture créée pour le moment</p>
            <button className="btn text-white" style={{ background: '#00d4aa', borderRadius: 10 }}
              onClick={() => setModalForm('new')}>
              <FontAwesomeIcon icon={faPlus} className="me-2" /> Créer la première facture
            </button>
          </div>
        ) : (
          <div className="card border-0 shadow-sm" style={{ borderRadius: 14, overflow: 'hidden', flex: '0 1 auto', minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            {/* Liste — seule partie qui défile, la pagination reste visible en bas */}
            <div ref={scrollRef} style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto', overflowX: 'hidden' }}>
            {facturesFiltrees.length === 0 && (
              <div className="text-center py-4 text-muted small">Aucune facture ne correspond aux filtres</div>
            )}
            {facturesPag.map((f, i) => (
              <div key={f.id}
                className={`d-flex align-items-center gap-2 px-2 px-sm-4 ${isMobile ? '' : 'py-2'}`}
                style={{
                  borderBottom: i < facturesPag.length - 1 ? '1px solid var(--bs-border-color)' : 'none',
                  // Mobile : un peu d'air entre les factures (pas de classe py-2 : son !important l'emporterait)
                  ...(isMobile && { paddingTop: 10, paddingBottom: 10 }),
                  cursor: 'pointer',
                }}
                onClick={() => setFactureDetail(f)}>
                {/* Icône */}
                <div className="d-flex align-items-center justify-content-center rounded-circle flex-shrink-0"
                  style={{ width: isMobile ? 28 : 34, height: isMobile ? 28 : 34, background: '#e8f5f3' }}>
                  <FontAwesomeIcon icon={faReceipt} style={{ color: '#00a881', fontSize: isMobile ? 'var(--txt-base)' : 'var(--txt-lg)' }} />
                </div>

                {/* Infos principales */}
                <div className="flex-grow-1 min-w-0">
                  {/* Numéro — toujours visible */}
                  <div className="fw-semibold" style={{ color: 'var(--bs-body-color)', ...(isMobile && { fontSize: 'var(--txt-base)', lineHeight: 1.3 }) }}>
                    {f.numero}
                    {/* Nom client — même ligne sur desktop */}
                    <span className="text-muted fw-normal ms-1 d-none d-sm-inline">
                      · {(f.clientPrenom || f.clientNom)
                          ? `${f.clientPrenom || ''} ${f.clientNom || ''}`.trim()
                          : 'Client non renseigné'}
                    </span>
                  </div>
                  {/* Nom client — ligne séparée sur mobile */}
                  <div className="text-muted d-sm-none text-truncate" style={{ fontSize: 'var(--txt-sm)', lineHeight: 1.3 }}>
                    {(f.clientPrenom || f.clientNom)
                      ? `${f.clientPrenom || ''} ${f.clientNom || ''}`.trim()
                      : 'Client non renseigné'}
                  </div>
                  {/* Sous-infos */}
                  <div className="d-flex align-items-center gap-2">
                    <span className="text-muted" style={{ fontSize: isMobile ? 'var(--txt-xs)' : 'var(--txt-sm)' }}>
                      {(f.lignes || []).length} produit(s)
                      {/* Mobile : date courte sur la même ligne (la carte garde 3 lignes) */}
                      {isMobile && f.createdAt && <> · {dateCourteFacture(f.createdAt)}</>}
                    </span>
                    <span className="text-muted d-none d-sm-inline" style={{ fontSize: 'var(--txt-sm)' }}>
                      · {fmtDH(f.createdAt)}
                    </span>
                  </div>
                </div>

                {/* Montant + statut */}
                <div className="text-end flex-shrink-0">
                  <div className="fw-bold" style={{ color: '#1d4ed8', ...(isMobile && { fontSize: 'var(--txt-md)' }) }}>{formatMontant(f.montantTotal)}</div>
                  <div style={{ fontSize: isMobile ? 'var(--txt-xs)' : 'var(--txt-sm)', color: resteAPayer(f) > 0 ? '#ea580c' : '#16a34a' }}>
                    {resteAPayer(f) > 0 ? `Reste : ${formatMontant(resteAPayer(f))}` : `✓ ${libellePayee(f.moyensPaiement)}`}
                  </div>
                </div>
              </div>
            ))}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="d-flex align-items-center justify-content-between px-2 px-sm-4 py-2 border-top"
                style={{ flexShrink: 0 }}>
                <span className="text-muted small">Page {pageCourante}/{totalPages}</span>
                <div className="d-flex gap-1">
                  <button className="btn btn-sm btn-light" disabled={pageCourante === 1} onClick={() => setPage(p => p - 1)}>
                    <FontAwesomeIcon icon={faChevronLeft} />
                  </button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1)
                    .filter(p => Math.abs(p - pageCourante) <= 2)
                    .map(p => (
                      <button key={p} className={`btn btn-sm ${p === pageCourante ? 'text-white' : 'btn-light'}`}
                        style={p === pageCourante ? { background: '#00d4aa' } : {}}
                        onClick={() => setPage(p)}>{p}</button>
                    ))}
                  <button className="btn btn-sm btn-light" disabled={pageCourante === totalPages} onClick={() => setPage(p => p + 1)}>
                    <FontAwesomeIcon icon={faChevronRight} />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal création / modification */}
      {modalForm !== null && (
        <ModalFacture
          factureToEdit={modalForm === 'new' ? null : modalForm}
          clients={clients}
          produits={produitsAvecDepot}
          onFermer={() => { setModalForm(null); revenirAuxDettes(); }}
          onSucces={(data) => { apresSucces(data); revenirAuxDettes(); }}
        />
      )}

      {/* Brouillon rouvert (à modifier ou à valider) */}
      {modalBrouillon && (
        <ModalFacture
          key={`${modalBrouillon.brouillon.id}-${modalBrouillon.valider}`}
          brouillon={modalBrouillon.brouillon}
          validerAuto={modalBrouillon.valider}
          factureToEdit={modalBrouillon.brouillon.factureId
            ? factures.find(f => f.id === modalBrouillon.brouillon.factureId) || null
            : null}
          clients={clients}
          produits={produitsAvecDepot}
          onFermer={() => setModalBrouillon(null)}
          onSucces={(data) => { apresSucces(data); setModalBrouillon(null); }}
        />
      )}

      {resumeBrouillon && (
        <ModalResumeBrouillon
          brouillon={resumeBrouillon}
          formatMontant={formatMontant}
          onFermer={() => setResumeBrouillon(null)}
          onModifier={() => { setModalBrouillon({ brouillon: resumeBrouillon, valider: false }); setResumeBrouillon(null); }}
          onValider={() => { setModalBrouillon({ brouillon: resumeBrouillon, valider: true }); setResumeBrouillon(null); }}
          onSupprimer={() => { setConfirmSupprBrouillon(resumeBrouillon); setResumeBrouillon(null); }}
        />
      )}

      {confirmSupprBrouillon && (
        <ModalConfirmation
          message="Supprimer ce brouillon ? La facture n'a jamais été envoyée : elle sera perdue."
          onConfirmer={() => { supprimerBrouillon('factures', confirmSupprBrouillon.id); setConfirmSupprBrouillon(null); toast.success('Brouillon supprimé'); }}
          onAnnuler={() => setConfirmSupprBrouillon(null)}
        />
      )}

      {/* Modal détails */}
      {factureDetail && (
        <ModalDetailFacture
          facture={factureDetail}
          onFermer={() => { if (!revenirAuxDettes()) setFactureDetail(null); }}
          // Action (Modifier, Remise, Supprimer) : la fenêtre de détail se ferme sans quitter la
          // page, sinon le retour aux dettes empêcherait la fenêtre de l'action de s'ouvrir
          onMasquer={() => setFactureDetail(null)}
          onModifier={(f) => setModalForm(f)}
          onSupprimer={(f) => setConfirmSuppr(f)}
          onAppliquerRemise={(f) => setModalRemise(f)}
          formatMontant={formatMontant}
        />
      )}

      {/* Modal remise (après coup, sur une facture existante) */}
      {modalRemise && (
        <ModalRemiseFacture
          facture={modalRemise}
          onFermer={() => { setModalRemise(null); revenirAuxDettes(); }}
          onSucces={(data) => { apresSucces(data); setModalRemise(null); revenirAuxDettes(); }}
          formatMontant={formatMontant}
        />
      )}

      {/* Confirmation suppression */}
      {confirmSuppr && (
        <ModalConfirmation
          message={`Supprimer la facture ${confirmSuppr.numero} ?${confirmSuppr.detteId ? ' La dette associée sera également supprimée.' : ''} Cette action est irréversible.`}
          onConfirmer={supprimer}
          chargement={enSuppression}
          onAnnuler={() => { setConfirmSuppr(null); revenirAuxDettes(); }}
        />
      )}
    </div>
  );
};

export default Factures;
