// Service centralisé pour les appels API — avec cache mémoire pour réduire les lectures Firestore
import axios from 'axios';
import { toast } from 'react-toastify';
import { enqueue } from '@/services/syncQueue';
import { cacheManager } from '@/services/cacheManager';
import { auth } from '@/services/firebase';

import { API_URL, ENDPOINTS as EP, PREFIXES_SANS_FILE_ATTENTE } from '@/utils/url/backend';
import { demanderPassagePro } from '@/utils/acces';
import { estLectureSeule, requetePermiseEnLectureSeule, MESSAGE_LECTURE_SEULE } from '@/services/lectureSeule';

const api = axios.create({ baseURL: API_URL, timeout: 20000 });

// Intercepteur requête — attache une clé d'idempotence unique à chaque mutation, générée une
// seule fois puis conservée sur tous les rejeux (voir syncQueue.js). Sans ça, une requête qui
// réussit côté serveur mais dont la réponse se perd (timeout, veille Render) est vue comme
// "échouée" par le client, remise en file, et rejouée toutes les 30s — créant un doublon à
// chaque tentative puisque le serveur ne peut pas savoir que c'est la même action.
const genererCle = () =>
  (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

// Autorisation temporaire reçue après le bon code de l'application (prix d'achat, bénéfices).
// Gardée en mémoire seulement : jamais dans le stockage du navigateur.
let jetonCodePrix = null;
const memoriserJetonPrix = (r) => { if (r?.data?.jeton) jetonCodePrix = r.data.jeton; return r; };

api.interceptors.request.use(async (config) => {
  // Lecture seule (essai ou abonnement terminé) : la requête ne part pas — aucune lecture ni
  // écriture facturée. Les listes sont servies depuis l'appareil (cGet / cRefresh ci-dessous).
  if (estLectureSeule() && !requetePermiseEnLectureSeule(config.url)) {
    const err = new Error(MESSAGE_LECTURE_SEULE);
    err.config = config;
    err.lectureSeule = true;
    // Réponse 403 simulée : pas prise pour une coupure réseau (donc jamais mise en file
    // d'attente), et les pages affichent ce message dans leur alerte d'erreur
    err.response = { status: 403, data: { code: 'LECTURE_SEULE', message: MESSAGE_LECTURE_SEULE } };
    throw err;
  }
  if (jetonCodePrix) {
    config.headers = config.headers || {};
    config.headers['X-Code-Prix'] = jetonCodePrix;
  }
  // Jeton Firebase frais à chaque requête : il expire au bout d'1 h et n'était lu qu'une fois à la
  // connexion. Une fois expiré, le serveur rejetait la requête (prod) ou basculait sur le compte
  // fictif « dev_user » (local) — d'où un profil dev@gestrack.com au lieu du vrai compte.
  // getIdToken() renvoie le jeton en cache et ne le renouvelle que lorsqu'il approche l'expiration.
  const utilisateur = auth.currentUser;
  if (utilisateur) {
    try {
      const token = await utilisateur.getIdToken();
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    } catch { /* hors ligne : on garde l'en-tête existant */ }
  }
  const method = config.method?.toLowerCase();
  if (['post', 'put', 'patch', 'delete'].includes(method) && !config.headers?.['X-Idempotency-Key']) {
    config.headers = config.headers || {};
    config.headers['X-Idempotency-Key'] = genererCle();
  }
  return config;
});

// Intercepteur réponse — met en file d'attente les mutations réseau qui échouent
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const cfg = error.config;
    if (error.lectureSeule) {
      // Action (ajout, modification…) : fenêtre « Choisir un plan » ; lecture : rejetée, la
      // liste est reprise depuis l'appareil par cGet / cRefresh
      if (cfg?.method?.toLowerCase() !== 'get') demanderPassagePro(error.response.data);
      return Promise.reject(error);
    }
    // Accès payant refusé (compte en attente d'approbation, essai expiré, bloqué) :
    // le Layout affiche l'écran de blocage à la place de l'application.
    const codeAcces = error.response?.status === 403 && error.response?.data?.code;
    const codeServeur = error.response?.data?.code;
    // Version gratuite limitée (fonction réservée à la version Pro) ou limite du jour atteinte :
    // fenêtre « Passer à la version Pro » — le reste de l'application reste utilisable
    if (codeServeur === 'ACCES_LIMITE' || codeServeur === 'QUOTA_JOUR' || codeServeur === 'MODULE_PLAN') {
      demanderPassagePro(error.response.data);
    } else if (typeof codeAcces === 'string' && codeAcces.startsWith('ACCES_')) {
      window.dispatchEvent(new CustomEvent('gestrack:acces-refuse', { detail: error.response.data }));
    }
    const estErreurReseau = !error.response; // pas de réponse = serveur injoignable
    const estMutation = cfg && ['post', 'put', 'patch', 'delete'].includes(cfg.method?.toLowerCase());
    const estMultipart = cfg?.headers?.['Content-Type']?.includes('multipart');
    // Le suivi de vue (catalogue public) est un simple ping statistique fire-and-forget :
    // pas de mise en file ni de toast si le visiteur (anonyme) est hors ligne ou si le
    // serveur est en veille, ça n'a aucune valeur métier à rejouer.
    const estVueTracking = cfg?.url?.includes(EP.vitrine.prefixeCatalogue) && cfg?.url?.includes(EP.vitrine.suffixeVue);
    const estExclus = estVueTracking || PREFIXES_SANS_FILE_ATTENTE.some(p => cfg?.url?.includes(p));
    const estRejeu = cfg?.headers?.['X-Sync-Replay'] === '1'; // rejeu depuis la file → ne pas re-mettre en file
    // Facture / commande (option sansFileAttente) : serveur injoignable → l'écran la garde en
    // brouillon au lieu de la file d'attente (rejouée plus tard, elle serait abandonnée en cas de
    // stock insuffisant ou de doublon). Délai dépassé : la requête a peut-être été reçue, elle
    // passe par la file comme avant (rejeu protégé par la clé d'idempotence).
    const versBrouillon = cfg?.sansFileAttente === true && error.code !== 'ECONNABORTED' && error.code !== 'ETIMEDOUT';

    if (estErreurReseau && estMutation && !estMultipart && !estExclus && !estRejeu && !versBrouillon) {
      enqueue(cfg);
      // Notifier le contexte (si disponible) — on dispatch un event custom
      window.dispatchEvent(new CustomEvent('gestrack:queued'));
      // Prévenir clairement l'utilisateur : ce n'est PAS encore enregistré, juste mis en attente.
      // Sans ça, les écrans appelants (qui ne vérifient pas `queued`) affichent un faux message
      // de succès alors que le serveur (souvent endormi sur un hébergement gratuit) n'a rien reçu.
      toast.warning(
        "Serveur injoignable (probablement en veille) — l'action a été mise en attente et sera synchronisée automatiquement dès que la connexion revient. Ce n'est pas encore enregistré, ne comptez pas dessus tant que vous n'avez pas vu la confirmation.",
        { toastId: 'gestrack-file-attente', autoClose: 8000 }
      );
      // Retourner une réponse factice pour ne pas faire crasher l'UI
      return Promise.resolve({ data: { queued: true, offline: true }, status: 202, queued: true });
    }

    // Pour les GET, essayer le cache localStorage en fallback
    if (!estMutation && estErreurReseau && cfg?.method?.toLowerCase() === 'get') {
      const cacheKey = cfg.url?.replace(/^\//, '').replace(/\//g, '_');
      if (cacheKey) {
        const cached = cacheManager.get(cacheKey);
        if (cached?.data) {
          // Retourner le cache avec un flag pour indiquer que c'est du cache
          return Promise.resolve({
            data: cached.data,
            status: 200,
            fromCache: true,
            cacheAge: cached.age,
          });
        }
      }
    }

    return Promise.reject(error);
  }
);

