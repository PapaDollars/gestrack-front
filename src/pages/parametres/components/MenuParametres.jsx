// Menu vertical de la page Paramètres : une liste à plat, découpée en sections titrées (pas de
// sous-menu à déplier : chaque réglage est visible d'un coup d'œil, en un seul clic).
import React from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faStore, faImages, faPalette, faBell, faFileExport, faMobileAlt, faReceipt, faUser,
  faShieldAlt, faWarehouse, faCrown,
} from '@fortawesome/free-solid-svg-icons';

// Ordre : du plus personnel au moins utilisé (compte, travail de tous les jours, ce que voient
// les clients, puis l'application elle-même)
export const SECTIONS = [
  { titre: 'Compte', onglets: [
    { id: 'compte-profil',   label: 'Profil',     icon: faUser },
    { id: 'compte-securite', label: 'Sécurité',   icon: faShieldAlt },
    { id: 'abonnement',      label: 'Abonnement', icon: faCrown },
  ] },
  { titre: 'Mon activité', onglets: [
    { id: 'factures',      label: 'Factures', icon: faReceipt },
    { id: 'depots',        label: 'Dépôts',   icon: faWarehouse },
    { id: 'notifications', label: 'Rappels et notifications', icon: faBell },
  ] },
  { titre: 'Ma vitrine en ligne', onglets: [
    { id: 'vitrine', label: 'Site vitrine', icon: faStore },
    { id: 'images',  label: 'Galeries',     icon: faImages },
  ] },
  { titre: 'Application', onglets: [
    { id: 'apparence',   label: 'Apparence',               icon: faPalette },
    { id: 'application', label: 'Installer l\'application', icon: faMobileAlt },
    { id: 'export',      label: 'Exports',                 icon: faFileExport },
  ] },
];

// Anciennes adresses (?onglet=…) toujours valides : favoris, liens déjà partagés
export const ALIAS_ONGLETS = {
  rappels: 'notifications',
  'export-clients': 'export',
  'export-produits': 'export',
};

export const ongletParId = (id) => {
  for (const s of SECTIONS) {
    const o = s.onglets.find(x => x.id === id);
    if (o) return { ...o, section: s.titre };
  }
  return null;
};

// onChoisir(id) est appelé quand un onglet est sélectionné
const MenuParametres = ({ onglet, onChoisir }) => (
  <nav className="shadow-sm py-2" aria-label="Paramètres" style={{
    borderRadius: 14, overflow: 'hidden',
    background: 'linear-gradient(180deg, #0f2027 0%, #203a43 100%)',
  }}>
    {SECTIONS.map(({ titre, onglets }, i) => (
      <div key={titre} role="group" aria-labelledby={`section-parametres-${i}`}>
        <div id={`section-parametres-${i}`} className="text-uppercase fw-semibold"
          style={{
            fontSize: 10.5, letterSpacing: '0.08em', color: 'rgba(255,255,255,0.4)',
            padding: i === 0 ? '8px 16px 4px' : '16px 16px 4px',
          }}>
          {titre}
        </div>
        {onglets.map(({ id, label, icon }) => {
          const actif = onglet === id;
          return (
            <button key={id} type="button" aria-current={actif ? 'page' : undefined}
              className="btn d-flex align-items-center gap-2 w-100 text-start"
              style={{
                borderRadius: 0,
                borderLeft: actif ? '3px solid #00d4aa' : '3px solid transparent',
                background: actif ? 'rgba(0,212,170,0.15)' : 'transparent',
                color: actif ? '#fff' : 'rgba(255,255,255,0.65)',
                fontWeight: actif ? 600 : 400,
                padding: '10px 16px',
                fontSize: 'var(--txt-md)',
                transition: 'all 0.2s',
              }}
              onClick={() => onChoisir(id)}>
              <FontAwesomeIcon icon={icon} style={{ width: 16, flexShrink: 0 }} />
              {label}
            </button>
          );
        })}
      </div>
    ))}
  </nav>
);

export default MenuParametres;
