import { useEffect, useState } from 'react';

// Vrai pendant qu'un champ de saisie a le focus sur un téléphone ou une tablette (écran tactile),
// c.-à-d. pendant que le clavier est affiché. Sert à masquer le pied des fenêtres (Annuler /
// Brouillon / Créer…) pendant la saisie : sur Android la page est réduite à la zone au-dessus du
// clavier (voir useClavierReduitPage) et ces boutons y prenaient presque toute la place. Sur
// iPhone le clavier les cache déjà. Ils réapparaissent dès que le clavier est fermé.
const TYPES_SANS_CLAVIER = new Set(['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color', 'image', 'hidden']);

const champAvecClavier = (el) => {
  if (!el) return false;
  if (el.isContentEditable) return true;
  if (el.tagName === 'TEXTAREA') return !el.readOnly;
  if (el.tagName === 'INPUT') return !el.readOnly && !TYPES_SANS_CLAVIER.has((el.type || 'text').toLowerCase());
  return false;
};

const ecranTactile = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;

const useClavierOuvert = () => {
  const [ouvert, setOuvert] = useState(false);
  useEffect(() => {
    if (!ecranTactile()) return undefined;
    let minuteur = null;
    // Clavier fermé par le bouton retour d'Android : le champ garde le focus, mais l'écran
    // retrouve sa hauteur — on compare donc aussi la hauteur visible à la plus grande vue
    const vv = window.visualViewport;
    const hauteur = () => vv?.height || window.innerHeight;
    let hauteurMax = hauteur();
    // Passage d'un champ à l'autre : focusout puis focusin — on attend la fin du changement de
    // focus pour ne pas faire clignoter le pied de la fenêtre
    const verifier = () => {
      clearTimeout(minuteur);
      minuteur = setTimeout(() => {
        const h = hauteur();
        hauteurMax = Math.max(hauteurMax, h);
        setOuvert(champAvecClavier(document.activeElement) && h < hauteurMax * 0.8);
      }, 50);
    };
    // Rotation de l'écran : nouvelle hauteur de référence
    const surRotation = () => { hauteurMax = 0; setTimeout(() => { hauteurMax = hauteur(); verifier(); }, 300); };
    document.addEventListener('focusin', verifier);
    document.addEventListener('focusout', verifier);
    vv?.addEventListener('resize', verifier);
    window.addEventListener('resize', verifier);
    window.addEventListener('orientationchange', surRotation);
    verifier();
    return () => {
      clearTimeout(minuteur);
      document.removeEventListener('focusin', verifier);
      document.removeEventListener('focusout', verifier);
      vv?.removeEventListener('resize', verifier);
      window.removeEventListener('resize', verifier);
      window.removeEventListener('orientationchange', surRotation);
    };
  }, []);
  return ouvert;
};

export default useClavierOuvert;
