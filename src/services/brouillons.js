// Brouillons de factures / commandes — gardés uniquement sur cet appareil (localStorage), jamais
// envoyés au serveur tant qu'on ne les valide pas. Utile quand le serveur est injoignable ou que la
// limite Firebase est atteinte : on garde la saisie et on l'enregistre plus tard (tant que les
// données du navigateur ne sont pas effacées).
// Une liste par type ('factures', 'commandes') et par compte connecté (un autre compte sur le même
// téléphone ne voit pas ces brouillons). Préfixe différent de gestrack_cache_ : vider le cache des
// listes ne supprime pas les brouillons.
import { useEffect, useState } from 'react';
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
