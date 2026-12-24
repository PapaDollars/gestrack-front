// Modal : création / modification d'une facture
import React, { useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faSpinner, faUser, faReceipt, faCheck, faTimes, faBoxOpen, faChevronUp, faChevronDown, faFilePen } from '@fortawesome/free-solid-svg-icons';
import { facturesAPI, estMisEnAttente, estServeurInjoignable } from '@/services/api';
import { sousUnites, psParUnite } from '@/services/unites';
import { useParametres } from '@/context/ParametresContext';
import { toast } from 'react-toastify';
import ModalConfirmation from '@/components/common/ModalConfirmation';
import TableauRupture from '@/pages/factures/components/TableauRupture';
import { MOYENS } from '@/pages/factures/constants';
import RepartitionPaiement, { calculerRepartition } from '@/components/common/RepartitionPaiement';
import RechercheClient from '@/pages/factures/components/RechercheClient';
import RechercheProduit from '@/pages/factures/components/RechercheProduit';
import useClavierReduitPage from '@/hooks/useClavierReduitPage';
import useClavierOuvert from '@/hooks/useClavierOuvert';
import { useAutoBrouillon } from '@/services/brouillons';

// Boutons « haut / bas de la facture » : visibles seulement à plus de SEUIL_DEFILEMENT px du bord
const SEUIL_DEFILEMENT = 80;
const styleBoutonDefilement = (plein) => ({
  width: 40, height: 40, borderRadius: '50%', cursor: 'pointer', pointerEvents: 'auto',
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  border: plein ? 'none' : '2px solid #00d4aa',
  background: plein ? '#00d4aa' : 'var(--bs-body-bg)',
  color: plein ? '#fff' : '#00d4aa',
  boxShadow: '0 4px 14px rgba(0,0,0,0.18)',
});

