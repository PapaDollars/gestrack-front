// Champs numériques (prix, quantités…) : dans le navigateur, faire tourner la molette de la
// souris au-dessus d'un champ nombre actif augmente ou diminue sa valeur — on croit faire
// défiler la page et on modifie un prix sans s'en rendre compte. Correction globale, pour
// tous les formulaires de l'application : le champ perd le focus dès que la molette tourne
// dessus, la valeur ne bouge plus et la page défile normalement.
export const bloquerMoletteSurChampsNombre = () => {
  document.addEventListener('wheel', (e) => {
    const champ = e.target;
    if (champ instanceof HTMLInputElement && champ.type === 'number' && document.activeElement === champ) {
      champ.blur();
    }
  }, { passive: true, capture: true });
};

// Mobile : un champ nombre (prix, montant, quantité) doit ouvrir le pavé numérique et non le
// clavier complet avec les lettres. Chaque champ porte déjà inputMode="numeric" (ou "decimal")
// dans son formulaire ; ce filet de sécurité le pose automatiquement sur tout champ nombre qui
// l'aurait oublié (nouveaux formulaires), juste avant que le clavier ne s'ouvre.
export const activerPaveNumerique = () => {
  const poser = (e) => {
    const champ = e.target;
    if (champ instanceof HTMLInputElement && champ.type === 'number' && !champ.hasAttribute('inputmode')) {
      const step = champ.getAttribute('step');
      champ.setAttribute('inputmode', step && (step === 'any' || step.includes('.')) ? 'decimal' : 'numeric');
    }
  };
  document.addEventListener('pointerdown', poser, { passive: true, capture: true });
  document.addEventListener('focusin', poser, { capture: true });
};
