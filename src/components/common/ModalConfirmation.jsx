// Modal de confirmation générique (suppression, etc.)
// details (facultatif) : contenu affiché sous le message (ex. tableau des produits concernés) ;
// la fenêtre est alors plus large. labelAnnuler (facultatif) : texte du bouton de gauche.
import React from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faExclamationTriangle, faSpinner } from '@fortawesome/free-solid-svg-icons';

const ModalConfirmation = ({ message, details = null, onConfirmer, onAnnuler, labelConfirmer = 'Supprimer', labelAnnuler = 'Annuler', chargement = false }) => (
  <div className="modal d-block" style={{ background: 'rgba(0,0,0,0.5)', zIndex: 1055 }} onClick={(e) => e.target === e.currentTarget && !chargement && onAnnuler()}>
    <div className={`modal-dialog modal-dialog-centered ${details ? '' : 'modal-sm'}`} style={details ? { maxWidth: 480 } : undefined}>
      <div className="modal-content border-0" style={{ borderRadius: 16, background: 'var(--bs-body-bg)' }}>
        <div className="modal-body p-4 text-center">
          <div className="d-flex align-items-center justify-content-center mb-3"
            style={{ width: 56, height: 56, background: 'rgba(239,68,68,0.15)', borderRadius: '50%', margin: '0 auto' }}>
            <FontAwesomeIcon icon={chargement ? faSpinner : faExclamationTriangle}
              spin={chargement}
              style={{ color: '#ef4444', fontSize: 22 }} />
          </div>
          <p className={`text-muted ${details ? 'mb-3' : 'mb-4'}`} style={{ fontSize: 14 }}>{message}</p>
          {details && <div className="mb-4 text-start">{details}</div>}
          <div className="d-flex gap-2 justify-content-center">
            <button type="button" className="btn btn-light btn-sm px-4" onClick={onAnnuler} disabled={chargement}>{labelAnnuler}</button>
            <button
              type="button"
              className="btn btn-danger btn-sm px-4 d-flex align-items-center gap-2"
              onClick={onConfirmer}
              disabled={chargement}
            >
              {chargement && <FontAwesomeIcon icon={faSpinner} spin />}
              {labelConfirmer}
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
);

export default ModalConfirmation;
