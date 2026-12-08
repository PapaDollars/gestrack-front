// Avant d'imprimer la liste des produits : avec ou sans les prix d'achat.
// Les prix d'achat ne sont envoyés par le serveur qu'après le code de l'application (le même que
// dans Boutique et Magasin). Le code n'apparaît jamais sur le document imprimé.
import React, { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faTimes, faSpinner, faPrint, faLock } from '@fortawesome/free-solid-svg-icons';
import { produitsAPI } from '@/services/api';
import { ouvrirFenetreImpression } from '@/utils/pdf';

// onImprimer({ avecPrixAchat, fenetre }) : renvoie une promesse ; une erreur est affichée ici
const ModalImpressionProduits = ({ nbProduits, onImprimer, onFermer }) => {
  const [code, setCode] = useState('');
  const [enCours, setEnCours] = useState(null); // 'avec' | 'sans'
  const [erreur, setErreur] = useState('');

  const imprimer = async (avecPrixAchat) => {
    setErreur('');
    // Fenêtre ouverte tout de suite, au clic : ouverte après l'attente du serveur, elle
    // serait bloquée comme une fenêtre surgissante
    const fenetre = ouvrirFenetreImpression();
    setEnCours(avecPrixAchat ? 'avec' : 'sans');
    try {
      if (avecPrixAchat) await produitsAPI.verifierMdp(code);
      await onImprimer({ avecPrixAchat, fenetre });
      onFermer();
    } catch (e) {
      fenetre?.close();
      const s = e.response?.status;
      setErreur(s === 403 ? 'Code incorrect (par défaut 1234 — modifiable dans Paramètres › Sécurité)'
        : (e.response?.data?.message || 'Serveur injoignable — réessayez dans un instant'));
    } finally {
      setEnCours(null);
    }
  };

  return (
    <div className="modal d-block" style={{ background: 'rgba(0,0,0,0.5)', zIndex: 1060 }} role="dialog" aria-modal="true">
      <div className="modal-dialog modal-dialog-centered" style={{ maxWidth: 420 }}>
        <div className="modal-content border-0" style={{ borderRadius: 16, background: 'var(--bs-body-bg)' }}>
          <div className="modal-header border-0 px-4 pt-4 pb-0">
            <h6 className="fw-semibold d-flex align-items-center gap-2 mb-0" style={{ color: 'var(--bs-body-color)' }}>
              <FontAwesomeIcon icon={faPrint} style={{ color: '#00a881' }} />
              Imprimer {nbProduits} produit{nbProduits > 1 ? 's' : ''}
            </h6>
            <button type="button" className="btn btn-light btn-sm rounded-circle ms-auto" aria-label="Fermer" onClick={onFermer}>
              <FontAwesomeIcon icon={faTimes} />
            </button>
          </div>
          <form className="modal-body px-4" id="form-impression-produits"
            onSubmit={(e) => { e.preventDefault(); if (code.trim()) imprimer(true); }}>
            <p className="small text-muted mb-3">
              <FontAwesomeIcon icon={faLock} className="me-1" style={{ color: '#6366f1' }} />
              Pour ajouter la colonne <strong>Prix d'achat</strong>, entrez le code de l'application.
              Le code n'apparaît pas sur le document.
            </p>
            {erreur && <div className="alert alert-danger py-1 small">{erreur}</div>}
            <input type="password" className="form-control" autoFocus autoComplete="one-time-code" name="code-application"
              placeholder="Code de l'application" value={code} onChange={(e) => setCode(e.target.value)} />
          </form>
          <div className="modal-footer border-0 px-4 pb-4 d-flex flex-wrap gap-2">
            <button type="button" className="btn btn-light btn-sm flex-fill" disabled={!!enCours} onClick={() => imprimer(false)}>
              {enCours === 'sans' ? <FontAwesomeIcon icon={faSpinner} spin /> : 'Sans prix d\'achat'}
            </button>
            <button type="submit" form="form-impression-produits" className="btn btn-sm text-white flex-fill fw-semibold"
              style={{ background: '#6366f1' }} disabled={!!enCours || !code.trim()}>
              {enCours === 'avec' ? <FontAwesomeIcon icon={faSpinner} spin /> : 'Avec prix d\'achat'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ModalImpressionProduits;
