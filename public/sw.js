// Service worker GesTrack — deux rôles :
//  1. afficher notre page « Pas de connexion » (public/hors-ligne.html) au lieu de la page
//     d'erreur du navigateur quand on ouvre ou recharge l'appli ou une page vitrine sans réseau ;
//  2. recevoir les notifications push du vendeur (messages des vitrines, rappels de dettes,
//     compte) — voir gestrack-backend/services/pushService.js — en bas de ce fichier.
//
// Volontairement minimal : il ne garde PAS l'appli en cache. En ligne, chaque ouverture va
// toujours chercher la dernière version sur le serveur (pas de risque de rester bloqué sur une
// ancienne version après un déploiement). Les appels à l'API ne passent jamais par lui.
//
// Pour mettre à jour la page hors ligne chez tout le monde : changer VERSION.
const VERSION = 'v1';
const CACHE = `gestrack-hors-ligne-${VERSION}`;
const PAGE_HORS_LIGNE = '/hors-ligne.html';
const FICHIERS = [PAGE_HORS_LIGNE, '/logo192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(FICHIERS.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((cles) => Promise.all(cles
        .filter((c) => c.startsWith('gestrack-hors-ligne-') && c !== CACHE)
        .map((c) => caches.delete(c))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Ouverture d'une page : le réseau d'abord, notre page hors ligne s'il ne répond pas
  if (req.mode === 'navigate') {
    if (url.pathname.startsWith('/api/')) return; // aperçus de partage (robots) : jamais touchés
    event.respondWith(
      fetch(req).catch(() => caches.match(PAGE_HORS_LIGNE)
        .then((page) => page || Response.error()))
    );
    return;
  }

  // Logo de la page hors ligne : depuis le cache s'il n'y a pas de réseau
  if (FICHIERS.includes(url.pathname) && url.pathname !== PAGE_HORS_LIGNE) {
    event.respondWith(fetch(req).catch(() => caches.match(url.pathname)));
  }
});

// ── Notifications push ────────────────────────────────────────────────────────
// Contenu envoyé par le serveur : { title, body, url, kind, tag, silent }
//  - Appli GesTrack ouverte au premier plan : pas de notification système. La page reçoit un
//    message (elle joue son propre son et rafraîchit ses badges) et confirme la réception.
//    Sans confirmation (ex. page vitrine au premier plan), la notification système s'affiche.
//  - Sinon : notification système (son du téléphone, sauf si silent).
const ICONE = '/logo192.png';
const DELAI_REPONSE_PAGE = 600; // ms

const pageRepond = (client, message) => new Promise((resolve) => {
  const canal = new MessageChannel();
  const minuteur = setTimeout(() => resolve(false), DELAI_REPONSE_PAGE);
  canal.port1.onmessage = () => { clearTimeout(minuteur); resolve(true); };
  try { client.postMessage(message, [canal.port2]); } catch { clearTimeout(minuteur); resolve(false); }
});

// Adresse à ouvrir : toujours une page de GesTrack (jamais un autre site)
const urlInterne = (url) => {
  try {
    const u = new URL(url || '/notifications', self.location.origin);
    return u.origin === self.location.origin ? u.href : new URL('/notifications', self.location.origin).href;
  } catch { return new URL('/notifications', self.location.origin).href; }
};

self.addEventListener('push', (event) => {
  let donnees = {};
  try { donnees = event.data ? event.data.json() : {}; } catch { donnees = { body: event.data && event.data.text() }; }
  const contenu = {
    title: donnees.title || 'GesTrack',
    body: donnees.body || '',
    url: urlInterne(donnees.url),
    kind: donnees.kind || 'compte',
    tag: donnees.tag || 'gestrack',
    silent: donnees.silent === true,
  };

  event.waitUntil((async () => {
    const fenetres = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const auPremierPlan = fenetres.filter(c => c.visibilityState === 'visible' && c.focused);
    for (const client of auPremierPlan) {
      if (await pageRepond(client, { type: 'gestrack:push', ...contenu })) return;
    }
    await self.registration.showNotification(contenu.title, {
      body: contenu.body,
      icon: ICONE,
      badge: ICONE,
      data: { url: contenu.url },
      tag: contenu.tag, // même étiquette : remplace la notification précédente au lieu d'empiler
      renotify: !contenu.silent,
      silent: contenu.silent,
      vibrate: contenu.silent ? undefined : [120, 60, 120],
    });
  })());
});

// Clic sur la notification : l'onglet GesTrack déjà ouvert passe au premier plan et va sur la
// bonne page ; sinon un nouvel onglet (ou l'appli installée) s'ouvre
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = urlInterne(event.notification.data && event.notification.data.url);
  event.waitUntil((async () => {
    const fenetres = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existante = fenetres.find(c => new URL(c.url).origin === self.location.origin);
    if (existante) {
      const fenetre = (await existante.focus().catch(() => null)) || existante;
      // L'appli change de page sans se recharger ; sinon (page vitrine, appli pas prête) : navigation
      if (await pageRepond(fenetre, { type: 'gestrack:ouvrir', url })) return;
      try { await fenetre.navigate(url); return; } catch { /* page non contrôlée par ce service worker */ }
    }
    await self.clients.openWindow(url);
  })());
});