// ─────────────────────────────────────────────────────────────────────────────
// Cache mémoire — persiste tant que l'onglet est ouvert
// Les mutations invalident automatiquement les clés concernées
// ─────────────────────────────────────────────────────────────────────────────
const _cache = {};

// Cache permanent — ne se vide que sur mutation, jamais par durée
// Données sensibles (bénéfices) : jamais copiées dans le stockage du navigateur, où elles
// resteraient lisibles sur un téléphone partagé
const NON_PERSISTES = new Set(['finances']);
NON_PERSISTES.forEach(k => cacheManager.clear(k)); // copies laissées par les anciennes versions

const cGet = async (key, fetcher) => {
  if (_cache[key]) return _cache[key];
  try {
    const result = await fetcher();
    // Ne jamais re-persister une réponse déjà repliée sur le cache (fromCache) comme si
    // elle était fraîche — ça prolongerait artificiellement sa durée de vie (voir cacheManager).
    if (!result.fromCache) {
      _cache[key] = result;
      if (!NON_PERSISTES.has(key)) cacheManager.set(key, result.data);
    }
    return result;
  } catch (error) {
    if (NON_PERSISTES.has(key)) throw error;
    // Si erreur, essayer localStorage
    const cached = cacheManager.get(key);
    if (cached?.data) {
      console.warn(`API call failed for ${key}, using cached data`);
      return { data: cached.data, fromCache: true };
    }
    throw error;
  }
};

