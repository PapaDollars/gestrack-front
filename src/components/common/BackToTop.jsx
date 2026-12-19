import React, { useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChevronUp, faChevronDown } from '@fortawesome/free-solid-svg-icons';

// `bottom` est ajustable pour ne pas chevaucher un bouton flottant déjà présent sur la page
// (ex: le bouton "Contacter la boutique" du catalogue public, lui aussi ancré en bas à droite).
// Même bouton partout (application et pages vitrine) : petit et légèrement transparent pour ne
// pas gêner la lecture. Au-dessus d'une barre du bas, passer BOTTOM_AU_DESSUS_BARRE.
export const BOTTOM_AU_DESSUS_BARRE = 84;
const TAILLE = 28;
const OPACITE = 0.5;

const SEUIL = 300;
const ECART = 8; // entre les deux boutons

const styleBouton = (bottom) => ({
  position: 'fixed',
  bottom,
  right: 14,
  zIndex: 1040, // sous les fenêtres (1050+) : ne cache jamais leurs boutons
  opacity: OPACITE,
  width: TAILLE,
  height: TAILLE,
  borderRadius: '50%',
  border: 'none',
  background: '#00d4aa',
  color: '#fff',
  boxShadow: '0 4px 16px rgba(0,212,170,0.4)',
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  transition: 'opacity 0.2s, transform 0.2s',
});
const grossir = { onMouseEnter: e => { e.currentTarget.style.transform = 'scale(1.1)'; }, onMouseLeave: e => { e.currentTarget.style.transform = 'scale(1)'; } };

// Deux boutons empilés : « Retour en haut » (dès qu'on a descendu) et « Aller en bas » (tant
// qu'il reste de la page en dessous). Chacun disparaît quand il ne sert à rien.
const BackToTop = ({ bottom = 28 }) => {
  const [haut, setHaut] = useState(false);
  const [bas, setBas] = useState(false);
  const scrollerRef = useRef(null);

  useEffect(() => {
    // Défilement d'une zone interne (pages de l'application) OU de la page entière (pages
    // publiques : tarifs, pages légales, accueil…)
    const handler = (e) => {
      const pageEntiere = e.target === document || e.target === document.body || e.target === document.documentElement;
      const el = pageEntiere ? window : e.target;
      const position = pageEntiere ? window.scrollY : el.scrollTop;
      const hauteurMax = pageEntiere
        ? document.documentElement.scrollHeight - window.innerHeight
        : el.scrollHeight - el.clientHeight;
      // Petite zone qui défile (rangée de pastilles, liste dans une carte…) : ignorée
      if (!pageEntiere && hauteurMax <= SEUIL && scrollerRef.current !== el) return;
      scrollerRef.current = el;
      setHaut(position > SEUIL);
      setBas(hauteurMax - position > SEUIL);
    };

    document.addEventListener('scroll', handler, true);
    return () => document.removeEventListener('scroll', handler, true);
  }, []);

  const defiler = (versLeBas) => {
    const el = scrollerRef.current;
    if (!el) return;
    const fin = el === window ? document.documentElement.scrollHeight : el.scrollHeight;
    el.scrollTo({ top: versLeBas ? fin : 0, behavior: 'smooth' });
  };

  if (!haut && !bas) return null;

  return (
    <>
      {haut && (
        <button onClick={() => defiler(false)} aria-label="Retour en haut" title="Retour en haut"
          style={styleBouton(bas ? bottom + TAILLE + ECART : bottom)} {...grossir}>
          <FontAwesomeIcon icon={faChevronUp} style={{ fontSize: 12 }} />
        </button>
      )}
      {bas && (
        <button onClick={() => defiler(true)} aria-label="Aller en bas" title="Aller en bas"
          style={styleBouton(bottom)} {...grossir}>
          <FontAwesomeIcon icon={faChevronDown} style={{ fontSize: 12 }} />
        </button>
      )}
    </>
  );
};

export default BackToTop;
