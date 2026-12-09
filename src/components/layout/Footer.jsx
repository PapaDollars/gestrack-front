import React from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faShieldAlt, faBookOpen, faFileContract, faEnvelope, faTags, faUserShield, faScaleBalanced } from '@fortawesome/free-solid-svg-icons';
import { ROUTES, EMAIL_CONTACT, mailto } from '@/utils/url/frontend';


const Footer = () => (
  <footer className="mt-auto pt-3 pb-2"
    style={{ borderTop: '1px solid var(--bs-border-color)', marginTop: '2rem' }}>
    <div className="d-flex align-items-center justify-content-between flex-wrap gap-2"
      style={{ fontSize: 'var(--txt-xs)', color: 'var(--bs-secondary-color)' }}>

      {/* Gauche : branding */}
      <div className="d-flex align-items-center gap-2">
        <span className="fw-semibold" style={{ color: 'var(--bs-body-color)' }}>GesTrack</span>
        <span className="" style={{ color: '#00d4aa', fontSize: 12 }}>
          suivi et controle
        </span>
        <span>·</span>
        <span>© 2026 Tous droits réservés</span>
      </div>

      {/* Droite : liens + sécurité */}
      <div className="d-flex align-items-center gap-3 flex-wrap">
        <span className="d-flex align-items-center gap-1">
          <FontAwesomeIcon icon={faShieldAlt} style={{ color: '#00d4aa', fontSize: 10 }} />
          Données sécurisées
        </span>
        <Link to={ROUTES.guide} className="text-decoration-none d-flex align-items-center gap-1" style={{ color: 'var(--bs-secondary-color)' }}>
          <FontAwesomeIcon icon={faBookOpen} style={{ fontSize: 10 }} />
          Aide
        </Link>
        <Link to={ROUTES.conditions} className="text-decoration-none d-flex align-items-center gap-1" style={{ color: 'var(--bs-secondary-color)' }}>
          <FontAwesomeIcon icon={faFileContract} style={{ fontSize: 10 }} />
          Conditions
        </Link>
        <Link to={ROUTES.confidentialite} className="text-decoration-none d-flex align-items-center gap-1" style={{ color: 'var(--bs-secondary-color)' }}>
          <FontAwesomeIcon icon={faUserShield} style={{ fontSize: 10 }} />
          Confidentialité
        </Link>
        <Link to={ROUTES.mentionsLegales} className="text-decoration-none d-flex align-items-center gap-1" style={{ color: 'var(--bs-secondary-color)' }}>
          <FontAwesomeIcon icon={faScaleBalanced} style={{ fontSize: 10 }} />
          Mentions légales
        </Link>
        <Link to={ROUTES.tarifs} className="text-decoration-none d-flex align-items-center gap-1" style={{ color: 'var(--bs-secondary-color)' }}>
          <FontAwesomeIcon icon={faTags} style={{ fontSize: 10 }} />
          Tarifs
        </Link>
        {/* Écrire à l'administrateur de GesTrack (par e-mail) */}
        <a href={mailto(EMAIL_CONTACT)} className="text-decoration-none d-flex align-items-center gap-1" style={{ color: 'var(--bs-secondary-color)' }}
          title="Écrire à l'équipe GesTrack par e-mail">
          <FontAwesomeIcon icon={faEnvelope} style={{ fontSize: 10 }} />
          Contact
        </a>
      </div>

    </div>
  </footer>
);

export default Footer;