const cDel = (...keys) => keys.forEach(k => delete _cache[k]);

// Données d'une liste déjà chargée (mémoire, sinon copie du navigateur) SANS jamais appeler le
// serveur : null si elle n'a pas encore été chargée. Pour un affichage d'appoint (ex. photos des
// produits dans les Messages) qui ne doit coûter aucune lecture.
export const lireCacheSansRequete = (key) => _cache[key]?.data || cacheManager.get(key)?.data || null;

// Appel forcé (bypass cache) puis mise à jour du cache
const cRefresh = async (key, fetcher) => {
  try {
    const result = await fetcher();
    if (!result.fromCache) {
      _cache[key] = result;
      if (!NON_PERSISTES.has(key)) cacheManager.set(key, result.data);
    }
    return result;
  } catch (error) {
    if (NON_PERSISTES.has(key)) throw error;
    // En fallback, retourner le cache s'il existe
    const cached = cacheManager.get(key);
    if (cached?.data) {
      console.warn(`API refresh failed for ${key}, using cached data`);
      return { data: cached.data, fromCache: true };
    }
    throw error;
  }
};

// Exposé pour forcer un rechargement depuis n'importe quelle page
export const invalidateCache = (...keys) => cDel(...keys);
export const invalidateAll   = () => Object.keys(_cache).forEach(k => delete _cache[k]);

// À vérifier après chaque mutation avant d'afficher un message de succès : si true,
// la requête n'a PAS atteint le serveur (mise en file d'attente locale en attendant la reconnexion).
export const estMisEnAttente = (response) => response?.data?.queued === true;

// Serveur injoignable (pas de réponse, hors délai dépassé) : l'envoi n'est jamais arrivé
export const estServeurInjoignable = (err) =>
  !!err && !err.response && err.code !== 'ECONNABORTED' && err.code !== 'ETIMEDOUT';

// ─────────────────────────────────────────────────────────────────────────────
// CLIENTS
// ─────────────────────────────────────────────────────────────────────────────
export const clientsAPI = {
  getAll:       ()           => cGet('clients', () => api.get(EP.clients.racine)),
  getById:      (id)         => api.get(EP.clients.parId(id)),
  create:       (fd)         => api.post(EP.clients.racine, fd, { headers: { 'Content-Type': 'multipart/form-data' } })
                                   .then(r => { cDel('clients'); return r; }),
  update:       (id, fd)     => api.put(EP.clients.parId(id), fd, { headers: { 'Content-Type': 'multipart/form-data' } })
                                   .then(r => { cDel('clients'); return r; }),
  delete:       (id)         => api.delete(EP.clients.parId(id))
                                   .then(r => { cDel('clients', 'dettes'); return r; }),
  getHistorique:(id)         => api.get(EP.clients.historique(id)),
};

// ─────────────────────────────────────────────────────────────────────────────
// DETTES
// ─────────────────────────────────────────────────────────────────────────────
// Chaque mutation de dette recalcule aussi totalDette côté serveur (voir dettesController.js) —
// il faut donc invalider le cache 'clients' en plus de 'dettes', sinon la page /clients continue
// d'afficher l'ancien total tant qu'aucune mutation de client n'a eu lieu.
// Plans d'abonnement (page /tarifs) — public
export const plansAPI = {
  get: () => api.get(EP.plans),
};

