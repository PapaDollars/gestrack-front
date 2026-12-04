// Paramètres › Abonnement : noms des plans, durées et statuts (mêmes codes que le serveur,
// services/plans.js et services/accesService.js)
export const NOMS_PLANS = { 'A.1': 'Basic', 'A.2': 'Pro', 'A.3': 'Business', SM: 'Sur devis' };
export const DUREES_PLANS = { '1mois': '1 mois', '3mois': '3 mois', '1an': '1 an' };

// Libellé d'un plan : « A.2 Pro », « Offre sur devis »
export const libellePlan = (code) => {
  if (!code) return '';
  if (code === 'SM') return 'Offre sur devis';
  return NOMS_PLANS[code] ? `${code} ${NOMS_PLANS[code]}` : code;
};

// Nom affiché d'une ligne de l'historique (ou du plan en cours)
export const titreEntree = ({ statut, plan }) => {
  if (statut === 'essai') return `Essai gratuit${plan ? ` (plan ${libellePlan(plan)})` : ''}`;
  if (statut === 'limite') return 'Version gratuite';
  if (statut === 'actif') return plan ? `Plan ${libellePlan(plan)}` : 'Version Pro';
  if (statut === 'en_attente') return 'En attente d\'activation';
  if (statut === 'bloque') return 'Compte bloqué';
  return 'Plan';
};

export const dateFr = (iso) => (iso
  ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
  : '');

export const nombre = (n) => Number(n || 0).toLocaleString('fr-FR');

// Couleur de la barre selon le niveau d'utilisation
export const couleurNiveau = (pourcent) => (pourcent >= 100 ? '#dc2626' : pourcent >= 80 ? '#d97706' : '#16a34a');
