// Description d'application (manifeste PWA) d'une boutique : /api/manifest?slug=<slug>&page=catalogue|boutique
//
// Le navigateur d'un client qui visite une page vitrine propose alors d'installer LA BOUTIQUE
// (son nom, son logo, son catalogue) au lieu de GesTrack. Le contenu vient du serveur
// (GET /vitrine/:slug/manifest : forfait payant seulement, sinon 404 → rien n'est proposé).
//
// Servie depuis l'adresse du site (et non celle du serveur) : le navigateur exige que la page
// d'ouverture de l'application installée soit sur le même site que la description.
// Mise en cache 10 min par Vercel : peu d'appels au serveur, donc peu de lectures Firestore.
// URL de l'API : variable d'environnement Vercel REACT_APP_API_URL (comme api/apercu.js).

module.exports = async (req, res) => {
  const slug = String(req.query.slug || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
  const page = req.query.page === 'boutique' ? 'boutique' : 'catalogue';
  const api = (process.env.REACT_APP_API_URL || process.env.API_URL || '').replace(/\/$/, '');

  try {
    if (!slug || !api) throw new Error('indisponible');
    const r = await fetch(`${api}/vitrine/${slug}/manifest?page=${page}`, { signal: AbortSignal.timeout(6000) });
    if (!r.ok) {
      res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=600');
      return res.status(404).json({ message: 'Introuvable' });
    }
    const corps = await r.json();
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=600, s-maxage=600, stale-while-revalidate=3600');
    return res.status(200).send(JSON.stringify(corps));
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(404).json({ message: 'Introuvable' });
  }
};