export const dettesAPI = {
  getAll:       ()           => cGet('dettes', () => api.get(EP.dettes.racine)),
  getByClient:  (clientId)   => api.get(EP.dettes.parClient(clientId)),
  getARelancer: ()           => cGet('dettes_relancer', () => api.get(EP.dettes.aRelancer)),
  create:       (cId, data)  => api.post(EP.dettes.parClient(cId), data)
                                   .then(r => { cDel('dettes', 'dettes_relancer', 'clients'); return r; }),
  ajouter:      (id, data)   => api.patch(EP.dettes.ajouter(id), data)
                                   .then(r => { cDel('dettes', 'dettes_relancer', 'clients'); return r; }),
  reduire:      (id, data)   => api.patch(EP.dettes.reduire(id), data)
                                   .then(r => { cDel('dettes', 'dettes_relancer', 'clients'); return r; }),
  abandonner:   (id, data)   => api.patch(EP.dettes.abandonner(id), data)
                                   .then(r => { cDel('dettes', 'dettes_relancer', 'clients'); return r; }),
  // Modifier une dette créée directement (montant, date, description)
  modifier:     (id, data)   => api.put(EP.dettes.parId(id), data)
                                   .then(r => { cDel('dettes', 'dettes_relancer', 'clients'); return r; }),
  delete:       (id)         => api.delete(EP.dettes.parId(id))
                                   .then(r => { cDel('dettes', 'dettes_relancer', 'clients'); return r; }),
  getHistorique:(id)         => api.get(EP.dettes.historique(id)),
  // Corrections de l'historique (code de l'application requis)
  annulerLigne: (id, histoId, codeApp) => api.post(EP.dettes.annulerLigne(id, histoId), { codeApp })
                                   .then(r => { cDel('dettes', 'dettes_relancer', 'clients'); return r; }),
  modifierLigne:(id, histoId, data)    => api.patch(EP.dettes.ligne(id, histoId), data)
                                   .then(r => { cDel('dettes', 'dettes_relancer', 'clients'); return r; }),
};

// ─────────────────────────────────────────────────────────────────────────────
// PRODUITS (boutique)
// ─────────────────────────────────────────────────────────────────────────────
export const produitsAPI = {
  getAll:       ()           => cGet('produits', () => api.get(EP.produits.racine)),
  getPrixAchat: (id)         => api.get(EP.produits.prixAchat(id)),
  verifierMdp:  (mdp)        => api.post(EP.produits.verifierMdp, { motDePasse: mdp }).then(memoriserJetonPrix),
  // Export imprimé : { boutique: [ids], magasin: [ids] } → { boutique: {id: prix}, magasin: {id: prix} }
  prixAchatExport: (ids)      => api.post(EP.produits.prixAchatExport, ids),
  // Soldes / Vente Flash sur plusieurs produits (le produit lié du magasin suit)
  enregistrerPromotions: (changements) => api.put(EP.produits.promotions, { changements })
                                   .then(r => { cDel('produits', 'magasin', 'finances'); return r; }),
  // 'magasin' invalidé aussi : la création/modification peut lier ou synchroniser
  // ce produit avec son équivalent magasin (nom, prix, catégorie...)
  create:       (fd)         => api.post(EP.produits.racine, fd, { headers: { 'Content-Type': 'multipart/form-data' } })
                                   .then(r => { cDel('produits', 'magasin', 'finances'); return r; }),
  update:       (id, fd)     => api.put(EP.produits.parId(id), fd, { headers: { 'Content-Type': 'multipart/form-data' } })
                                   .then(r => { cDel('produits', 'magasin', 'finances'); return r; }),
  ajouterStock: (id, data)   => api.patch(EP.produits.ajouterStock(id), data)
                                   .then(r => { cDel('produits'); return r; }),
  reduireStock: (id, data)   => api.patch(EP.produits.reduireStock(id), data)
                                   .then(r => { cDel('produits', 'finances'); return r; }),
  ajusterStock: (id, data)   => api.patch(EP.produits.ajusterStock(id), data)
                                   .then(r => { cDel('produits', 'finances'); return r; }),
  delete:       (id)         => api.delete(EP.produits.parId(id))
                                   .then(r => { cDel('produits', 'magasin', 'finances'); return r; }),
  getHistorique:     (id)              => api.get(EP.produits.historique(id)),
  annulerMouvement:  (produitId, histoId) => api.post(EP.produits.annulerMouvement(produitId, histoId))
                                               .then(r => { cDel('produits', 'finances'); return r; }),
  definirPrixVisibleCatalogue: (produits) => api.put(EP.prixVisibleCatalogue, { produits })
                                               .then(r => { cDel('produits'); return r; }),
};

