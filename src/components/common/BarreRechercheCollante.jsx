// Mobile : recherche + bouton « Filtres » collés en haut de la zone qui défile.
// - Doit être un enfant DIRECT de cette zone (sinon elle cesse de coller en sortant de son parent),
//   et la zone ne doit pas avoir de marge intérieure en haut (sinon une bande laisse voir les
//   cartes au-dessus de la barre).
// - Le bouton « Filtres » n'apparaît que lorsque la carte des filtres est sortie de l'écran ; il
//   affiche le nombre de filtres actifs et ramène en douceur à cette carte.
import React, { useEffect, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faSliders } from '@fortawesome/free-solid-svg-icons';

export const HAUTEUR_BARRE_RECHERCHE = 58;
// La barre forme le haut de la carte des filtres (même fond blanc, coins arrondis en haut) :
// la carte placée juste dessous doit avoir les coins du haut droits (STYLE_CARTE_SOUS_BARRE).
export const STYLE_CARTE_SOUS_BARRE = { borderRadius: '0 0 14px 14px' };

// zoneRef : zone qui défile ; cibleRef : carte des filtres
const BarreRechercheCollante = ({ children, nbFiltresActifs = 0, zoneRef, cibleRef }) => {
  const [filtresVisibles, setFiltresVisibles] = useState(true);

  useEffect(() => {
    const zone = zoneRef?.current; const cible = cibleRef?.current;
    if (!zone || !cible || typeof IntersectionObserver === 'undefined') return undefined;
    // Carte visible sous la barre (la bande occupée par la barre ne compte pas)
    const obs = new IntersectionObserver(([e]) => setFiltresVisibles(e.isIntersecting),
      { root: zone, rootMargin: `-${HAUTEUR_BARRE_RECHERCHE}px 0px 0px 0px` });
    obs.observe(cible);
    return () => obs.disconnect();
  }, [zoneRef, cibleRef]);

  const allerAuxFiltres = () => {
    const zone = zoneRef?.current; const cible = cibleRef?.current;
    if (!zone || !cible) return;
    const haut = zone.scrollTop + cible.getBoundingClientRect().top - zone.getBoundingClientRect().top - HAUTEUR_BARRE_RECHERCHE;
    zone.scrollTo({ top: Math.max(0, haut), behavior: 'smooth' });
  };

  return (
    <div
      style={{
        position: 'sticky', top: 0, zIndex: 4, paddingTop: 4, height: HAUTEUR_BARRE_RECHERCHE, flexShrink: 0,
        background: 'var(--bs-tertiary-bg)',
        // Couvre aussi la moindre bande au-dessus (arrondis de pixels au zoom)
        boxShadow: '0 -8px 0 var(--bs-tertiary-bg)',
      }}>
      {/* Haut de la carte des filtres ; carte complète (coins arrondis en bas) quand elle est seule */}
      <div className="d-flex gap-2 h-100"
        style={{
          background: 'var(--bs-body-bg)', padding: '10px 16px 6px',
          borderRadius: filtresVisibles ? '14px 14px 0 0' : 14,
          boxShadow: filtresVisibles ? 'none' : '0 .125rem .25rem rgba(0,0,0,.075)',
        }}>
      <div className="flex-grow-1" style={{ minWidth: 0 }}>{children}</div>
      {!filtresVisibles && (
        <button type="button" className="btn d-flex align-items-center gap-1 flex-shrink-0 text-nowrap"
          style={nbFiltresActifs > 0
            ? { background: '#00d4aa', color: '#fff', borderRadius: 8 }
            : { background: 'var(--bs-secondary-bg)', color: 'var(--bs-body-color)', borderRadius: 8 }}
          aria-label="Aller aux filtres" onClick={allerAuxFiltres}>
          <FontAwesomeIcon icon={faSliders} /> Filtres{nbFiltresActifs > 0 && ` · ${nbFiltresActifs}`}
        </button>
      )}
      </div>
    </div>
  );
};

export default BarreRechercheCollante;
