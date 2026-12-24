// Fenêtre de commande, en étapes : [Fournisseur →] Produit (existant ou nouveau) → Détails.
// Depuis la fiche d'un fournisseur, il est déjà connu : l'étape Fournisseur est sautée. Depuis
// la page Commandes, on passe la liste `fournisseurs` et on commence par le choisir.
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faTruck, faTimes, faSearch, faBoxOpen, faPlus, faArrowLeft, faSpinner, faCheck, faFilePen } from '@fortawesome/free-solid-svg-icons';
import { fournisseursAPI, produitsAPI, magasinAPI, estMisEnAttente, estServeurInjoignable } from '@/services/api';
import { useParametres } from '@/context/ParametresContext';
import { toast } from 'react-toastify';
import FormNouveauProduit from '@/components/produits/FormNouveauProduit';
import { psParUnite, calculerStockEnPieces, decomposerStock, sousUnites } from '@/services/unites';
import SuggestionProduit from '@/components/produits/SuggestionProduit';
import { useOutletContext } from 'react-router-dom';
import { moduleExclu } from '@/utils/acces';
import useDepots, { nomDepot } from '@/hooks/useDepots';
import ChoixFournisseur from '@/pages/fournisseurs/modals/ChoixFournisseur';
import { useAutoBrouillon } from '@/services/brouillons';
import useClavierOuvert from '@/hooks/useClavierOuvert';
import ModalConfirmation from '@/components/common/ModalConfirmation';

const UNITES_STD = ['ps', 'dz', 'paq', 'crt', 'sac', 'ballo'];

// Les prix (brut, transport, vente) sont toujours enregistrés par pièce — reconstitue le
// montant dans l'unité où il avait été saisi (ex: par ballo) pour l'afficher tel quel à la
// réouverture, plutôt que la valeur par pièce mal étiquetée avec l'unité commandée.
const reconstituerPrixUnite = (valeurParPiece, unite, objetRatio) => {
  if (valeurParPiece === undefined || valeurParPiece === null || valeurParPiece === '') return '';
  return +(valeurParPiece * psParUnite(unite, objetRatio)).toFixed(4);
};