// ─────────────────────────────────────────────────────────────────────────────
// TYPES DE PRODUITS
// ─────────────────────────────────────────────────────────────────────────────
export const typesProduitAPI = {
  getAll:  () =>    cGet('types_produit', () => api.get(EP.typesProduits.racine)),
  ajouter: (nom) => api.post(EP.typesProduits.racine, { nom })
                       .then(r => { cDel('types_produit'); return r; }),
  modifier: (id, nom) => api.put(EP.typesProduits.parId(id), { nom })
                             .then(r => { cDel('types_produit'); return r; }),
  supprimer: (id) => api.delete(EP.typesProduits.parId(id))
                         .then(r => { cDel('types_produit'); return r; }),
};

// ─────────────────────────────────────────────────────────────────────────────
// NOTIFICATIONS
// ─────────────────────────────────────────────────────────────────────────────
export const notificationsAPI = {
  getAll:       ()   => cGet('notifications', () => api.get(EP.notifications.racine)),
  marquerLu:    (id) => api.patch(EP.notifications.lire(id))
                           .then(r => { cDel('notifications'); return r; }),
  marquerToutLu:()   => api.patch(EP.notifications.lireTout)
                           .then(r => { cDel('notifications'); return r; }),
  // Contourne le cache — à l'arrivée d'une notification push, appli ouverte
  refresh:      ()   => cRefresh('notifications', () => api.get(EP.notifications.racine)),
};

// Notifications push et préférences (Paramètres › Notifications) — voir services/notificationsPush.js
export const pushAPI = {
  clePublique: ()         => api.get(EP.push.clePublique),
  abonner:     (abonnement) => api.post(EP.push.abonner, abonnement),
  desabonner:  (endpoint) => api.post(EP.push.desabonner, { endpoint }),
};
export const preferencesNotifAPI = {
  get:    ()      => api.get(EP.auth.preferences),
  update: (maj)   => api.put(EP.auth.preferences, maj),
};