// ── Modal création / modification ─────────────────────────────────────────────
// brouillon : facture gardée sur l'appareil (voir services/brouillons) à rouvrir ; validerAuto :
// l'envoyer tout de suite au serveur (bouton « Valider » de la liste des brouillons) — mêmes
// vérifications et fenêtres (doublon, stock insuffisant) qu'une facture saisie normalement.
const ModalFacture = ({ factureToEdit = null, brouillon = null, validerAuto = false, clients, produits, onFermer, onSucces }) => {
  const { formatMontant } = useParametres();
  // Android : le clavier ne fait plus glisser « Client / Ajouter un produit » hors de l'écran
  useClavierReduitPage();
  // Clavier affiché (téléphone) : pied de la fenêtre masqué, toute la hauteur pour la saisie
  const clavierOuvert = useClavierOuvert();

  const [client, setClient]           = useState(null);
  const [lignes, setLignes]           = useState([]);
  // Zone qui défile (corps de la fenêtre) et boutons haut / bas à afficher
  const corpsRef = useRef(null);
  const [defilement, setDefilement] = useState({ haut: false, bas: false });
  const majDefilement = () => {
    const el = corpsRef.current;
    if (!el) return;
    const resteEnBas = el.scrollHeight - el.clientHeight - el.scrollTop;
    const haut = el.scrollTop > SEUIL_DEFILEMENT;
    const bas = resteEnBas > SEUIL_DEFILEMENT;
    setDefilement(prev => (prev.haut === haut && prev.bas === bas ? prev : { haut, bas }));
  };
  // Le contenu change de hauteur (produit ajouté, remise, avance…) : boutons recalculés
  useEffect(majDefilement);
  const defilerVers = (position) => corpsRef.current?.scrollTo({
    top: position === 'haut' ? 0 : corpsRef.current.scrollHeight, behavior: 'smooth',
  });
  const [avecDette, setAvecDette]       = useState(false); // false = facture simple par défaut
  const [avance, setAvance]             = useState('');
  const [avanceActive, setAvanceActive] = useState(false);
  const [moyenPaiement, setMoyen]       = useState('especes');
  // Facture payée sans dette : part Orange Money / MTN, le reste en espèces
  // (≠ moyen de l'avance ci-dessus)
  const [paiementOM, setPaiementOM]     = useState('');
  const [paiementMTN, setPaiementMTN]   = useState('');
  const [remise, setRemise]             = useState('');
  const [remiseActive, setRemiseActive] = useState(false);
  const [remiseMotif, setRemiseMotif]   = useState('');
  const [envoi, setEnvoi]               = useState(false);
  const [confirmDoublon, setConfirmDoublon] = useState(null); // { message, payload }
  const [confirmRupture, setConfirmRupture] = useState(null); // { message, lignesInsuffisantes, payload }
  // Fermeture d'une facture gardée automatiquement en brouillon : la garder ou la supprimer ?
  const [confirmFermeture, setConfirmFermeture] = useState(false);
  // Pré-remplissage (modification ou brouillon) terminé : l'enregistrement automatique peut démarrer
  const [pret, setPret] = useState(!factureToEdit && !brouillon);

  // Pré-remplir si modification
  useEffect(() => {
    if (!factureToEdit || brouillon) return;
    const c = clients.find(x => x.id === factureToEdit.clientId) || null;
    setClient(c);
    // Anciennes factures (créées avant le choix d'unité) : quantite était toujours en
    // pièces — on le retrouve ici en absence de unite/quantitePs explicites.
    setLignes((factureToEdit.lignes || []).map(l => {
      const produit = produits.find(p => p.id === l.produitId && p._source === l.source) || null;
      const unite = l.unite || 'ps';
      return {
        ...l, _cle: l.produitId + (l.source || ''), _produit: produit,
        unite, uniteOptions: sousUnites(produit?.unitePrincipale || produit?.unite || unite),
        quantitePs: l.quantitePs ?? l.quantite,
      };
    }));
    // Case « Créer une dette » cochée seulement si la facture a réellement une dette ou une
    // avance — pas sur son ancien « reste » : les factures simples étaient enregistrées avec un
    // reste égal à leur total, et les modifier aurait créé une dette par erreur.
    setAvecDette(!!factureToEdit.detteId || factureToEdit.avance > 0);
    setAvance(factureToEdit.avance > 0 ? String(factureToEdit.avance) : '');
    setAvanceActive(factureToEdit.avance > 0);
    setMoyen(factureToEdit.moyenPaiement || 'especes');
    setPaiementOM(factureToEdit.paiements?.om > 0 ? String(factureToEdit.paiements.om) : '');
    setPaiementMTN(factureToEdit.paiements?.mtn > 0 ? String(factureToEdit.paiements.mtn) : '');
    setRemise(factureToEdit.remise > 0 ? String(factureToEdit.remise) : '');
    setRemiseActive(factureToEdit.remise > 0);
    setRemiseMotif(factureToEdit.remiseMotif || '');
    setPret(true);
  }, [factureToEdit]); // eslint-disable-line

  // Pré-remplir depuis un brouillon (client et produits retrouvés dans les listes à jour)
  useEffect(() => {
    if (!brouillon) return;
    const e = brouillon.etat || {};
    setClient(clients.find(x => x.id === e.client?.id) || e.client || null);
    setLignes((e.lignes || []).map(l => {
      const produit = produits.find(p => p.id === l.produitId && p._source === l.source) || null;
      return {
        ...l, _cle: l.produitId + (l.source || ''), _produit: produit,
        uniteOptions: sousUnites(produit?.unitePrincipale || produit?.unite || l.unite || 'ps'),
      };
    }));
    setAvecDette(!!e.avecDette);
    setAvance(e.avance || '');
    setAvanceActive(!!e.avanceActive);
    setMoyen(e.moyenPaiement || 'especes');
    setPaiementOM(e.paiementOM || '');
    setPaiementMTN(e.paiementMTN || '');
    setRemise(e.remise || '');
    setRemiseActive(!!e.remiseActive);
    setRemiseMotif(e.remiseMotif || '');
    setPret(true);
  }, [brouillon]); // eslint-disable-line

  // Sous-total des produits — la remise ne touche jamais aux lignes/au stock, elle ne
  // réduit que le total final facturé (et donc le bénéfice global, pas le prix du produit).
  const sousTotal    = lignes.reduce((s, l) => s + l.sousTotal, 0);
  const remiseNum    = Math.min(sousTotal, Math.max(0, parseFloat(remise) || 0));
  const montantTotal = Math.max(0, sousTotal - remiseNum);
  const avanceNum    = parseFloat(avance) || 0;
  const resteADoit   = Math.max(0, montantTotal - avanceNum);

  // ── Brouillon (gardé sur cet appareil, jamais envoyé au serveur ni retiré du stock) ──
  const etatBrouillon = {
    client: client ? {
      id: client.id, nom: client.nom, prenom: client.prenom, telephone: client.telephone,
      profession: client.profession, photo: client.photo || null,
    } : null,
    lignes: lignes.map(({ _cle, _produit, uniteOptions, ...l }) => l),
    avecDette, avance, avanceActive, moyenPaiement, paiementOM, paiementMTN,
    remise, remiseActive, remiseMotif,
  };
  const construireBrouillon = () => ({
    factureId: factureToEdit?.id || null,
    numero: factureToEdit?.numero || null,
    clientNom: client?.nom || '',
    clientPrenom: client?.prenom || '',
    montantTotal,
    nbProduits: lignes.length,
    etat: etatBrouillon,
  });
  // Enregistrement automatique à chaque changement (dès qu'il y a un client ou un produit)
  const auto = useAutoBrouillon({
    type: 'factures',
    idInitial: brouillon?.id || null,
    pret,
    contenu: !!client || lignes.length > 0,
    signature: JSON.stringify(etatBrouillon),
    construire: construireBrouillon,
  });

  // quantite/prixUnitaire sont toujours exprimés dans l'unité choisie (l.unite) — c'est ce
  // qui s'affiche et s'imprime sur la facture. quantitePs (toujours en pièces) est calculé en
  // parallèle et c'est lui seul qu'utilise le serveur pour vérifier/retirer le stock réel.
  // Champs « Qté » de chaque ligne (par clé) et ligne mise en évidence un instant
  const qteRefs = useRef({});
  const [ligneEnEvidence, setLigneEnEvidence] = useState(null);

  // Produit déjà dans la facture : pas d'ajout ni d'incrément automatique — on fait défiler
  // jusqu'à sa ligne et on place le curseur dans sa quantité (contenu sélectionné, prêt à
  // être retapé), avec un bref surlignage pour la repérer.
  // Défilement calculé à la main dans le corps de la fenêtre (et non scrollIntoView) : le haut
  // de la ligne arrive juste sous le bloc fixe « Client / Ajouter un produit », sans être caché
  // dessous ni faire défiler la page derrière (problème vu sur mobile). scrollPaddingTop fait
  // respecter ce même décalage quand le téléphone recadre le champ à l'ouverture du clavier.
  const enTeteRef = useRef(null);
  const minuteurs = useRef([]);
  useEffect(() => () => minuteurs.current.forEach(clearTimeout), []);
  const allerALaLigne = (cle) => {
    // Un nouveau choix annule les actions encore en attente du choix précédent
    minuteurs.current.forEach(clearTimeout);
    minuteurs.current = [];
    const plusTard = (fn, ms) => minuteurs.current.push(setTimeout(fn, ms));

    const decalage = () => (enTeteRef.current?.offsetHeight || 0) + 8;
    // Écart entre le haut de la ligne et l'endroit voulu (juste sous le bloc fixe)
    const ecart = () => {
      const champ = qteRefs.current[cle];
      const corps = corpsRef.current;
      if (!champ || !corps) return 0;
      const carte = champ.closest('[data-ligne]') || champ;
      return carte.getBoundingClientRect().top - corps.getBoundingClientRect().top - decalage();
    };
    const positionner = (doux) => {
      const corps = corpsRef.current;
      if (!corps) return;
      corps.style.scrollPaddingTop = `${decalage()}px`;
      corps.scrollTo({ top: corps.scrollTop + ecart(), behavior: doux ? 'smooth' : 'auto' });
    };
    // Recale sans animation si le défilement doux a été interrompu (clavier qui s'ouvre, etc.)
    const verifier = () => { if (Math.abs(ecart()) > 4) positionner(false); };

    positionner(true);
    plusTard(() => {
      const champ = qteRefs.current[cle];
      if (champ) { champ.focus({ preventScroll: true }); champ.select(); }
      verifier();
    }, 350);
    plusTard(verifier, 800); // après l'ouverture du clavier sur téléphone
    setLigneEnEvidence(cle);
    plusTard(() => setLigneEnEvidence(c => (c === cle ? null : c)), 1600);
  };

  // Ligne à atteindre : traitée APRÈS l'affichage, quand la liste de recherche est refermée
  // (sinon la position est calculée avec la liste ouverte, qui décale tout de ~260 px).
  // `n` change à chaque choix : re-choisir le même produit relance bien le défilement.
  const [cible, setCible] = useState(null);
  useEffect(() => {
    if (!cible) return undefined;
    const id = requestAnimationFrame(() => allerALaLigne(cible.cle));
    return () => cancelAnimationFrame(id);
  }, [cible]); // eslint-disable-line

  const ajouterProduit = (p) => {
    const cle = p.id + p._source;
    setCible({ cle, n: Date.now() });
    if (lignes.some(l => l._cle === cle)) return;
    setLignes(prev => {
      if (prev.some(l => l._cle === cle)) return prev;
      // Par défaut en pièces — une vente est très majoritairement au détail (quelques
      // unités), pas par ballo/douzaine ; l'unité principale du produit ne sert qu'au
      // stock, pas au mode de vente habituel. Les autres unités restent choisissables.
      const uniteParDefaut = 'ps';
      const ratio = psParUnite(uniteParDefaut, p);
      const prixUnitaire = (p.prixVente || 0) * ratio;
      // Ajouté en bas de la liste, juste au-dessus des totaux (visibles en même temps)
      return [...prev, {
        _cle: cle, _produit: p, produitId: p.id, source: p._source,
        nom: p.nom, image: p.image || null,
        unite: uniteParDefaut, uniteOptions: sousUnites(p.unitePrincipale || p.unite || 'ps'),
        prixUnitaire, prixOriginal: prixUnitaire,
        quantite: 1, quantitePs: ratio, sousTotal: prixUnitaire,
      }];
    });
  };

  const majQte = (cle, val) => {
    const q = val === '' ? '' : Math.max(1, parseInt(val) || 1);
    setLignes(prev => prev.map(l => l._cle === cle
      ? { ...l, quantite: q, quantitePs: q === '' ? 0 : q * psParUnite(l.unite, l._produit), sousTotal: (q === '' ? 0 : q * l.prixUnitaire) }
      : l));
  };

  const majPrix = (cle, val) => {
    const px = val === '' ? '' : Math.max(0, parseFloat(val) || 0);
    setLignes(prev => prev.map(l => l._cle === cle ? { ...l, prixUnitaire: px, sousTotal: (px === '' ? 0 : l.quantite * px) } : l));
  };

  // Changer d'unité recalcule le prix par défaut (prix de vente de base × ratio de la
  // nouvelle unité) et la quantité en pièces — la quantité saisie, elle, reste telle quelle.
  const majUnite = (cle, nouvelleUnite) => {
    setLignes(prev => prev.map(l => {
      if (l._cle !== cle) return l;
      const ratio = psParUnite(nouvelleUnite, l._produit);
      const prixParPiece = l._produit?.prixVente || 0;
      const prixUnitaire = prixParPiece * ratio;
      const q = l.quantite === '' ? '' : l.quantite;
      return {
        ...l, unite: nouvelleUnite,
        prixUnitaire, prixOriginal: prixUnitaire,
        quantitePs: q === '' ? 0 : q * ratio,
        sousTotal: q === '' ? 0 : q * prixUnitaire,
      };
    }));
  };

  // Envoi effectif — séparé de soumettre() pour être réutilisable telle quelle quand on
  // confirme vouloir créer une facture malgré l'avertissement de doublon potentiel.
  const envoyerFacture = async (payload) => {
    // sansFileAttente : serveur injoignable → gardée en brouillon (voir gererInjoignable)
    const r = factureToEdit
      ? await facturesAPI.update(factureToEdit.id, payload, { sansFileAttente: true })
      : await facturesAPI.create(payload, { sansFileAttente: true });
    // Envoyée (ou mise en file d'attente, qui la rejouera seule) : le brouillon n'a plus lieu
    // d'être, sinon la valider une seconde fois créerait un doublon
    auto.terminer();
    if (estMisEnAttente(r)) return; // pas encore enregistré côté serveur
    const data = r.data;
    toast.success(factureToEdit
      ? 'Facture modifiée'
      : `Facture ${data.numero} créée${data.detteId ? ' · dette générée' : ''}`);
    onSucces(data);
  };

  // Pas de connexion / serveur injoignable : rien n'est arrivé au serveur, la facture est gardée
  // en brouillon pour être validée au retour de la connexion. Renvoie true si c'était le cas.
  const gererInjoignable = (err) => {
    if (!estServeurInjoignable(err)) return false;
    if (auto.sauver()) {
      toast.warning('Serveur injoignable : la facture est gardée dans les brouillons. Validez-la depuis « Brouillons » quand la connexion revient.',
        { autoClose: 8000 });
      onFermer();
    } else {
      toast.error("Serveur injoignable, et brouillon non enregistré (stockage du navigateur plein)");
    }
    return true;
  };

  const soumettre = async () => {
    if (!client) { toast.error('Veuillez sélectionner un client'); return; }
    if (lignes.length === 0) { toast.error('Ajoutez au moins un produit'); return; }
    if (!avecDette && calculerRepartition(montantTotal, paiementOM, paiementMTN).depasse) {
      toast.error('Orange Money + MTN dépasse le total de la facture'); return;
    }
    const payload = {
      clientId: client?.id || null,
      clientNom: client?.nom || '',
      clientPrenom: client?.prenom || '',
      clientTelephone: client?.telephone || '',
      lignes: lignes.map(({ _cle, _produit, uniteOptions, ...l }) => l),
      montantTotal,
      remise: remiseNum,
      remiseMotif: remiseNum > 0 ? remiseMotif : '',
      avance: avecDette ? avanceNum : 0,
      moyenPaiement: avecDette && avanceNum > 0 ? moyenPaiement : null,
      ...(!avecDette && { paiements: { om: paiementOM || 0, mtn: paiementMTN || 0 } }),
      sansDette: !avecDette,
    };
    setEnvoi(true);
    try {
      await envoyerFacture(payload);
    } catch (err) {
      if (gererInjoignable(err)) return;
      // La création (pas la modification) vérifie côté serveur qu'une facture identique n'a
      // pas déjà été enregistrée dans les 30 dernières secondes — on redemande confirmation
      // au lieu de bloquer, au cas où une seconde vente identique serait vraiment voulue.
      if (!factureToEdit && err.response?.status === 409 && err.response?.data?.doublonPotentiel) {
        setConfirmDoublon({ message: err.response.data.message, payload });
      } else if (err.response?.status === 409 && err.response?.data?.ruptureStock) {
        const lignesInsuffisantes = err.response.data.lignesInsuffisantes || [];
        const n = lignesInsuffisantes.length;
        setConfirmRupture({
          message: `Stock insuffisant pour ${n > 1 ? `${n} produits` : 'ce produit'}. Voulez-vous enregistrer la facture sans ${n > 1 ? 'ces produits' : 'ce produit'} ?`,
          lignesInsuffisantes, payload,
        });
      } else {
        toast.error(err.response?.data?.message || 'Erreur');
      }
    } finally {
      setEnvoi(false);
    }
  };

  // Brouillon : gardé sur cet appareil seulement, rien n'est envoyé au serveur ni retiré du stock
  const garderEnBrouillon = () => {
    if (!client && lignes.length === 0) { toast.error('Choisissez un client ou ajoutez un produit'); return; }
    if (!auto.sauver()) {
      toast.error("Brouillon non enregistré : l'espace de stockage du navigateur est plein");
      return;
    }
    toast.success('Facture gardée en brouillon sur cet appareil (non envoyée)');
    onFermer();
  };

  // Annuler / fermer : une facture gardée automatiquement pendant cette saisie n'est pas jetée
  // sans le demander (« Garder » par défaut, y compris en touchant à côté de la fenêtre)
  const fermer = () => {
    if (envoi) return;
    auto.vider();
    if (auto.creeIci.current && auto.idRef.current) setConfirmFermeture(true);
    else onFermer();
  };

  // « Valider » depuis la liste des brouillons : envoi automatique une fois le formulaire rempli
  const validationLancee = useRef(false);
  useEffect(() => {
    if (!validerAuto || !brouillon || validationLancee.current || lignes.length === 0) return;
    validationLancee.current = true;
    soumettre();
  }, [lignes]); // eslint-disable-line

  const confirmerMalgreDoublon = async () => {
    if (!confirmDoublon) return;
    setEnvoi(true);
    try {
      await envoyerFacture({ ...confirmDoublon.payload, confirmerDoublon: true });
      setConfirmDoublon(null);
    } catch (err) {
      if (!gererInjoignable(err)) toast.error(err.response?.data?.message || 'Erreur');
    } finally {
      setEnvoi(false);
    }
  };

  // Enregistre la facture en retirant les produits en rupture de stock signalés par le
  // serveur — le sous-total/total est recalculé sur les lignes restantes.
  const confirmerSansRupture = async () => {
    if (!confirmRupture) return;
    const exclues = new Set(confirmRupture.lignesInsuffisantes.map(l => `${l.produitId}__${l.source}`));
    const lignesRestantes = confirmRupture.payload.lignes.filter(l => !exclues.has(`${l.produitId}__${l.source}`));
    if (lignesRestantes.length === 0) {
      toast.error('Tous les produits de cette facture sont en rupture de stock.');
      setConfirmRupture(null);
      return;
    }
    const sousTotalRestant = lignesRestantes.reduce((s, l) => s + l.sousTotal, 0);
    const remiseAjustee = Math.min(sousTotalRestant, confirmRupture.payload.remise || 0);
    const nouveauPayload = {
      ...confirmRupture.payload,
      lignes: lignesRestantes,
      montantTotal: Math.max(0, sousTotalRestant - remiseAjustee),
      remise: remiseAjustee,
    };
    setEnvoi(true);
    try {
      await envoyerFacture(nouveauPayload);
      setLignes(prev => prev.filter(l => !exclues.has(l._cle)));
      setConfirmRupture(null);
    } catch (err) {
      if (!gererInjoignable(err)) toast.error(err.response?.data?.message || 'Erreur');
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <>
    <div className="modal d-block" style={{ background: 'rgba(0,0,0,0.5)', zIndex: 1050 }}>
      <div className="modal-dialog modal-lg modal-fullscreen-sm-down modal-dialog-scrollable">
        <div className="modal-content border-0" style={{ borderRadius: 16, background: 'var(--bs-body-bg)' }}>

          <div className="modal-header border-0 px-4 pt-4 pb-2">
            <h5 className="fw-bold mb-0" style={{ color: 'var(--bs-body-color)' }}>
              <FontAwesomeIcon icon={faReceipt} className="me-2" style={{ color: '#00d4aa' }} />
              {factureToEdit ? `Modifier ${factureToEdit.numero}` : 'Nouvelle facture'}
              {brouillon && (
                <span className="badge ms-2 align-middle" style={{ background: 'rgba(245,158,11,0.15)', color: '#b45309', fontSize: 'var(--txt-xs)' }}>
                  Brouillon
                </span>
              )}
            </h5>
            <button className="btn btn-light btn-sm rounded-circle ms-auto" onClick={fermer}>
              <FontAwesomeIcon icon={faTimes} />
            </button>
          </div>

          <div ref={corpsRef} onScroll={majDefilement}
            className="modal-body px-4 pt-0 d-flex flex-column gap-3" style={{ minHeight: '50vh' }}>

            {/* Client et ajout de produit — fixés en haut pendant que la liste des produits défile */}
            <div ref={enTeteRef} className="d-flex flex-column gap-3 pt-2 pb-3"
              style={{ position: 'sticky', top: 0, zIndex: 5, background: 'var(--bs-body-bg)',
                borderBottom: lignes.length > 0 ? '1px solid var(--bs-border-color)' : 'none' }}>

            {/* Client */}
            <div>
              <label className="form-label small fw-semibold text-muted mb-1">
                <FontAwesomeIcon icon={faUser} className="me-1" /> Client *
              </label>
              {client ? (
                <div className="d-flex align-items-center gap-3 p-2 rounded-2" style={{ background: 'var(--bs-secondary-bg)' }}>
                  {client.photo
                    ? <img src={client.photo} alt="" className="rounded-circle flex-shrink-0" style={{ width: 34, height: 34, objectFit: 'cover' }} />
                    : <div className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0 fw-bold text-white"
                        style={{ width: 34, height: 34, background: '#00d4aa', fontSize: 'var(--txt-base)' }}>
                        {client.prenom?.[0]}{client.nom?.[0]}
                      </div>}
                  <div className="flex-grow-1">
                    <div className="fw-semibold" style={{ color: 'var(--bs-body-color)', fontSize: 'var(--txt-lg)' }}>{client.prenom} {client.nom}</div>
                    <div className="text-muted small">{client.profession} · {client.telephone}</div>
                  </div>
                  <button className="btn btn-sm btn-light rounded-circle" onClick={() => setClient(null)}>
                    <FontAwesomeIcon icon={faTimes} style={{ fontSize: 'var(--txt-xs)' }} />
                  </button>
                </div>
              ) : (
                <RechercheClient clients={clients} onSelect={setClient} />
              )}
            </div>

            {/* Recherche produit */}
            <div>
              <label className="form-label small fw-semibold text-muted mb-1">
                <FontAwesomeIcon icon={faBoxOpen} className="me-1" /> Ajouter un produit
              </label>
              <RechercheProduit produits={produits} onAjouter={ajouterProduit} />
            </div>
            </div>

            {/* Lignes */}
            {lignes.length > 0 && (
              <div>
                <div className="small fw-bold text-muted text-uppercase mb-2" style={{ letterSpacing: 1 }}>
                  Produits ({lignes.length})
                </div>
                <div className="d-flex flex-column gap-2">
                  {lignes.map(l => (
                    <div key={l._cle} data-ligne className="p-3 rounded-3"
                      style={{
                        background: 'var(--bs-secondary-bg)', transition: 'box-shadow .3s',
                        boxShadow: ligneEnEvidence === l._cle ? '0 0 0 3px rgba(0,212,170,0.6)' : 'none',
                      }}>
                      <div className="d-flex align-items-center gap-2 mb-2">
                        {l.image
                          ? <img src={l.image} alt="" className="rounded flex-shrink-0" style={{ width: 38, height: 38, objectFit: 'contain' }} />
                          : <div className="rounded d-flex align-items-center justify-content-center flex-shrink-0"
                              style={{ width: 38, height: 38, background: '#e8f5f3' }}>
                              <FontAwesomeIcon icon={faBoxOpen} style={{ color: '#00a881', fontSize: 'var(--txt-lg)' }} />
                            </div>}
                        <div className="flex-grow-1 min-w-0">
                          <div className="fw-semibold text-truncate" style={{ color: 'var(--bs-body-color)', fontSize: 'var(--txt-md)' }}>{l.nom}</div>
                          <div className="text-muted" style={{ fontSize: 'var(--txt-sm)' }}>{l.source === 'magasin' ? 'Magasin' : 'Boutique'}</div>
                        </div>
                        <button className="btn btn-sm flex-shrink-0"
                          style={{ background: 'rgba(239,68,68,0.12)', color: '#ef4444', borderRadius: 8 }}
                          onClick={() => setLignes(prev => prev.filter(x => x._cle !== l._cle))}>
                          <FontAwesomeIcon icon={faTimes} style={{ fontSize: 'var(--txt-sm)' }} />
                        </button>
                      </div>
                      <div className="row g-2 align-items-center">
                        {/* Mobile : Qté + Unité sur une ligne, Prix unitaire + Sous-total sur la suivante */}
                        {/* Quantité — champ libre */}
                        <div className="col-6 col-sm-auto">
                          <label className="form-label small text-muted mb-1">Qté</label>
                          <input type="number" inputMode="numeric" min="1" className="form-control text-center"
                            ref={(el) => { if (el) qteRefs.current[l._cle] = el; else delete qteRefs.current[l._cle]; }}
                            style={{ minWidth: 60, fontSize: 16 }}
                            value={l.quantite}
                            onChange={e => majQte(l._cle, e.target.value)} />
                        </div>
                        {/* Unité — même produit vendable en pièce, douzaine, ballo... */}
                        <div className="col-6 col-sm-auto">
                          <label className="form-label small text-muted mb-1">Unité</label>
                          <select className="form-select" style={{ minWidth: 70, fontSize: 16 }}
                            value={l.unite} onChange={e => majUnite(l._cle, e.target.value)}>
                            {(l.uniteOptions || ['ps']).map(u => <option key={u} value={u}>{u}</option>)}
                          </select>
                        </div>
                        {/* Prix unitaire */}
                        <div className="col-7 col-sm">
                          <label className="form-label small text-muted mb-1">Prix unitaire</label>
                          <div className="input-group">
                            <input type="number" inputMode="numeric" min="0" className="form-control" style={{ fontSize: 16, minWidth: 0 }}
                              value={l.prixUnitaire}
                              onChange={e => majPrix(l._cle, e.target.value)} />
                            <span className="input-group-text" style={{ fontSize: 'var(--txt-sm)' }}>FCFA</span>
                          </div>
                        </div>
                        {/* Sous-total */}
                        <div className="col-5 col-sm-auto text-end">
                          <label className="form-label small text-muted mb-1">Sous-total</label>
                          <div className="fw-bold text-nowrap" style={{ color: '#1d4ed8', fontSize: 'var(--txt-lg)' }}>{formatMontant(l.sousTotal)}</div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Récapitulatif */}
            {lignes.length > 0 && (<>
              <div className="p-3 rounded-3 border" style={{ borderColor: 'var(--bs-border-color)' }}>

                {/* Remise — optionnelle, réduit uniquement le total facturé (pas le prix des
                    produits ni le stock) ; le manque à gagner sort du bénéfice, pas de la vente */}
                {!remiseActive ? (
                  <button type="button" className="btn btn-sm w-100 mb-2"
                    style={{ background: 'rgba(245,158,11,0.12)', color: '#d97706', borderRadius: 8, border: '1.5px dashed #f59e0b' }}
                    onClick={() => setRemiseActive(true)}>
                    − Appliquer une remise
                  </button>
                ) : (
                  <div className="mb-2">
                    <div className="d-flex justify-content-between align-items-center mb-1">
                      <span className="text-muted small">Sous-total</span>
                      <span className="small">{formatMontant(sousTotal)}</span>
                    </div>
                    <div className="d-flex align-items-center justify-content-between mb-1">
                      <label className="form-label small fw-semibold text-muted mb-0">Remise</label>
                      <button type="button" className="btn btn-sm p-0"
                        style={{ color: '#ef4444', fontSize: 'var(--txt-sm)', background: 'none', border: 'none' }}
                        onClick={() => { setRemiseActive(false); setRemise(''); setRemiseMotif(''); }}>
                        Retirer
                      </button>
                    </div>
                    <div className="input-group input-group-sm mb-2">
                      <input type="number" inputMode="numeric" min="0" max={sousTotal} className="form-control" placeholder="0"
                        autoFocus value={remise} onChange={e => setRemise(e.target.value)} />
                      <span className="input-group-text">FCFA</span>
                    </div>
                    <input type="text" className="form-control form-control-sm" placeholder="Motif (optionnel)"
                      value={remiseMotif} onChange={e => setRemiseMotif(e.target.value)} />
                  </div>
                )}

                {/* Total */}
                <div className="d-flex justify-content-between align-items-center pb-2 mb-2"
                  style={{ borderBottom: '1px solid var(--bs-border-color)' }}>
                  <span className="fw-semibold" style={{ color: 'var(--bs-body-color)' }}>Total</span>
                  <span className="fw-bold fs-5" style={{ color: '#1d4ed8' }}>{formatMontant(montantTotal)}</span>
                </div>

                {/* Facture réglée (sans dette) : part OM / MTN, le reste en espèces */}
                {!avecDette && (
                  <RepartitionPaiement titre="Payée par" total={montantTotal}
                    om={paiementOM} mtn={paiementMTN} onChangeOm={setPaiementOM} onChangeMtn={setPaiementMTN} />
                )}

                {avecDette && (
                  <div className="small text-muted">Paiement à crédit : voir la dette ci-dessous.</div>
                )}
              </div>

              {/* Dette — bloc séparé du récapitulatif */}
              <div className="p-3 rounded-3 border mt-3"
                style={{ borderColor: avecDette ? 'rgba(220,38,38,0.35)' : 'var(--bs-border-color)', background: avecDette ? 'rgba(220,38,38,0.03)' : 'transparent' }}>
                {/* Case à cocher : créer une dette */}
                <label className="d-flex align-items-center gap-2 mb-0"
                  style={{ cursor: 'pointer' }}>
                  <input type="checkbox" checked={avecDette}
                    onChange={e => {
                      setAvecDette(e.target.checked);
                      if (!e.target.checked) { setAvance(''); setAvanceActive(false); }
                    }} />
                  <span className="small fw-semibold" style={{ color: 'var(--bs-body-color)' }}>
                    Créer une dette pour le reste dû
                  </span>
                </label>

                {/* Modification : décocher retire la dette déjà créée (si aucun paiement) */}
                {factureToEdit?.detteId && !avecDette && (
                  <div className="small mt-2 px-2 py-1 rounded" style={{ background: '#fef3c7', color: '#92400e' }}>
                    La dette liée à cette facture sera supprimée à l'enregistrement
                    (impossible si des paiements y ont déjà été enregistrés).
                  </div>
                )}

                {/* Section dette — visible uniquement si avecDette */}
                {avecDette && (
                  <div className="mt-3 pt-2" style={{ borderTop: '1px solid var(--bs-border-color)' }}>
                    {/* Avance optionnelle */}
                    {!avanceActive ? (
                      <button type="button" className="btn btn-sm w-100 mb-3"
                        style={{ background: 'rgba(22,163,74,0.12)', color: '#16a34a', borderRadius: 8, border: '1.5px dashed #16a34a' }}
                        onClick={() => setAvanceActive(true)}>
                        + Ajouter une avance
                      </button>
                    ) : (
                      <div className="mb-3">
                        <div className="d-flex align-items-center justify-content-between mb-1">
                          <label className="form-label small fw-semibold text-muted mb-0">Avance</label>
                          <button type="button" className="btn btn-sm p-0"
                            style={{ color: '#ef4444', fontSize: 'var(--txt-sm)', background: 'none', border: 'none' }}
                            onClick={() => { setAvanceActive(false); setAvance(''); }}>
                            Retirer
                          </button>
                        </div>
                        <div className="input-group">
                          <input type="number" inputMode="numeric" min="0" className="form-control" placeholder="0"
                            autoFocus value={avance} onChange={e => setAvance(e.target.value)} />
                          <span className="input-group-text">FCFA</span>
                        </div>
                      </div>
                    )}

                    {/* Moyen de paiement si avance */}
                    {avanceNum > 0 && (
                      <div className="mb-3">
                        <label className="form-label small fw-semibold text-muted mb-1">Moyen de paiement</label>
                        <div className="d-flex gap-2">
                          {MOYENS.map(m => (
                            <button key={m.val} type="button"
                              className="btn btn-sm flex-grow-1 d-flex align-items-center justify-content-center gap-1"
                              style={{
                                background: moyenPaiement === m.val ? m.bg : 'var(--bs-secondary-bg)',
                                color: moyenPaiement === m.val ? m.color : 'var(--bs-secondary-color)',
                                border: `2px solid ${moyenPaiement === m.val ? m.color : 'transparent'}`,
                                borderRadius: 8, fontSize: 'var(--txt-base)',
                              }}
                              onClick={() => setMoyen(m.val)}>
                              <FontAwesomeIcon icon={m.icon} />
                              <span className="d-none d-sm-inline">{m.label}</span>
                              {moyenPaiement === m.val && <FontAwesomeIcon icon={faCheck} style={{ fontSize: 'var(--txt-xs)' }} />}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Reste à payer */}
                    <div className="d-flex justify-content-between align-items-center p-2 rounded-2"
                      style={{ background: resteADoit > 0 ? 'rgba(239,68,68,0.08)' : 'rgba(22,163,74,0.08)' }}>
                      <span className="fw-bold" style={{ color: resteADoit > 0 ? '#dc2626' : '#16a34a' }}>
                        {resteADoit > 0 ? 'Reste à payer' : 'Entièrement réglé'}
                      </span>
                      <span className="fw-bold" style={{ color: resteADoit > 0 ? '#dc2626' : '#16a34a', fontSize: 'var(--txt-2xl)' }}>
                        {formatMontant(resteADoit)}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </>)}

            {/* Boutons haut / bas de la facture — collés au bas de la zone visible */}
            <div style={{ position: 'sticky', bottom: 0, height: 0, marginTop: -16, zIndex: 6, pointerEvents: 'none' }}>
              <div className="d-flex flex-column gap-2"
                style={{ position: 'absolute', right: -8, bottom: 12 }}>
                {defilement.haut && (
                  <button type="button" onClick={() => defilerVers('haut')} aria-label="Haut de la facture"
                    title="Haut de la facture" style={styleBoutonDefilement(true)}>
                    <FontAwesomeIcon icon={faChevronUp} />
                  </button>
                )}
                {defilement.bas && (
                  <button type="button" onClick={() => defilerVers('bas')} aria-label="Bas de la facture"
                    title="Bas de la facture" style={styleBoutonDefilement(false)}>
                    <FontAwesomeIcon icon={faChevronDown} />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Une seule ligne, même sur Android (police plus large que sur iPhone : les boutons passaient sur 2 lignes) */}
          <div className={`modal-footer border-0 px-3 px-sm-4 pb-4 flex-nowrap ${clavierOuvert ? 'd-none' : ''}`}>
            <button className="btn btn-light text-nowrap" onClick={fermer} disabled={envoi}>Annuler</button>
            {/* Brouillon : gardé sur l'appareil, à valider plus tard (serveur injoignable, limite atteinte…) */}
            <button type="button" className="btn d-flex align-items-center gap-2 text-nowrap"
              style={{ background: 'rgba(245,158,11,0.12)', color: '#b45309', border: '1.5px dashed #f59e0b', borderRadius: 10 }}
              disabled={envoi || (!client && lignes.length === 0)}
              title="Garder sur cet appareil sans l'envoyer au serveur"
              onClick={garderEnBrouillon}>
              <FontAwesomeIcon icon={faFilePen} /> Brouillon
            </button>
            <button className="btn text-white d-flex align-items-center justify-content-center gap-2 text-nowrap"
              style={{ background: '#00d4aa', borderRadius: 10, minWidth: 'min(160px, 38vw)' }}
              disabled={envoi || lignes.length === 0}
              onClick={soumettre}>
              {envoi
                ? <FontAwesomeIcon icon={faSpinner} spin />
                : <><FontAwesomeIcon icon={factureToEdit ? faCheck : faReceipt} />
                    {factureToEdit ? 'Enregistrer' : 'Créer la facture'}</>}
            </button>
          </div>
        </div>
      </div>
    </div>

    {confirmFermeture && (
      <ModalConfirmation
        message="Cette facture n'a pas été envoyée. Elle a été gardée automatiquement dans les brouillons : la garder pour la valider plus tard ?"
        onConfirmer={() => { auto.terminer(); setConfirmFermeture(false); onFermer(); }}
        onAnnuler={() => { setConfirmFermeture(false); toast.info('Facture gardée dans les brouillons'); onFermer(); }}
        labelAnnuler="Garder en brouillon"
        labelConfirmer="Supprimer"
      />
    )}

    {confirmDoublon && (
      <ModalConfirmation
        message={confirmDoublon.message}
        onConfirmer={confirmerMalgreDoublon}
        chargement={envoi}
        onAnnuler={() => setConfirmDoublon(null)}
        labelConfirmer="Oui, créer quand même"
      />
    )}

    {confirmRupture && (
      <ModalConfirmation
        message={confirmRupture.message}
        details={<TableauRupture lignes={confirmRupture.lignesInsuffisantes} />}
        onConfirmer={confirmerSansRupture}
        chargement={envoi}
        onAnnuler={() => setConfirmRupture(null)}
        labelAnnuler="Modifier la facture"
        labelConfirmer={`Oui, enregistrer sans ${confirmRupture.lignesInsuffisantes.length > 1 ? 'ces produits' : 'ce produit'}`}
      />
    )}
    </>
  );
};

export default ModalFacture;
