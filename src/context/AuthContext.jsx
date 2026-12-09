// Contexte global d'authentification Firebase
import React, { createContext, useContext, useState, useEffect } from 'react';
import { signInWithEmailAndPassword, signOut, onAuthStateChanged, signInWithCustomToken } from 'firebase/auth';
import { auth } from '@/services/firebase';
import api, { invalidateAll, authAPI } from '@/services/api';
import { cacheManager } from '@/services/cacheManager';
import { desactiverSurCetAppareil } from '@/services/notificationsPush';

// Déconnexion : cet appareil ne reçoit plus les notifications push du compte (au plus 3 s
// d'attente, pour ne jamais retarder la déconnexion sans réseau)
const desabonnerAvantDeconnexion = () => Promise.race([
  desactiverSurCetAppareil().catch(() => {}),
  new Promise(r => setTimeout(r, 3000)),
]);

// Dernier compte connecté sur cet appareil : si un autre compte se connecte (ou à la
// déconnexion), les données mises en cache par le précédent sont effacées — sinon le
// nouveau compte pourrait voir ses clients, produits ou finances.
const CLE_DERNIER_UID = 'gestrack_dernier_uid';
const viderCachesSiChangementDeCompte = (uid) => {
  let precedent = null;
  try { precedent = localStorage.getItem(CLE_DERNIER_UID); } catch { /* stockage indisponible */ }
  if ((precedent || null) === (uid || null)) return;
  invalidateAll();
  cacheManager.clearAll();
  // Autres traces du compte précédent : prénoms et comptages d'inventaire, dépôt affiché,
  // positions et filtres des pages (session). La file des actions pas encore envoyées est
  // gardée : elle n'est rejouée que pour son propre compte (services/syncQueue.js).
  try {
    Object.keys(localStorage)
      .filter(k => k.startsWith('gestrack_inventaire_') || k === 'gestrack_depot_actif')
      .forEach(k => localStorage.removeItem(k));
    sessionStorage.clear();
  } catch { /* stockage indisponible */ }
  try {
    if (uid) localStorage.setItem(CLE_DERNIER_UID, uid);
    else localStorage.removeItem(CLE_DERNIER_UID);
  } catch { /* stockage indisponible */ }
};

const AuthContext = createContext();
const INACTIVITE_MAX = 72 * 60 * 60 * 1000; // 72 heures en ms
const CLE_ACTIVITE = 'gestrack_derniere_activite';

export const AuthProvider = ({ children }) => {
  const [utilisateur, setUtilisateur] = useState(null);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState('');

  // Mettre à jour le timestamp d'activité à chaque interaction
  useEffect(() => {
    const majActivite = () => localStorage.setItem(CLE_ACTIVITE, Date.now().toString());
    const evenements = ['mousedown', 'keydown', 'touchstart', 'scroll'];
    evenements.forEach(e => window.addEventListener(e, majActivite, { passive: true }));
    return () => evenements.forEach(e => window.removeEventListener(e, majActivite));
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      // Avant tout chargement de données : effacer les caches d'un autre compte
      viderCachesSiChangementDeCompte(user?.uid);
      if (user) {
        // Vérifier l'inactivité de 72h
        const derniere = parseInt(localStorage.getItem(CLE_ACTIVITE) || '0');
        if (derniere && Date.now() - derniere > INACTIVITE_MAX) {
          await desabonnerAvantDeconnexion();
          await signOut(auth);
          localStorage.removeItem(CLE_ACTIVITE);
          setUtilisateur(null);
          delete api.defaults.headers.common['Authorization'];
          setChargement(false);
          return;
        }
        const token = await user.getIdToken();
        api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
        localStorage.setItem(CLE_ACTIVITE, Date.now().toString());
      } else {
        delete api.defaults.headers.common['Authorization'];
      }
      setUtilisateur(user || null);
      setChargement(false);
    });
    return unsubscribe;
  }, []);

  const connexion = async (email, motDePasse) => {
    setErreur('');
    try {
      await signInWithEmailAndPassword(auth, email, motDePasse);
      return true;
    } catch {
      // Compte créé avec Google (sans mot de passe) : on guide l'utilisateur
      const methode = await authAPI.methodeConnexion(email).then(r => r.data).catch(() => null);
      setErreur(methode?.code === 'GOOGLE_ACCOUNT' ? methode.message : 'Email ou mot de passe incorrect.');
      return false;
    }
  };

  const connexionAvecToken = async (customToken) => {
    await signInWithCustomToken(auth, customToken);
  };

  const deconnexion = async () => {
    await desabonnerAvantDeconnexion();
    await signOut(auth);
    setUtilisateur(null);
    delete api.defaults.headers.common['Authorization'];
  };

  return (
    <AuthContext.Provider value={{ utilisateur, chargement, erreur, connexion, connexionAvecToken, deconnexion }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