// ─────────────────────────────────────────────────────────────────────────────
// PARAMÈTRES
// ─────────────────────────────────────────────────────────────────────────────
export const parametresAPI = {
  get:    ()     => cGet('parametres', () => api.get(EP.parametres.racine)),
  update: (data) => api.put(EP.parametres.racine, data)
                       .then(r => { cDel('parametres'); return r; }),
  // nonUtilisees : seulement les images qu'aucun produit n'utilise (Paramètres › Galeries)
  getImages:       (nonUtilisees = false) => api.get(EP.parametres.images, nonUtilisees ? { params: { nonUtilisees: 1 } } : undefined),
  uploaderImages:  (fichiers)   => {
    const fd = new FormData();
    fichiers.forEach(f => fd.append('images', f));
    return api.post(EP.parametres.images, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
  },
  supprimerImage:  (publicId)   => api.delete(EP.parametres.supprimerImage(publicId)),
  // Logo de l'entreprise (écran de chargement, pages vitrine)
  uploaderLogo:    (fichier, formeLogo = 'cercle') => {
    const fd = new FormData();
    fd.append('formeLogo', formeLogo);
    fd.append('logo', fichier);
    return api.post(EP.parametres.logo, fd, { headers: { 'Content-Type': 'multipart/form-data' } })
      .then(r => { cDel('parametres'); return r; });
  },
  supprimerLogo:   ()           => api.delete(EP.parametres.logo).then(r => { cDel('parametres'); return r; }),
};

// ─────────────────────────────────────────────────────────────────────────────
// MAGASIN
// ─────────────────────────────────────────────────────────────────────────────
// Dépôts (plusieurs magasins de réserve, plan A.3). Liste gardée en mémoire, relue après
// chaque modification.
export const depotsAPI = {
  getAll:    ()         => cGet('depots', () => api.get(EP.depots.racine)),
  create:    (data)     => api.post(EP.depots.racine, data).then(r => { cDel('depots'); return r; }),
  update:    (id, data) => api.put(EP.depots.parId(id), data).then(r => { cDel('depots'); return r; }),
  supprimer: (id)       => api.delete(EP.depots.parId(id)).then(r => { cDel('depots'); return r; }),
};

// Inventaire du stock (versions Pro). Pas de cache : plusieurs téléphones peuvent compter en
// même temps, chaque ouverture lit l'état réel.
export const inventairesAPI = {
  // depot : dépôt du Magasin (null = Dépôt principal ; plusieurs dépôts : plan A.3)
  enCours: (lieu, depot = null) => api.get(EP.inventaires.enCours, { params: { lieu, ...(depot && { depot }) } }),
  liste:   (lieu, depot = null) => api.get(EP.inventaires.racine, { params: { lieu, ...(depot && { depot }) } }),
  get:     (id)                => api.get(EP.inventaires.parId(id)),
  creer:   (data)              => api.post(EP.inventaires.racine, data),
  compter: (id, produitId, data) => api.put(EP.inventaires.comptage(id, produitId), data),
  valeur:  (id)                => api.get(EP.inventaires.valeur(id)),
  // Corriger tout de suite le stock d'un seul produit (l'inventaire reste ouvert)
  corriger: (id, produitId)     => api.post(EP.inventaires.corriger(id, produitId))
                                   .then(r => { cDel('produits', 'magasin'); return r; }),
  // Stocks corrigés : listes de produits et finances à relire
  valider: (id)                => api.post(EP.inventaires.valider(id))
                                   .then(r => { cDel('produits', 'magasin', 'finances'); return r; }),
  annuler: (id)                => api.delete(EP.inventaires.parId(id)),
};

export const magasinAPI = {
  // Historique des transferts d'un dépôt ('principal' | id | 'tous'), 20 par page. Pas de cache :
  // lu seulement à l'ouverture de la fenêtre.
  transferts: (depot, apres = null) => api.get(EP.magasin.transferts, { params: { depot, ...(apres && { apres }) } }),
  // Transfert vers un autre dépôt : { depotId, transferts: [{ produitId, quantite, unite }] }
  transfertDepot: (data) => api.post(EP.magasin.transfertDepot, data)
                              .then(r => { cDel('magasin', 'produits'); return r; }),
  getAll:       ()           => cGet('magasin', () => api.get(EP.magasin.racine)),
  getPrixAchat: (id)         => api.get(EP.magasin.prixAchat(id)),
  verifierMdp:  (mdp)        => api.post(EP.magasin.verifierMdp, { motDePasse: mdp }).then(memoriserJetonPrix),
  enregistrerPromotions: (changements) => api.put(EP.magasin.promotions, { changements })
                                   .then(r => { cDel('magasin', 'produits', 'finances'); return r; }),
  // 'produits' invalidé aussi : la création/modification peut lier ou synchroniser
  // ce produit avec son équivalent boutique (nom, prix, catégorie...)
  create:       (fd)         => api.post(EP.magasin.racine, fd, { headers: { 'Content-Type': 'multipart/form-data' } })
                                   .then(r => { cDel('magasin', 'produits', 'finances'); return r; }),
  update:       (id, fd)     => api.put(EP.magasin.parId(id), fd, { headers: { 'Content-Type': 'multipart/form-data' } })
                                   .then(r => { cDel('magasin', 'produits', 'finances'); return r; }),
  ajouterStock: (id, data)   => api.patch(EP.magasin.ajouterStock(id), data)
                                   .then(r => { cDel('magasin'); return r; }),
  // 'produits' invalidé aussi : une sortie magasin peut transférer du stock vers la boutique
  reduireStock: (id, data)   => api.patch(EP.magasin.reduireStock(id), data)
                                   .then(r => { cDel('magasin', 'produits', 'finances'); return r; }),
  ajusterStock: (id, data)   => api.patch(EP.magasin.ajusterStock(id), data)
                                   .then(r => { cDel('magasin', 'finances'); return r; }),
  delete:       (id)         => api.delete(EP.magasin.parId(id))
                                   .then(r => { cDel('magasin', 'produits', 'finances'); return r; }),
  getHistorique:     (id)              => api.get(EP.magasin.historique(id)),
  annulerMouvement:  (produitId, histoId) => api.post(EP.magasin.annulerMouvement(produitId, histoId)),
  // 'produits' invalidé aussi : chaque transfert réussi alimente son produit boutique
  transfertGroupe:   (transferts)      => api.post(EP.magasin.transfertGroupe, { transferts })
                                            .then(r => { cDel('magasin', 'produits', 'finances'); return r; })
                                               .then(r => { cDel('magasin', 'finances'); return r; }),
};

// ─────────────────────────────────────────────────────────────────────────────
// COMPTE PERSONNEL
// ─────────────────────────────────────────────────────────────────────────────
export const compteAPI = {
  getAll:  ()         => cGet('compte', () => api.get(EP.compte.racine)),
  create:  (data)     => api.post(EP.compte.racine, data)
                            .then(r => { cDel('compte'); return r; }),
  update:  (id, data) => api.put(EP.compte.parId(id), data)
                            .then(r => { cDel('compte'); return r; }),
  delete:  (id)       => api.delete(EP.compte.parId(id))
                            .then(r => { cDel('compte'); return r; }),
};

// ─────────────────────────────────────────────────────────────────────────────
// FINANCES MÉTIER
// ─────────────────────────────────────────────────────────────────────────────
export const financesAPI = {
  get: () => cGet('finances', () => api.get(EP.finances)),
  refresh: () => cRefresh('finances', () => api.get(EP.finances)),
};

// ─────────────────────────────────────────────────────────────────────────────
// PROFIL UTILISATEUR
// ─────────────────────────────────────────────────────────────────────────────
export const fournisseursAPI = {
  getAll:          ()                => api.get(EP.fournisseurs.racine),
  create:          (data, opts = {}) => { const isfd = data instanceof FormData; return api.post(EP.fournisseurs.racine, data, isfd ? { ...opts, headers: { 'Content-Type': 'multipart/form-data' } } : opts); },
  update:          (id, data, opts = {}) => { const isfd = data instanceof FormData; return api.put(EP.fournisseurs.parId(id), data, isfd ? { ...opts, headers: { 'Content-Type': 'multipart/form-data' } } : opts); },
  delete:          (id)              => api.delete(EP.fournisseurs.parId(id)),
  ajouterLivraison:(id, data)        => api.post(EP.fournisseurs.livraisons(id), data),
  validerLivraison:(id, lid, data={})=> api.post(EP.fournisseurs.validerLivraison(id, lid), data),
  // Livraison pas encore validée seulement (ex. enregistrée deux fois)
  supprimerLivraison:(id, lid)       => api.delete(EP.fournisseurs.livraison(id, lid)),
};

// Liste gardée sur l'appareil (comme clients / produits) : sans connexion, on peut encore choisir
// le fournisseur d'une commande et la garder en brouillon
export const fournisseursContactsAPI = {
  getAll: ()         => cGet('fournisseursContacts', () => api.get(EP.fournisseursContacts.racine)),
  create: (data)     => api.post(EP.fournisseursContacts.racine, data).then(r => { cDel('fournisseursContacts'); return r; }),
  update: (id, data) => api.put(EP.fournisseursContacts.parId(id), data).then(r => { cDel('fournisseursContacts'); return r; }),
  delete: (id)       => api.delete(EP.fournisseursContacts.parId(id)).then(r => { cDel('fournisseursContacts'); return r; }),
};

// Vitrine publique — pas d'authentification requise
export const vitrineAPI = {
  getCatalogue:    (slug)             => api.get(EP.vitrine.catalogue(slug)),
  getInfosBoutique:(slug)             => api.get(EP.vitrine.infos(slug)),
  acceder:         (slug, motDePasse) => api.post(EP.vitrine.acces(slug), { motDePasse }),
  envoyerMessage:  (slug, data)       => api.post(EP.vitrine.message(slug), data),
  enregistrerVue:  (slug, data)       => api.post(EP.vitrine.vue(slug), data),
  getPourVous:     (slug, visiteurId) => api.get(EP.vitrine.pourVous(slug), { params: { visiteurId } }),
  getHistorique:   (slug, visiteurId) => api.get(EP.vitrine.historique(slug), { params: { visiteurId } }),
};

// Messages reçus depuis le catalogue public (réservation produit / contact général)
export const messagesAPI = {
  getAll:        ()   => cGet('messages', () => api.get(EP.messages.racine)),
  // Contourne le cache — utilisé pour le sondage périodique (badge + page Messages), sinon
  // un nouveau message envoyé depuis le catalogue public (session anonyme, jamais notifiée
  // du côté boutique) resterait invisible tant que le cache mémoire n'est pas vidé.
  refresh:       ()   => cRefresh('messages', () => api.get(EP.messages.racine)),
  marquerLu:     (id) => api.patch(EP.messages.lire(id)).then(r => { cDel('messages'); return r; }),
  marquerToutLu: ()   => api.patch(EP.messages.lireTout).then(r => { cDel('messages'); return r; }),
  delete:        (id) => api.delete(EP.messages.parId(id)).then(r => { cDel('messages'); return r; }),
};

export const facturesAPI = {
  getAll:  ()           => api.get(EP.factures.racine),
  // 'finances' invalidé aussi : une facture (création, modif de lignes, remise...) change
  // le stock et/ou le bénéfice affichés dans Mes Finances.
  create:  (data, opts = {}) => api.post(EP.factures.racine, data, opts)
                              .then(r => { cDel('dettes', 'dettes_relancer', 'clients', 'finances'); return r; }),
  update:  (id, data, opts = {}) => api.put(EP.factures.parId(id), data, opts)
                              .then(r => { cDel('dettes', 'dettes_relancer', 'clients', 'finances'); return r; }),
  delete:  (id)         => api.delete(EP.factures.parId(id))
                              .then(r => { cDel('dettes', 'dettes_relancer', 'clients', 'finances'); return r; }),
  getById: (id)         => api.get(EP.factures.parId(id)),
};

// Authentification (inscription / mot de passe oublié)
export const authAPI = {
  envoyerCode:      (email)       => api.post(EP.auth.envoyerCode, { email }),
  inscrire:         (data)        => api.post(EP.auth.inscription, data),
  envoyerCodeReset: (email)       => api.post(EP.auth.envoyerCodeReset, { email }),
  reinitialiserMdp: (data)        => api.post(EP.auth.reinitialiserMdp, data),
  connexionGoogle:  (credential)  => api.post(EP.auth.google, { credential }),
  methodeConnexion: (email)       => api.post(EP.auth.methodeConnexion, { email }),
};

// Santé du serveur (détection hors ligne)
export const santeAPI = {
  verifier: (options) => api.get(EP.sante, options),
};

export const profilAPI = {
  get:    ()     => api.get(EP.auth.moi),
  update: (data) => api.put(EP.auth.moi, data),
  // Changement de mot de passe : code envoyé à l'email du compte, puis validation
  envoyerCodeMotDePasse: ()     => api.post(EP.auth.codeMotDePasse),
  changerMotDePasse:     (data) => api.post(EP.auth.motDePasse, data),
  // Code d'accès aux prix d'achat (différent du mot de passe de connexion)
  etatCodePrix:    ()     => api.get(EP.auth.codePrix),
  changerCodePrix: (data) => api.put(EP.auth.codePrix, data),
  // Suppression du compte : état, code par email, demande ({ code, confirmation: 'SUPPRIMER' })
  etatSuppression:        ()     => api.get(EP.auth.suppression),
  envoyerCodeSuppression: ()     => api.post(EP.auth.codeSuppression),
  demanderSuppression:    (data) => api.post(EP.auth.suppression, data),
};

export const preferencesAPI = {
  get:    (cle)         => api.get(EP.preferences(cle)),
  update: (cle, data)   => api.put(EP.preferences(cle), data),
};

export default api;
