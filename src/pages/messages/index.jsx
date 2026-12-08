// Messages de réservation/contact envoyés par les visiteurs depuis le catalogue public
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCommentDots, faPhone, faCheck, faCheckDouble, faSpinner, faTrash, faBoxOpen } from '@fortawesome/free-solid-svg-icons';
import { faWhatsapp } from '@fortawesome/free-brands-svg-icons';
import { messagesAPI, estMisEnAttente, lireCacheSansRequete } from '@/services/api';
import { imageOptimisee } from '@/utils/images';
import { fmtDH } from '@/utils/pdf';
import { toast } from 'react-toastify';
import useIsMobile from '@/hooks/useIsMobile';
import { ROUTES, lienWhatsApp, lienAppel } from '@/utils/url/frontend';
import { useParametres } from '@/context/ParametresContext';
import { construireReponse } from '@/utils/reponsesMessages';
import ModalConfirmation from '@/components/common/ModalConfirmation';

const Messages = () => {
  const { parametres } = useParametres();
  const isMobile = useIsMobile();
  const { setNbMessages } = useOutletContext() || {};
  const [messages, setMessages] = useState([]);
  const [chargement, setChargement] = useState(true);
  const [aSupprimer, setASupprimer] = useState(null); // message à confirmer avant suppression

  // Photo du produit concerné : celle gardée avec le message (messages récents), sinon celle de
  // la liste Boutique si elle est déjà sur l'appareil — jamais de requête ni de lecture en plus.
  const produitsEnCache = useMemo(() => lireCacheSansRequete('produits') || [], [messages]); // eslint-disable-line
  const photoDe = (msg) => msg.produitImage
    || (msg.produitId ? produitsEnCache.find(p => p.id === msg.produitId)?.image : null) || null;

  // Contourne toujours le cache : cette page doit refléter les messages arrivés depuis des
  // sessions anonymes (visiteurs du catalogue public) que rien d'autre ne peut invalider.
  const chargerMessages = async (silencieux = false) => {
    try {
      const { data } = await messagesAPI.refresh();
      setMessages(data);
      setNbMessages?.(data.filter(m => !m.lu).length);
    } catch {
      if (!silencieux) toast.error('Erreur lors du chargement des messages');
    } finally {
      setChargement(false);
    }
  };

  useEffect(() => {
    chargerMessages();
    // Sondage périodique pendant que la page reste ouverte — pas de toast d'erreur sur
    // les tentatives silencieuses pour ne pas spammer en cas de coupure réseau passagère.
    const interval = setInterval(() => chargerMessages(true), 360 * 60 * 1000);
    // Notification push reçue appli ouverte : liste déjà relue par le Layout, affichée tout de suite
    const surPush = (e) => { if (e.detail?.kind === 'messages') setMessages(e.detail.data); };
    window.addEventListener('gestrack:donnees-push', surPush);
    return () => { clearInterval(interval); window.removeEventListener('gestrack:donnees-push', surPush); };
  }, []); // eslint-disable-line

  const marquerLu = async (id) => {
    try {
      const reponse = await messagesAPI.marquerLu(id);
      if (estMisEnAttente(reponse)) return; // pas encore enregistré côté serveur
      setMessages(prev => {
        const next = prev.map(m => m.id === id ? { ...m, lu: true } : m);
        setNbMessages?.(next.filter(m => !m.lu).length);
        return next;
      });
    } catch {
      toast.error('Erreur');
    }
  };

  const marquerToutLu = async () => {
    try {
      const reponse = await messagesAPI.marquerToutLu();
      if (estMisEnAttente(reponse)) return; // pas encore enregistré côté serveur
      setMessages(prev => prev.map(m => ({ ...m, lu: true })));
      setNbMessages?.(0);
      toast.success('Tous les messages marqués comme lus');
    } catch {
      toast.error('Erreur');
    }
  };

  const supprimer = async (id) => {
    try {
      const reponse = await messagesAPI.delete(id);
      if (estMisEnAttente(reponse)) return; // pas encore enregistré côté serveur
      setMessages(prev => {
        const next = prev.filter(m => m.id !== id);
        setNbMessages?.(next.filter(m => !m.lu).length);
        return next;
      });
    } catch {
      toast.error('Erreur lors de la suppression');
    }
  };

  // Réponse sur WhatsApp : texte prérempli modifiable dans Paramètres › Vitrine
  const ouvrirWhatsApp = (msg) => {
    const lien = lienWhatsApp(msg.telephoneClient, construireReponse(msg, parametres));
    if (!lien) return;
    window.open(lien, '_blank');
    // Répondre vaut lecture
    if (!msg.lu) marquerLu(msg.id);
  };

  const nbNonLus = messages.filter(m => !m.lu).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>

      {/* ── En-tête fixe ── */}
      <div style={{ flexShrink: 0 }}>
        <div className="d-flex align-items-center justify-content-between mb-4 flex-wrap gap-3">
          <div>
            <h4 className="fw-bold mb-1" style={{ color: 'var(--bs-body-color)' }}>Messages</h4>
            <p className="text-muted small mb-0">
              Réservations et demandes de contact envoyées depuis votre catalogue public
              {nbNonLus > 0 ? ` · ${nbNonLus} non lu(s)` : ''}
            </p>
          </div>
          {nbNonLus > 0 && (
            <button className="ms-auto btn btn-sm btn-light d-flex align-items-center gap-2" onClick={marquerToutLu}>
              <FontAwesomeIcon icon={faCheckDouble} />
              Tout marquer comme lu
            </button>
          )}
        </div>
      </div>

      {/* ── Zone scrollable ── */}
      <div style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', minHeight: 0 }}>
        {chargement ? (
          <div className="text-center py-5">
            <FontAwesomeIcon icon={faSpinner} spin size="2x" style={{ color: '#00d4aa' }} />
          </div>
        ) : messages.length === 0 ? (
          <div className="text-center py-5 text-muted">
            <FontAwesomeIcon icon={faCommentDots} size="3x" className="mb-3 d-block" />
            Aucun message pour le moment
          </div>
        ) : (
          <div className="d-flex flex-column gap-3">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className="card border-0 shadow-sm"
                style={{
                  borderRadius: 14,
                  borderLeft: msg.lu ? 'none' : '4px solid #25d366',
                  background: msg.lu ? 'var(--bs-card-bg)' : 'rgba(37,211,102,0.08)',
                }}
              >
                <div className="card-body p-3 d-flex align-items-start gap-3">
                  {photoDe(msg) ? (
                    // Photo entière, au format des photos produits (3:2) ; un clic ouvre le produit
                    <Link to={ROUTES.produitBoutique(msg.produitId)} className="flex-shrink-0" title={msg.produitNom}>
                      <img src={imageOptimisee(photoDe(msg), 300)} alt={msg.produitNom || ''} loading="lazy" className="rounded-3 d-block"
                        style={{ width: isMobile ? 84 : 108, aspectRatio: '3 / 2', objectFit: 'contain', background: 'var(--bs-secondary-bg)' }} />
                    </Link>
                  ) : (
                    <div className="d-flex align-items-center justify-content-center rounded-circle flex-shrink-0"
                      style={{ width: 42, height: 42, background: 'rgba(37,211,102,0.12)' }}>
                      <FontAwesomeIcon icon={msg.produitId ? faBoxOpen : faCommentDots}
                        style={{ color: '#16a34a', fontSize: 'var(--txt-xl)' }} />
                    </div>
                  )}
                  <div className="flex-grow-1 min-w-0">
                    <div className="d-flex align-items-center gap-2 flex-wrap mb-1">
                      <span className="fw-semibold small" style={{ color: 'var(--bs-body-color)' }}>
                        {msg.nomClient || 'Visiteur anonyme'}
                      </span>
                      {msg.produitNom && (
                        msg.produitId ? (
                          <Link to={ROUTES.produitBoutique(msg.produitId)}
                            className="badge text-decoration-none"
                            style={{ background: '#e0f2fe', color: '#0369a1', fontSize: 'var(--txt-xs)' }}>
                            {msg.produitNom}
                          </Link>
                        ) : (
                          <span className="badge" style={{ background: '#e0f2fe', color: '#0369a1', fontSize: 'var(--txt-xs)' }}>
                            {msg.produitNom}
                          </span>
                        )
                      )}
                    </div>
                    <div className="text-muted small mb-2" style={{ whiteSpace: 'pre-wrap' }}>{msg.message}</div>
                    <div className="d-flex align-items-center justify-content-between flex-wrap gap-2">
                      <div className="d-flex gap-2 flex-wrap">
                        {msg.telephoneClient && (
                          <button className="btn btn-sm d-flex align-items-center gap-2"
                            style={{ background: '#25d366', color: '#fff', fontSize: 'var(--txt-sm)' }}
                            onClick={() => ouvrirWhatsApp(msg)}>
                            <FontAwesomeIcon icon={faWhatsapp} />
                            {msg.telephoneClient}
                          </button>
                        )}
                        {/* Appel direct, si le numéro n'a pas WhatsApp */}
                        {msg.telephoneClient && (
                          <a href={lienAppel(msg.telephoneClient)} className="btn btn-sm d-flex align-items-center gap-2"
                            style={{ background: 'rgba(14,165,233,0.15)', color: '#0284c7', fontSize: 'var(--txt-sm)' }}>
                            <FontAwesomeIcon icon={faPhone} /> Appeler
                          </a>
                        )}
                        <button className="btn btn-sm btn-light text-danger" style={{ fontSize: 'var(--txt-sm)' }}
                          onClick={() => setASupprimer(msg)}>
                          <FontAwesomeIcon icon={faTrash} className="me-1" />Supprimer
                        </button>
                        {!msg.lu && (
                          <button className="btn btn-sm btn-light" style={{ fontSize: 'var(--txt-sm)' }}
                            onClick={() => marquerLu(msg.id)}>
                            <FontAwesomeIcon icon={faCheck} className="me-1" />Lu
                          </button>
                        )}
                      </div>
                      <span className="text-muted" style={{ fontSize: 'var(--txt-sm)' }}>{fmtDH(msg.createdAt)}</span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      {aSupprimer && (
        <ModalConfirmation
          message={`Supprimer le message de ${aSupprimer.nomClient || 'ce visiteur'} ? Cette action est définitive.`}
          onConfirmer={() => { supprimer(aSupprimer.id); setASupprimer(null); }}
          onAnnuler={() => setASupprimer(null)}
        />
      )}
    </div>
  );
};

export default Messages;