// brouillon : commande gardée sur l'appareil (voir services/brouillons), rouverte au formulaire ;
// validerAuto : l'envoyer aussitôt (bouton « Valider » de la liste des brouillons), mêmes contrôles.
const ModalCommande = ({ commande = null, brouillon = null, validerAuto = false, fournisseur: fournisseurInitial = null, fournisseurs = null, onFermer, onSucces }) => {
  // Clavier affiché (téléphone) : pied de la fenêtre masqué, toute la hauteur pour la saisie
  const clavierOuvert = useClavierOuvert();
  const [fournisseur, setFournisseur] = useState(fournisseurInitial);
  const avecEtapeFournisseur = !commande && !fournisseurInitial && Array.isArray(fournisseurs);
  // Plan sans magasin (ex. A.1) : seuls les produits de la boutique peuvent être commandés
  const { acces } = useOutletContext() || {};
  const sansMagasin = moduleExclu(acces, 'magasin');
  // Plusieurs dépôts (plan A.3) : dépôt où arrivera un nouveau produit du Magasin
  const { depots: tousDepots, actifs: depotsListe, nomPrincipal } = useDepots(acces);
  const [depotCommande, setDepotCommande] = useState(commande?.depotId || 'principal');
  const { formatMontant } = useParametres();
  // Pour une nouvelle commande, on demande d'abord "existant ou nouveau" avant d'afficher
  // le formulaire correspondant — évite d'afficher les deux à la fois, source de confusion.
  const [etape, setEtape]           = useState(commande ? 'formulaire' : (fournisseurInitial ? 'choix' : 'fournisseur'));
  const [type, setType]             = useState(!commande || commande.produitId ? 'existant' : 'nouveau');
  const depotEnvoye = !sansMagasin && depotsListe.length > 0 && type === 'nouveau'
    ? (depotCommande === 'principal' ? null : depotCommande) : undefined;
  const [produits, setProduits]     = useState([]);
  const [produitsCharges, setProduitsCharges] = useState(false);
  // Pré-remplissage terminé (brouillon rouvert, ou produit d'une commande modifiée retrouvé) :
  // l'enregistrement automatique en brouillon peut démarrer
  const [pret, setPret] = useState(!commande && !brouillon);
  const [confirmFermeture, setConfirmFermeture] = useState(false);
  // Deux recherches séparées — boutique et magasin — pour ne pas mélanger les deux stocks
  const [rechercheBoutique, setRechercheBoutique] = useState('');
  const [rechercheMagasin, setRechercheMagasin]   = useState('');
  const [dropOpenBoutique, setDropOpenBoutique]   = useState(false);
  const [dropOpenMagasin, setDropOpenMagasin]     = useState(false);
  const [produitLie, setProduitLie] = useState(null);
  const [imageFile, setImageFile]   = useState(null);
  const [imagePreview, setImagePreview] = useState(commande?.imageUrl || null);
  const [envoi, setEnvoi]           = useState(false);
  // Conteneur des deux recherches (boutique + magasin) et de la liste de suggestions
  const refRecherche = useRef(null);
  const refQuantite = useRef(null);

  const uniteInit = commande?.unite || 'ps';
  // L'unité du prix (brut/transport, et prix de vente pour un nouveau produit) est un choix
  // indépendant de l'unité commandée — ex: on commande par ballo mais le fournisseur chiffre
  // à la pièce. On la mémorise donc séparément (prixAchatUnite/prixVenteUnite) plutôt que de
  // réutiliser l'unité commandée, sinon un prix saisi dans une autre unité se retrouve mal
  // étiqueté (donc un montant qui semble "changé") à la réouverture de la commande.
  const prixAchatUniteInit = commande?.prixAchatUnite || uniteInit;
  const prixVenteUniteInit = commande?.prixVenteUnite || uniteInit;
  const [form, setForm] = useState({
    quantiteCommandee: commande?.quantiteCommandee || '',
    prixUnitaire:      commande?.prixUnitaire      || '',
    // Le prix d'achat unitaire est calculé (brut + transport) — voir prixAchatBrut/prixTransport
    // ci-dessous. Séparés pour éviter de recalculer le brut à chaque nouvelle commande.
    // Commandes créées avant l'ajout de ce détail : tout l'ancien prix est repris comme "brut".
    // Les deux sont enregistrés par pièce — reconstitués ici dans l'unité mémorisée (prixAchatUniteInit).
    prixAchatBrut:     commande
      ? reconstituerPrixUnite(commande.prixAchatBrut ?? commande.prixUnitaire, prixAchatUniteInit, commande)
      : '',
    prixTransport:     commande ? reconstituerPrixUnite(commande.prixTransport, prixAchatUniteInit, commande) : '',
    prixUnite:         prixAchatUniteInit,
    unite:             UNITES_STD.includes(uniteInit) ? uniteInit : '__custom__',
    uniteCustom:       UNITES_STD.includes(uniteInit) ? '' : uniteInit,
  });

  const [formProduit, setFormProduit] = useState({
    nom:             commande?.produitNom  || '',
    description:     commande?.description || '',
    // Enregistré par pièce — reconstitué dans l'unité mémorisée (prixVenteUniteInit).
    prixVente:       commande ? reconstituerPrixUnite(commande.prixVente, prixVenteUniteInit, commande) : '',
    prixAchat:       '',
    prixUnite:       prixVenteUniteInit,
    categorie:       commande?.categorie   || '',
    unitePrincipale: UNITES_STD.includes(uniteInit) ? uniteInit : '__custom__',
    uniteCustom:     UNITES_STD.includes(uniteInit) ? '' : uniteInit,
    dzParBallo:      commande?.dzParBallo  || '',
    psParBallo:      commande?.psParBallo  || '',
    balloEnPs:       !!commande?.psParBallo,
    psParCrt:        commande?.psParCrt    || '',
    psParSac:        commande?.psParSac    || '',
    // Modification d'une commande "nouveau produit" déjà saisie — on redécompose la quantité
    // commandée en niveaux (ballo/dz/ps...) pour pré-remplir le formulaire.
    ...(commande && !commande.produitId
      ? (() => {
          const ratioCmd = psParUnite(uniteInit, commande);
          const { n1, n2, n3 } = decomposerStock(uniteInit, commande, (commande.quantiteCommandee || 0) * ratioCmd);
          return { stockNiveau1: n1 || '', stockNiveau2: n2 || '', stockNiveau3: n3 || '' };
        })()
      : { stockNiveau1: '', stockNiveau2: '', stockNiveau3: '' }),
  });

  useEffect(() => {
    Promise.all([produitsAPI.getAll(), magasinAPI.getAll()])
      .then(([b, m]) => setProduits([
        ...b.data.map(p => ({ ...p, source: 'boutique' })),
        ...m.data.map(p => ({ ...p, source: 'magasin'  })),
      ]))
      .catch(() => {})
      .then(() => setProduitsCharges(true));
  }, []);

  // Modification d'une commande déjà liée à un produit — retrouver ce produit dans la liste
  // chargée ci-dessus pour préremplir la sélection (sinon les barres de recherche vides
  // réapparaissent et le calcul de conversion du prix retombe sur un ratio par défaut).
  useEffect(() => {
    if (!commande?.produitId || produitLie) return;
    const p = produits.find(x => x.id === commande.produitId && x.source === commande.produitSource);
    if (p) {
      setProduitLie(p);
      setFormProduit(f => ({ ...f, dzParBallo: p.dzParBallo || '', psParBallo: p.psParBallo || '', balloEnPs: !!p.psParBallo, psParCrt: p.psParCrt || '', psParSac: p.psParSac || '' }));
    }
  }, [produits, commande]); // eslint-disable-line

  // Pré-remplir depuis un brouillon : on reprend directement au formulaire des détails
  useEffect(() => {
    if (!brouillon) return;
    const e = brouillon.etat || {};
    if (e.fournisseur) setFournisseur(fournisseurs?.find(f => f.id === e.fournisseur.id) || e.fournisseur);
    setType(e.type || 'existant');
    if (e.produitLie) setProduitLie(e.produitLie);
    if (e.form) setForm(f => ({ ...f, ...e.form }));
    if (e.formProduit) setFormProduit(f => ({ ...f, ...e.formProduit }));
    if (e.depotCommande) setDepotCommande(e.depotCommande);
    if (e.imageUrl) setImagePreview(e.imageUrl);
    setEtape('formulaire');
    setPret(true);
  }, [brouillon]); // eslint-disable-line

  // Commande modifiée : la référence est prise une fois son produit retrouvé (même rendu)
  useEffect(() => {
    if (pret || !commande || brouillon || !produitsCharges) return;
    const aRetrouver = commande.produitId
      && produits.some(x => x.id === commande.produitId && x.source === commande.produitSource);
    if (!aRetrouver || produitLie) setPret(true);
  }, [produitsCharges, produits, produitLie]); // eslint-disable-line

  // « Valider » un brouillon : envoi du formulaire une fois rempli (et la liste des produits
  // chargée, pour un produit existant) — une erreur laisse la fenêtre ouverte pour corriger
  const validationLancee = useRef(false);
  useEffect(() => {
    if (!validerAuto || !brouillon || validationLancee.current || etape !== 'formulaire') return;
    if (type === 'existant' && produits.length === 0) return;
    validationLancee.current = true;
    setTimeout(() => document.getElementById('form-commande')?.requestSubmit(), 0);
  }, [etape, produits, type]); // eslint-disable-line

  // Produit d'un brouillon : remplacé par sa version à jour dès que la liste est chargée
  useEffect(() => {
    if (!brouillon || !produitLie) return;
    const frais = produits.find(x => x.id === produitLie.id && x.source === produitLie.source);
    if (frais && frais !== produitLie) setProduitLie(frais);
  }, [produits]); // eslint-disable-line

  // ── Brouillon : gardé sur cet appareil seulement, rien n'est envoyé au serveur. La photo
  // choisie n'est pas gardée (trop lourde pour le stockage du navigateur) : à rajouter à la validation.
  const produitLieResume = produitLie ? {
    id: produitLie.id, source: produitLie.source, nom: produitLie.nom, image: produitLie.image || null,
    categorie: produitLie.categorie || '', unite: produitLie.unite, unitePrincipale: produitLie.unitePrincipale,
    dzParBallo: produitLie.dzParBallo, psParBallo: produitLie.psParBallo,
    psParCrt: produitLie.psParCrt, psParSac: produitLie.psParSac,
  } : null;
  const nomProduitSaisi = type === 'nouveau' ? formProduit.nom : (produitLie?.nom || commande?.produitNom || '');
  const construireBrouillon = () => ({
    commandeId: commande?.id || null,
    produitNom: nomProduitSaisi,
    fournisseurNom: fournisseur?.nom || '',
    quantite: type === 'nouveau' ? null : form.quantiteCommandee,
    unite: type === 'nouveau'
      ? (formProduit.unitePrincipale === '__custom__' ? formProduit.uniteCustom : formProduit.unitePrincipale)
      : (form.unite === '__custom__' ? form.uniteCustom : form.unite),
    produitSource: produitLie?.source || commande?.produitSource || null,
    imageUrl: produitLie?.image || commande?.imageUrl || null,
    etat: {
      fournisseur: fournisseur ? { id: fournisseur.id, nom: fournisseur.nom } : null,
      type, form, formProduit, depotCommande,
      // Seulement de quoi l'afficher : il est retrouvé dans la liste à jour à la réouverture
      produitLie: produitLieResume,
      imageUrl: typeof imagePreview === 'string' && imagePreview.startsWith('http') ? imagePreview : null,
    },
  });
  // Enregistrement automatique à chaque changement, une fois au formulaire des détails avec
  // quelque chose de saisi. prixUnitaire (recalculé tout seul) et le produit complet (rechargé)
  // ne comptent pas comme des changements.
  const { prixUnitaire: _prixCalcule, ...formSaisi } = form;
  const auto = useAutoBrouillon({
    type: 'commandes',
    idInitial: brouillon?.id || null,
    pret,
    contenu: etape === 'formulaire' && !!fournisseur && !!(nomProduitSaisi || form.quantiteCommandee || form.prixAchatBrut
      || formProduit.stockNiveau1 || formProduit.stockNiveau2 || formProduit.stockNiveau3),
    signature: JSON.stringify({
      f: fournisseur?.id || null, type, p: produitLie ? `${produitLie.id}__${produitLie.source}` : null,
      formSaisi, formProduit, depotCommande,
    }),
    construire: construireBrouillon,
  });

  const garderEnBrouillon = () => {
    if (!auto.sauver()) {
      toast.error("Brouillon non enregistré : l'espace de stockage du navigateur est plein");
      return;
    }
    toast.success(imageFile
      ? 'Commande gardée en brouillon (sans la photo, à rajouter à la validation)'
      : 'Commande gardée en brouillon sur cet appareil (non envoyée)');
    onFermer();
  };

  // Annuler / fermer : une commande gardée automatiquement pendant cette saisie n'est pas jetée
  // sans le demander (« Garder » par défaut)
  const fermer = () => {
    if (envoi) return;
    auto.vider();
    if (auto.creeIci.current && auto.idRef.current) setConfirmFermeture(true);
    else onFermer();
  };

  useEffect(() => {
    const h = (e) => {
      if (refRecherche.current && !refRecherche.current.contains(e.target)) {
        setDropOpenBoutique(false);
        setDropOpenMagasin(false);
      }
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const filtrerProduits = (liste, recherche) => {
    if (!recherche.trim()) return liste.slice(0, 15);
    const t = recherche.toLowerCase();
    return liste.filter(p => p.nom?.toLowerCase().includes(t) || p.categorie?.toLowerCase().includes(t)).slice(0, 15);
  };
  const produitsBoutique = useMemo(() => produits.filter(p => p.source === 'boutique'), [produits]);
  const produitsMagasin  = useMemo(() => produits.filter(p => p.source === 'magasin'),  [produits]);
  const produitsBoutiqueFiltres = useMemo(() => filtrerProduits(produitsBoutique, rechercheBoutique), [produitsBoutique, rechercheBoutique]);
  const produitsMagasinFiltres  = useMemo(() => filtrerProduits(produitsMagasin, rechercheMagasin),   [produitsMagasin, rechercheMagasin]);

  const selectionnerProduit = (p) => {
    const u = p.unitePrincipale || p.unite || 'ps';
    setProduitLie(p);
    // Produit choisi : on passe à la quantité
    setTimeout(() => refQuantite.current?.focus(), 0);
    setForm(f => ({
      ...f,
      unite:      UNITES_STD.includes(u) ? u : '__custom__',
      uniteCustom: UNITES_STD.includes(u) ? '' : u,
      prixUnite:  u,
    }));
    // Le ratio de conversion (dz/ballo, ps/crt, ps/sac) appartient au produit — on le
    // recopie sur la commande pour que son "Total estimé" reste juste même affiché seul,
    // sans avoir à retrouver le produit lié à chaque fois.
    setFormProduit(f => ({
      ...f,
      dzParBallo: p.dzParBallo || '',
      psParBallo: p.psParBallo || '',
      balloEnPs:  !!p.psParBallo,
      psParCrt:   p.psParCrt   || '',
      psParSac:   p.psParSac   || '',
    }));
    setDropOpenBoutique(false);
    setDropOpenMagasin(false);
  };

  // Unité réellement commandée (selon le type) — sert de référence par défaut pour le prix
  const uniteCommandeeActuelle = type === 'nouveau'
    ? (formProduit.unitePrincipale === '__custom__' ? (formProduit.uniteCustom || 'ps') : formProduit.unitePrincipale)
    : (form.unite === '__custom__' ? (form.uniteCustom || 'ps') : form.unite);
  // Ratios de conversion à utiliser pour le prix : ceux du produit lié (existant) ou
  // ceux en cours de saisie (nouveau produit)
  const objetRatioPrix = type === 'nouveau' ? formProduit : (produitLie || {});
  const prixUniteActuel = form.prixUnite || uniteCommandeeActuelle;
  // L'unité de prix est un choix indépendant de l'unité commandée — on garde toujours
  // l'option actuellement choisie dans la liste, même si elle change entre-temps.
  const unitesPrixCommande = [...new Set([...sousUnites(uniteCommandeeActuelle), prixUniteActuel])];

  // Changer l'unité du prix reconvertit les montants déjà saisis pour garder la même
  // valeur réelle (ex: 9000/ballo devient 62,5/ps si on bascule sur "ps").
  const changerUniteDuPrix = (nouvelleUnite) => {
    const ancienRatio  = psParUnite(prixUniteActuel, objetRatioPrix);
    const nouveauRatio = psParUnite(nouvelleUnite, objetRatioPrix);
    setForm(f => ({
      ...f,
      prixUnite: nouvelleUnite,
      prixAchatBrut: f.prixAchatBrut !== '' ? +(parseFloat(f.prixAchatBrut) / ancienRatio * nouveauRatio).toFixed(2) : f.prixAchatBrut,
      prixTransport: f.prixTransport !== '' ? +(parseFloat(f.prixTransport) / ancienRatio * nouveauRatio).toFixed(2) : f.prixTransport,
    }));
  };

  // Prix d'achat unitaire — toujours par PIÈCE (comme prixVente/prixAchat des produits) —
  // brut + transport reconvertis depuis l'unité de saisie du prix (prixUnite) vers la pièce.
  // Un ballo contient plusieurs pièces : on multiplie donc par le ratio, jamais directement
  // par le nombre de ballo commandés (voir aussi "Total estimé" dans ModalDetailCommande).
  useEffect(() => {
    const ratioSaisi = psParUnite(prixUniteActuel, objetRatioPrix);
    const total = ((parseFloat(form.prixAchatBrut) || 0) + (parseFloat(form.prixTransport) || 0)) / ratioSaisi;
    setForm(f => ({ ...f, prixUnitaire: total }));
  }, [form.prixAchatBrut, form.prixTransport, prixUniteActuel]); // eslint-disable-line

  const resetType = (t) => {
    setType(t);
    setProduitLie(null);
    setRechercheBoutique('');
    setRechercheMagasin('');
    setFormProduit(f => ({ ...f, nom: '', unitePrincipale: 'ps', uniteCustom: '', prixUnite: 'ps' }));
    setForm(f => ({ ...f, prixUnite: 'ps' }));
  };

  const choisirType = (t) => {
    resetType(t);
    setEtape('formulaire');
  };

  const soumettre = async (e) => {
    e.preventDefault();
    const produitNomFinal = type === 'nouveau'
      ? formProduit.nom
      : (produitLie?.nom || commande?.produitNom || '');
    if (!produitNomFinal) { toast.error('Nom du produit requis'); return; }
    if (!form.prixAchatBrut || parseFloat(form.prixAchatBrut) <= 0) { toast.error('Le prix d\'achat brut est obligatoire'); return; }

    const uniteFinale = type === 'nouveau'
      ? (formProduit.unitePrincipale === '__custom__' ? (formProduit.uniteCustom || 'ps') : formProduit.unitePrincipale)
      : (form.unite === '__custom__' ? (form.uniteCustom || 'ps') : form.unite);

    // Pour un nouveau produit, la quantité commandée est saisie comme le stock initial
    // (niveaux par unité, ex: ballo + dz + ps) — convertie ici en nombre d'unités principales.
    const quantiteCommandeeFinale = type === 'nouveau'
      ? calculerStockEnPieces(uniteFinale, formProduit, formProduit.stockNiveau1, formProduit.stockNiveau2, formProduit.stockNiveau3) / psParUnite(uniteFinale, formProduit)
      : parseFloat(form.quantiteCommandee) || 0;
    if (!quantiteCommandeeFinale || quantiteCommandeeFinale <= 0) { toast.error('Quantité invalide'); return; }

    // Le prix de vente est saisi dans l'unité choisie (ex: par ballo) — converti ici
    // en prix par pièce, seule unité comprise par le reste du système. On mémorise aussi
    // cette unité (prixVenteUnite) pour pouvoir réafficher le bon montant à la réouverture.
    const prixVenteUniteFinale = formProduit.prixUnite || uniteFinale;
    const ratioPrixVente = type === 'nouveau' ? psParUnite(prixVenteUniteFinale, formProduit) : 1;
    const prixVenteParPs = (parseFloat(formProduit.prixVente) || 0) / ratioPrixVente;

    // Le prix d'achat (brut + transport) est saisi dans l'unité choisie (prixUnite) —
    // converti ici en prix par pièce, comme le reste du système (voir CUMP).
    const ratioPrixAchatSaisi = psParUnite(prixUniteActuel, objetRatioPrix);
    const facteurPrixAchat = 1 / ratioPrixAchatSaisi;
    const prixAchatBrutFinal = (parseFloat(form.prixAchatBrut) || 0) * facteurPrixAchat;
    const prixTransportFinal = (parseFloat(form.prixTransport) || 0) * facteurPrixAchat;

    setEnvoi(true);
    try {
      let payload;
      if (imageFile) {
        const fd = new FormData();
        fd.append('fournisseurId',     fournisseur.id);
        fd.append('produitNom',        produitNomFinal);
        fd.append('quantiteCommandee', quantiteCommandeeFinale);
        fd.append('unite',             uniteFinale);
        fd.append('prixAchatBrut',     prixAchatBrutFinal);
        fd.append('prixTransport',     prixTransportFinal);
        fd.append('prixAchatUnite',    prixUniteActuel);
        fd.append('description',       formProduit.description);
        fd.append('categorie',         formProduit.categorie);
        fd.append('prixVente',         prixVenteParPs);
        fd.append('prixVenteUnite',    prixVenteUniteFinale);
        if (formProduit.balloEnPs && formProduit.psParBallo) fd.append('psParBallo', formProduit.psParBallo);
        else if (formProduit.dzParBallo) fd.append('dzParBallo', formProduit.dzParBallo);
        if (formProduit.psParCrt)   fd.append('psParCrt',   formProduit.psParCrt);
        if (formProduit.psParSac)   fd.append('psParSac',   formProduit.psParSac);
        if (depotEnvoye !== undefined) fd.append('depotId', depotEnvoye || '');
        if (type === 'existant' && produitLie) {
          fd.append('produitId', produitLie.id);
          fd.append('produitSource', produitLie.source);
        } else if (commande?.produitId) {
          fd.append('produitId', commande.produitId);
        }
        fd.append('image', imageFile);
        payload = fd;
      } else {
        payload = {
          fournisseurId:     fournisseur.id,
          produitNom:        produitNomFinal,
          quantiteCommandee: quantiteCommandeeFinale,
          unite:             uniteFinale,
          prixAchatBrut:     prixAchatBrutFinal,
          prixTransport:     prixTransportFinal,
          prixAchatUnite:    prixUniteActuel,
          description:       formProduit.description,
          categorie:         formProduit.categorie,
          prixVente:         prixVenteParPs,
          prixVenteUnite:    prixVenteUniteFinale,
          // Ballo en pièces ou en douzaines : l'autre définition est remise à 0 (effacée)
          dzParBallo:        formProduit.balloEnPs ? (formProduit.psParBallo ? 0 : undefined) : (formProduit.dzParBallo || undefined),
          psParBallo:        formProduit.balloEnPs ? (formProduit.psParBallo || undefined) : (formProduit.dzParBallo ? 0 : undefined),
          psParCrt:          formProduit.psParCrt   || undefined,
          psParSac:          formProduit.psParSac   || undefined,
          produitId:     type === 'existant' && produitLie ? produitLie.id     : (commande?.produitId     || null),
          produitSource: type === 'existant' && produitLie ? produitLie.source : (commande?.produitSource || null),
          ...(depotEnvoye !== undefined && { depotId: depotEnvoye }),
        };
      }
      // sansFileAttente : serveur injoignable → gardée en brouillon (voir le catch)
      const reponse = commande
        ? await fournisseursAPI.update(commande.id, payload, { sansFileAttente: true })
        : await fournisseursAPI.create(payload, { sansFileAttente: true });
      // Envoyée (ou mise en file d'attente, qui la rejouera seule) : le brouillon disparaît
      auto.terminer();
      if (estMisEnAttente(reponse)) return; // pas encore enregistré côté serveur
      toast.success(commande ? 'Commande modifiée' : 'Commande créée');
      onSucces();
    } catch (err) {
      // Pas de connexion / serveur injoignable : rien n'est arrivé au serveur, la commande est
      // gardée en brouillon pour être validée au retour de la connexion
      if (estServeurInjoignable(err)) {
        if (auto.sauver()) {
          toast.warning(`Serveur injoignable : la commande est gardée dans les brouillons${imageFile ? ' (sans la photo)' : ''}. Validez-la depuis « Brouillons » quand la connexion revient.`,
            { autoClose: 8000 });
          onFermer();
        } else {
          toast.error('Serveur injoignable, et brouillon non enregistré (stockage du navigateur plein)');
        }
      } else {
        toast.error(err.response?.data?.message || 'Erreur');
      }
    } finally { setEnvoi(false); }
  };

  // Étapes d'une nouvelle commande (une modification ouvre directement le formulaire)
  const ETAPES = [
    ...(avecEtapeFournisseur ? [{ id: 'fournisseur', label: 'Fournisseur', resume: fournisseur?.nom }] : []),
    { id: 'choix', label: 'Produit', resume: etape === 'formulaire' ? (type === 'existant' ? 'Existant' : 'Nouveau') : null },
    { id: 'formulaire', label: 'Détails' },
  ];
  const indexEtape = ETAPES.findIndex(e => e.id === etape);
  const etapePrecedente = indexEtape > 0 ? ETAPES[indexEtape - 1].id : null;

  return (
    <>
    <div className="modal d-block" style={{ background: 'rgba(0,0,0,0.5)', zIndex: 1055 }}>
      <div className="modal-dialog modal-lg modal-dialog-scrollable">
        <div className="modal-content border-0" style={{ borderRadius: 16, background: 'var(--bs-body-bg)' }}>
          <div className="modal-header border-0 px-4 pt-4 pb-2 flex-wrap">
            <h5 className="fw-bold mb-0 min-w-0" style={{ color: 'var(--bs-body-color)', flex: '1 1 0' }}>
              <FontAwesomeIcon icon={faTruck} className="me-2" style={{ color: '#00d4aa' }} />
              {commande ? 'Modifier la commande' : 'Nouvelle commande'}
              {brouillon && (
                <span className="badge ms-2 align-middle" style={{ background: 'rgba(245,158,11,0.15)', color: '#b45309', fontSize: 'var(--txt-xs)' }}>
                  Brouillon
                </span>
              )}
              {!commande && fournisseur && etape !== 'fournisseur' && (
                <span className="fw-normal text-muted"> — {fournisseur.nom}</span>
              )}
            </h5>
            <button className="btn btn-light btn-sm rounded-circle ms-2 flex-shrink-0 align-self-start" onClick={fermer} aria-label="Fermer">
              <FontAwesomeIcon icon={faTimes} />
            </button>

            {/* Étapes : une étape déjà passée se rouvre d'un clic */}
            {!commande && (
              <ol className="d-flex align-items-center w-100 list-unstyled mb-0 mt-3 gap-1" aria-label="Étapes de la commande">
                {ETAPES.map((e, i) => {
                  const faite = i < indexEtape;
                  const active = i === indexEtape;
                  return (
                    <React.Fragment key={e.id}>
                      {i > 0 && <li aria-hidden="true" className="flex-grow-1" style={{ height: 2, minWidth: 12, background: faite || active ? '#00d4aa' : 'var(--bs-border-color)' }} />}
                      <li className="min-w-0" aria-current={active ? 'step' : undefined}>
                        <button type="button" disabled={!faite || envoi}
                          className="btn btn-sm p-0 border-0 d-flex align-items-center gap-2 text-start min-w-0"
                          style={{ opacity: 1, cursor: faite ? 'pointer' : 'default' }}
                          onClick={() => setEtape(e.id)}>
                          <span className="d-flex align-items-center justify-content-center flex-shrink-0 fw-bold"
                            style={{
                              width: 26, height: 26, borderRadius: '50%', fontSize: 'var(--txt-sm)',
                              background: faite || active ? '#00d4aa' : 'var(--bs-secondary-bg)',
                              color: faite || active ? '#fff' : 'var(--bs-secondary-color)',
                            }}>
                            {faite ? <FontAwesomeIcon icon={faCheck} /> : i + 1}
                          </span>
                          <span className="min-w-0 lh-sm">
                            <span className="d-block small fw-semibold text-truncate"
                              style={{ color: active ? 'var(--bs-body-color)' : 'var(--bs-secondary-color)' }}>{e.label}</span>
                            {faite && e.resume && (
                              <span className="d-block text-truncate" style={{ fontSize: 'var(--txt-xs)', color: '#00a881', maxWidth: 140 }}>{e.resume}</span>
                            )}
                          </span>
                        </button>
                      </li>
                    </React.Fragment>
                  );
                })}
              </ol>
            )}
          </div>

          {etape === 'fournisseur' ? (
            <div className="modal-body px-4 pt-3 pb-4">
              <ChoixFournisseur fournisseurs={fournisseurs} selection={fournisseur}
                onChoisir={(f) => { setFournisseur(f); setEtape('choix'); }} />
            </div>
          ) : etape === 'choix' ? (
            <div className="modal-body px-4 py-5">
              <p className="text-muted text-center mb-4">
                Cette commande concerne-t-elle un produit déjà enregistré, ou un tout nouveau produit ?
              </p>
              <div className="row g-3">
                <div className="col-6">
                  <button type="button"
                    className="btn w-100 d-flex flex-column align-items-center gap-2 py-4"
                    style={{ background: 'var(--bs-secondary-bg)', borderRadius: 14 }}
                    onClick={() => choisirType('existant')}>
                    <FontAwesomeIcon icon={faBoxOpen} size="2x" style={{ color: '#203a43' }} />
                    <span className="fw-semibold" style={{ color: 'var(--bs-body-color)' }}>Produit existant</span>
                    <span className="text-muted text-center" style={{ fontSize: 'var(--txt-sm)' }}>
                      Déjà dans la boutique ou le magasin
                    </span>
                  </button>
                </div>
                <div className="col-6">
                  <button type="button"
                    className="btn w-100 d-flex flex-column align-items-center gap-2 py-4"
                    style={{ background: 'rgba(59,130,246,0.1)', borderRadius: 14 }}
                    onClick={() => choisirType('nouveau')}>
                    <FontAwesomeIcon icon={faPlus} size="2x" style={{ color: '#3b82f6' }} />
                    <span className="fw-semibold" style={{ color: '#3b82f6' }}>Nouveau produit</span>
                    <span className="text-muted text-center" style={{ fontSize: 'var(--txt-sm)' }}>
                      Jamais commandé ni enregistré avant
                    </span>
                  </button>
                </div>
              </div>
              {etapePrecedente && (
                <button type="button" className="btn btn-light d-flex align-items-center gap-2 mt-4" onClick={() => setEtape(etapePrecedente)}>
                  <FontAwesomeIcon icon={faArrowLeft} /> Changer de fournisseur
                </button>
              )}
            </div>
          ) : (
          <>
          <div className="modal-body px-4">
            <form onSubmit={soumettre} id="form-commande">

              {/* Fournisseur — déjà connu (contexte de la page), affiché en lecture seule */}
              <div className="mb-3 p-2 rounded-2 d-flex align-items-center gap-2"
                style={{ background: 'var(--bs-secondary-bg)' }}>
                <div className="d-flex align-items-center justify-content-center flex-shrink-0"
                  style={{ width: 28, height: 28, borderRadius: '50%', background: 'rgba(0,212,170,0.15)', color: '#00a881', fontWeight: 700, fontSize: 'var(--txt-base)' }}>
                  {fournisseur.nom?.[0]?.toUpperCase()}
                </div>
                <span className="small text-muted">Fournisseur : <strong style={{ color: 'var(--bs-body-color)' }}>{fournisseur.nom}</strong></span>
              </div>

              {/* Produit existant — recherche séparée boutique / magasin */}
              {type === 'existant' && (
                <div className="mb-3">
                  <label className="form-label small fw-semibold text-muted">Sélectionner un produit *</label>
                  <div>
                    {!produitLie && (
                      <div className="row g-2" ref={refRecherche}>
                        <div className={sansMagasin ? 'col-12' : 'col-6'}>
                          <div className="input-group mb-1">
                            <span className="input-group-text bg-body-secondary border-end-0">
                              <FontAwesomeIcon icon={faSearch} className="text-muted" style={{ fontSize: 'var(--txt-base)' }} />
                            </span>
                            <input className="form-control border-start-0" autoFocus
                              placeholder="Boutique..."
                              value={rechercheBoutique}
                              onChange={e => { setRechercheBoutique(e.target.value); setDropOpenBoutique(true); setDropOpenMagasin(false); }}
                              onFocus={() => { setDropOpenBoutique(true); setDropOpenMagasin(false); }} />
                          </div>
                        </div>
                        {!sansMagasin && <div className="col-6">
                          <div className="input-group mb-1">
                            <span className="input-group-text bg-body-secondary border-end-0">
                              <FontAwesomeIcon icon={faSearch} className="text-muted" style={{ fontSize: 'var(--txt-base)' }} />
                            </span>
                            <input className="form-control border-start-0"
                              placeholder={tousDepots.length > 0 ? 'Magasin (tous les dépôts)...' : 'Magasin...'}
                              value={rechercheMagasin}
                              onChange={e => { setRechercheMagasin(e.target.value); setDropOpenMagasin(true); setDropOpenBoutique(false); }}
                              onFocus={() => { setDropOpenMagasin(true); setDropOpenBoutique(false); }} />
                          </div>
                        </div>}
                        {/* Suggestions — pleine largeur sous les deux champs (nom lisible sur mobile) */}
                        {(dropOpenBoutique || dropOpenMagasin) && (dropOpenBoutique ? produitsBoutiqueFiltres : produitsMagasinFiltres).length > 0 && (
                          <div className="col-12" style={{ marginTop: 0 }}>
                            <div className="rounded-2 border mb-2"
                              style={{ maxHeight: 240, overflowY: 'auto', background: 'var(--bs-body-bg)' }}>
                              {(dropOpenBoutique ? produitsBoutiqueFiltres : produitsMagasinFiltres).map(p => (
                                <SuggestionProduit key={p.id} produit={p}
                                  detail={`${p.categorie || ''} · ${p.unitePrincipale || p.unite || 'ps'}${p.source === 'magasin' && tousDepots.length > 0 ? ` · ${nomDepot(tousDepots, p.depotId, nomPrincipal)}` : ''}`}
                                  prix={p.prixVente > 0 ? formatMontant(p.prixVente) : null}
                                  onChoisir={() => selectionnerProduit(p)} />
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                    {produitLie && (
                      <div className="p-2 rounded-2 d-flex align-items-center gap-3"
                        style={{ background: 'rgba(0,212,170,0.08)', border: '1px solid #00d4aa' }}>
                        {produitLie.image
                          ? <img src={produitLie.image} alt="" className="rounded flex-shrink-0"
                              style={{ width: 44, height: 44, objectFit: 'contain', background: '#f8fafc' }} />
                          : <div className="rounded d-flex align-items-center justify-content-center flex-shrink-0"
                              style={{ width: 44, height: 44, background: '#e8f5f3' }}>
                              <FontAwesomeIcon icon={faBoxOpen} style={{ color: '#00a881' }} />
                            </div>}
                        <div className="flex-grow-1 min-w-0">
                          <div className="fw-semibold text-truncate" style={{ color: '#00a881', fontSize: 'var(--txt-lg)' }}>{produitLie.nom}</div>
                          <div className="d-flex gap-2 align-items-center flex-wrap mt-1">
                            <span className="badge"
                              style={{ background: produitLie.source === 'magasin' ? '#dbeafe' : '#dcfce7', color: produitLie.source === 'magasin' ? '#1e40af' : '#166534', fontSize: 'var(--txt-xs)' }}>
                              {produitLie.source === 'magasin'
                                ? (tousDepots.length > 0 ? nomDepot(tousDepots, produitLie.depotId, nomPrincipal) : 'Magasin')
                                : 'Boutique'}
                            </span>
                            {produitLie.prixVente > 0 && (
                              <span className="small text-muted">Prix vente : {formatMontant(produitLie.prixVente)}</span>
                            )}
                          </div>
                        </div>
                        <button type="button" className="btn btn-sm btn-light flex-shrink-0"
                          onClick={() => { setProduitLie(null); setRechercheBoutique(''); setRechercheMagasin(''); }}>
                          <FontAwesomeIcon icon={faTimes} style={{ fontSize: 'var(--txt-sm)' }} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Nouveau produit — même formulaire que boutique/magasin. Le stock initial
                  devient ici la quantité commandée (même principe de saisie par unité). */}
              {type === 'nouveau' && !sansMagasin && depotsListe.length > 0 && (
                <label className="d-flex flex-column gap-1 small fw-semibold text-muted mb-3">
                  Dépôt de réception (si le produit va au Magasin)
                  <select className="form-select" value={depotCommande} onChange={e => setDepotCommande(e.target.value)}>
                    <option value="principal">{nomPrincipal}</option>
                    {depotsListe.map(d => <option key={d.id} value={d.id}>{d.nom}</option>)}
                  </select>
                </label>
              )}
              {type === 'nouveau' && (
                <FormNouveauProduit
                  form={formProduit} setForm={setFormProduit}
                  image={imageFile} setImage={setImageFile}
                  apercu={imagePreview} setApercu={setImagePreview}
                  avecPrixAchat={false}
                  avecStockInitial={true}
                  labelQuantite="Quantité commandée *"
                />
              )}

              {/* Quantité + unité commandées — pour un produit déjà existant (pour un nouveau
                  produit, elles sont saisies ci-dessus dans FormNouveauProduit). L'unité est
                  restreinte à celles compatibles avec le produit lié — ses ratios de conversion
                  (dz/ballo, ps/crt...) sont déjà fixés à sa création, on ne peut pas en inventer
                  une nouvelle ici sans fausser le calcul du stock à la livraison. */}
              {type === 'existant' && (
                <div className="row g-2 mb-3">
                  <div className="col-7">
                    <label className="form-label small fw-semibold text-muted d-block text-truncate">Quantité commandée *</label>
                    {/* Curseur sur la quantité seulement quand le produit est déjà choisi ; sinon il reste
                        dans la recherche du produit, juste au-dessus */}
                    <input type="number" inputMode="numeric" min="1" className="form-control" required
                      ref={refQuantite} autoFocus={!!produitLie}
                      value={form.quantiteCommandee}
                      onChange={e => setForm(f => ({ ...f, quantiteCommandee: e.target.value }))} />
                  </div>
                  <div className="col-5">
                    <label className="form-label small fw-semibold text-muted d-block text-truncate">Unité commandée *</label>
                    <select className="form-select" value={form.unite}
                      onChange={e => setForm(f => ({ ...f, unite: e.target.value, uniteCustom: '' }))}>
                      {(produitLie ? sousUnites(produitLie.unitePrincipale || produitLie.unite || 'ps') : UNITES_STD)
                        .map(u => <option key={u} value={u}>{u}</option>)}
                      {!produitLie && <option value="__custom__">— Autre (saisir) —</option>}
                    </select>
                    {!produitLie && form.unite === '__custom__' && (
                      <input className="form-control mt-2" placeholder="Ex: rouleau, boîte..."
                        value={form.uniteCustom}
                        onChange={e => setForm(f => ({ ...f, uniteCustom: e.target.value }))} />
                    )}
                  </div>
                </div>
              )}

              {/* Prix d'achat — calculé automatiquement à partir du brut + transport ci-dessous */}
              <div className="mb-3">
                <label className="form-label small fw-semibold text-muted">Prix d'achat unitaire *</label>
                <div className="input-group">
                  <input type="number" inputMode="numeric" className="form-control" readOnly disabled
                    style={{ background: 'var(--bs-secondary-bg)', fontWeight: 600 }}
                    value={Math.round((form.prixUnitaire || 0) * 100) / 100} />
                  <span className="input-group-text">FCFA / ps</span>
                </div>
                <div className="text-muted mt-1" style={{ fontSize: 'var(--txt-xs)' }}>
                  Calculé automatiquement : (brut + transport) par {prixUniteActuel}, converti en prix par pièce
                </div>
              </div>

              {/* Mobile : un champ par ligne, sinon le montant est coupé par « par dz » */}
              <div className="row g-2 mb-1">
                <div className="col-12 col-sm-6">
                  <label className="form-label small fw-semibold text-muted">Prix d'achat brut *</label>
                  <div className="input-group">
                    <input type="number" inputMode="numeric" min="0" required className="form-control" placeholder="0"
                      value={form.prixAchatBrut}
                      onChange={e => setForm(f => ({ ...f, prixAchatBrut: e.target.value }))} />
                    <span className="input-group-text bg-body-secondary px-2" style={{ fontSize: 12 }}>par</span>
                    {unitesPrixCommande.length > 1 ? (
                      <select className="form-select" style={{ maxWidth: 80 }}
                        value={prixUniteActuel} onChange={e => changerUniteDuPrix(e.target.value)}>
                        {unitesPrixCommande.map(u => <option key={u} value={u}>{u}</option>)}
                      </select>
                    ) : (
                      <span className="input-group-text bg-body-secondary">{unitesPrixCommande[0]}</span>
                    )}
                  </div>
                </div>
                <div className="col-12 col-sm-6">
                  <label className="form-label small fw-semibold text-muted">Prix de transport</label>
                  <div className="input-group">
                    <input type="number" inputMode="numeric" min="0" className="form-control" placeholder="0"
                      value={form.prixTransport}
                      onChange={e => setForm(f => ({ ...f, prixTransport: e.target.value }))} />
                    <span className="input-group-text bg-body-secondary">par {prixUniteActuel}</span>
                  </div>
                </div>
              </div>

            </form>
          </div>
          {/* Une seule ligne, même sur Android (police plus large que sur iPhone : les boutons passaient sur 2 lignes) */}
          <div className={`modal-footer border-0 px-3 px-sm-4 pb-4 flex-nowrap ${clavierOuvert ? 'd-none' : ''}`}>
            {!commande && etapePrecedente ? (
              <button type="button" className="btn btn-light d-flex align-items-center gap-2 me-auto text-nowrap" onClick={() => setEtape(etapePrecedente)} disabled={envoi}>
                <FontAwesomeIcon icon={faArrowLeft} /> Retour
              </button>
            ) : (
              <button type="button" className="btn btn-light text-nowrap" onClick={fermer} disabled={envoi}>Annuler</button>
            )}
            {/* Brouillon : gardé sur l'appareil, à valider plus tard (serveur injoignable, limite atteinte…) */}
            {fournisseur && (
              <button type="button" className="btn d-flex align-items-center gap-2 text-nowrap"
                style={{ background: 'rgba(245,158,11,0.12)', color: '#b45309', border: '1.5px dashed #f59e0b', borderRadius: 10 }}
                disabled={envoi} title="Garder sur cet appareil sans l'envoyer au serveur"
                onClick={garderEnBrouillon}>
                <FontAwesomeIcon icon={faFilePen} /> Brouillon
              </button>
            )}
            <button type="submit" form="form-commande" className="btn text-white text-nowrap"
              style={{ background: '#00d4aa', borderRadius: 10, minWidth: 'min(140px, 34vw)' }} disabled={envoi}>
              {envoi ? <FontAwesomeIcon icon={faSpinner} spin /> : (commande ? 'Enregistrer' : 'Créer la commande')}
            </button>
          </div>
          </>
          )}
        </div>
      </div>
    </div>

    {confirmFermeture && (
      <ModalConfirmation
        message="Cette commande n'a pas été envoyée. Elle a été gardée automatiquement dans les brouillons : la garder pour la valider plus tard ?"
        onConfirmer={() => { auto.terminer(); setConfirmFermeture(false); onFermer(); }}
        onAnnuler={() => { setConfirmFermeture(false); toast.info('Commande gardée dans les brouillons'); onFermer(); }}
        labelAnnuler="Garder en brouillon"
        labelConfirmer="Supprimer"
      />
    )}
    </>
  );
};

export default ModalCommande;
