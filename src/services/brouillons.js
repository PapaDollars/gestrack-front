// Brouillons de factures / commandes — gardés uniquement sur cet appareil (localStorage), jamais
// envoyés au serveur tant qu'on ne les valide pas. Utile quand le serveur est injoignable ou que la
// limite Firebase est atteinte : on garde la saisie et on l'enregistre plus tard (tant que les
// données du navigateur ne sont pas effacées).
// Une liste par type ('factures', 'commandes') et par compte connecté (un autre compte sur le même
// téléphone ne voit pas ces brouillons). Préfixe différent de gestrack_cache_ : vider le cache des
// listes ne supprime pas les brouillons.
import { useCallback, useEffect, useRef, useState } from 'react';
import { auth } from '@/services/firebase';

const EVENEMENT = 'gestrack:brouillons';

const cle = (type) => `gestrack_brouillons_${type}_${auth.currentUser?.uid || 'local'}`;

export const listerBrouillons = (type) => {
  try {
    const liste = JSON.parse(localStorage.getItem(cle(type)) || '[]');
    return Array.isArray(liste) ? liste : [];
  } catch {
    return [];
  }
};

const ecrire = (type, liste) => {
  localStorage.setItem(cle(type), JSON.stringify(liste));
  window.dispatchEvent(new CustomEvent(EVENEMENT, { detail: { type } }));
};

const nouvelId = () =>
  `br_${crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;

// Crée (sans id) ou met à jour (même id) un brouillon. Renvoie le brouillon enregistré, ou lève
// une erreur si le stockage du navigateur est plein.
export const enregistrerBrouillon = (type, brouillon) => {
  const liste = listerBrouillons(type);
  const maintenant = new Date().toISOString();
  const existant = brouillon.id && liste.find(b => b.id === brouillon.id);
  const enregistre = {
    ...brouillon,
    id: existant ? brouillon.id : nouvelId(),
    createdAt: existant?.createdAt || maintenant,
    updatedAt: maintenant,
  };
  ecrire(type, existant
    ? liste.map(b => (b.id === enregistre.id ? enregistre : b))
    : [enregistre, ...liste]);
  return enregistre;
};

export const supprimerBrouillon = (type, id) => {
  if (!id) return;
  const liste = listerBrouillons(type);
  if (!liste.some(b => b.id === id)) return;
  ecrire(type, liste.filter(b => b.id !== id));
};

// Liste à jour des brouillons d'un type (rafraîchie à chaque ajout / suppression, y compris
// depuis un autre onglet)
export const useBrouillons = (type) => {
  const [liste, setListe] = useState(() => listerBrouillons(type));
  useEffect(() => {
    const maj = () => setListe(listerBrouillons(type));
    const surStockage = (e) => { if (e.key === cle(type)) maj(); };
    window.addEventListener(EVENEMENT, maj);
    window.addEventListener('storage', surStockage);
    // Le compte connecté peut être connu après le premier affichage
    const desabonner = auth.onAuthStateChanged?.(maj);
    return () => {
      window.removeEventListener(EVENEMENT, maj);
      window.removeEventListener('storage', surStockage);
      desabonner?.();
    };
  }, [type]);
  return liste;
};

// Enregistrement automatique d'un formulaire en brouillon, quelques instants après chaque
// changement (et tout de suite si l'onglet est fermé ou passe en arrière-plan) : une facture ou
// une commande en cours n'est plus perdue (fenêtre fermée par erreur, téléphone qui redémarre…).
// - pret : formulaire rempli (pré-remplissage terminé) ; l'état à ce moment sert de référence, rien
//   n'est enregistré tant que l'utilisateur n'a rien changé (ouvrir une facture pour la regarder
//   ne crée pas de brouillon).
// - contenu : false tant qu'il n'y a rien qui vaille la peine d'être gardé.
// - signature : texte qui change dès que la saisie change (ex. JSON de l'état).
// - construire() : le brouillon à enregistrer (sans id).
// Renvoie sauver() (enregistre tout de suite), terminer() (envoyé au serveur : le brouillon est
// supprimé et plus rien n'est enregistré), idRef et creeIci (brouillon créé pendant cette saisie).
export const useAutoBrouillon = ({ type, idInitial = null, pret, contenu, signature, construire, delai = 700 }) => {
  const idRef = useRef(idInitial);
  const base = useRef(null);
  const termine = useRef(false);
  const enAttente = useRef(false);
  const creeIci = useRef(false);
  const derniers = useRef({ construire, signature });
  derniers.current = { construire, signature };

  const sauver = useCallback(() => {
    enAttente.current = false;
    if (termine.current) return null;
    try {
      const b = enregistrerBrouillon(type, { ...derniers.current.construire(), id: idRef.current || undefined });
      if (!idRef.current) creeIci.current = true;
      idRef.current = b.id;
      base.current = derniers.current.signature;
      return b;
    } catch {
      return null; // stockage plein : la saisie continue, seul le brouillon manque
    }
  }, [type]);

  useEffect(() => {
    if (!pret || termine.current) return undefined;
    if (base.current === null) { base.current = signature; return undefined; }
    if (signature === base.current || !contenu) return undefined;
    enAttente.current = true;
    const t = setTimeout(sauver, delai);
    return () => clearTimeout(t);
  }, [pret, signature, contenu, sauver, delai]);

  // Onglet fermé, rechargé ou mis en arrière-plan (téléphone) : enregistrer ce qui attendait
  useEffect(() => {
    const vider = () => { if (enAttente.current) sauver(); };
    const surVisibilite = () => { if (document.visibilityState === 'hidden') vider(); };
    window.addEventListener('pagehide', vider);
    document.addEventListener('visibilitychange', surVisibilite);
    return () => {
      window.removeEventListener('pagehide', vider);
      document.removeEventListener('visibilitychange', surVisibilite);
      vider();
    };
  }, [sauver]);

  const terminer = useCallback(() => {
    termine.current = true;
    enAttente.current = false;
    supprimerBrouillon(type, idRef.current);
  }, [type]);

  // Enregistre ce qui attend encore (à la fermeture de la fenêtre)
  const vider = useCallback(() => { if (enAttente.current) sauver(); }, [sauver]);

  return { sauver, vider, terminer, idRef, creeIci };
};
