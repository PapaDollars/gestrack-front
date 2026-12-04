// Paramètres › Images : images produits importées
import React, { useState, useEffect, useRef } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faSpinner, faImages, faTrash, faUpload, faLock } from '@fortawesome/free-solid-svg-icons';
import { Link } from 'react-router-dom';
import { ROUTES } from '@/utils/url/frontend';
import { galerieAutorisee } from '@/utils/acces';
import { parametresAPI } from '@/services/api';
import ModalConfirmation from '@/components/common/ModalConfirmation';
import { toast } from 'react-toastify';
import { reduireImage } from '@/utils/images';

// ── Section galerie d'images produits ─────────────────────────────────────────
// Ne liste que les images importées après l'ajout de cette galerie (étiquetées avec le
// compte à l'import) — les images déjà présentes en boutique/magasin fonctionnent toujours
// normalement, elles n'apparaissent simplement pas encore ici tant qu'elles ne sont pas
// remplacées par un nouvel import.
// Réservée à l'offre sur devis (utils/acces.js → galerieAutorisee) : sinon, une carte l'explique
// et rien n'est chargé (aucune lecture).
const SectionImages = ({ acces }) => {
  const autorisee = galerieAutorisee(acces);
  const [images, setImages] = useState([]);
  // La galerie n'est chargée qu'à la demande (bouton « Afficher les images ») : évite un appel
  // Cloudinary à chaque ouverture de l'onglet
  const [afficher, setAfficher] = useState(false);
  const [chargement, setChargement] = useState(false);
  const [aSupprimer, setASupprimer] = useState(null);
  const [enSuppression, setEnSuppression] = useState(false);
  const [enImport, setEnImport] = useState(false);
  const fileRef = useRef(null);

  // L'appel passe par l'API Cloudinary (réseau externe) — un blip DNS transitoire ne doit
  // pas afficher d'erreur immédiatement, on retente une fois avant de prévenir l'utilisateur.
  // `annule` évite aussi un double appel (StrictMode en dev) de se marcher dessus.
  useEffect(() => {
    if (!afficher) return;
    let annule = false;
    const charger = (tentative = 0) => {
      parametresAPI.getImages(true) // seulement les images inutilisées
        .then(({ data }) => {
          if (annule) return;
          setImages(data);
          setChargement(false);
        })
        .catch(() => {
          if (annule) return;
          if (tentative === 0) { setTimeout(() => charger(1), 800); return; }
          toast.error('Erreur lors du chargement des images');
          setChargement(false);
        });
    };
    setChargement(true);
    charger();
    return () => { annule = true; };
  }, [afficher]);

  const confirmerSuppression = async () => {
    setEnSuppression(true);
    try {
      await parametresAPI.supprimerImage(aSupprimer.publicId);
      toast.success('Image supprimée');
      setImages(imgs => imgs.filter(i => i.publicId !== aSupprimer.publicId));
      setASupprimer(null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erreur lors de la suppression');
    } finally {
      setEnSuppression(false);
    }
  };

  const formatTaille = (o) => o < 1024 * 1024 ? `${Math.round(o / 1024)} Ko` : `${(o / (1024 * 1024)).toFixed(1)} Mo`;

  const importerImages = async (e) => {
    const fichiers = Array.from(e.target.files || []);
    e.target.value = ''; // permet de resélectionner les mêmes fichiers ensuite
    if (fichiers.length === 0) return;
    setEnImport(true);
    try {
      // Photos allégées avant l'envoi (limite 5 Mo par image côté serveur)
      const { data } = await parametresAPI.uploaderImages(await Promise.all(fichiers.map(f => reduireImage(f))));
      setImages(imgs => [
        ...data.map(img => ({ ...img, enUtilisation: false, creeLe: new Date().toISOString() })),
        ...imgs,
      ]);
      toast.success(`${data.length} image(s) importée(s)`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Erreur lors de l\'import des images');
    } finally {
      setEnImport(false);
    }
  };

  if (acces && !autorisee) {
    return (
      <div className="card border-0 shadow-sm" style={{ borderRadius: 16 }}>
        <div className="card-body p-4 text-center">
          <FontAwesomeIcon icon={faLock} size="2x" className="mb-3" style={{ color: '#d97706' }} />
          <h6 className="fw-bold" style={{ color: 'var(--bs-body-color)' }}>Galerie d'images : offre sur devis</h6>
          <p className="text-muted small mb-3">
            Importez des photos en une fois et réutilisez-les sur plusieurs produits. Cette fonction est réservée
            à l'offre sur devis. Vous pouvez toujours ajouter une photo directement à chaque produit.
          </p>
          <Link to={ROUTES.tarifs} className="btn text-white" style={{ background: '#00d4aa', borderRadius: 10 }}>Demander l'offre sur devis</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="row g-4">
      <div className="col-12">
        {/* Bouton d'import — hors de la carte, aligné à droite au-dessus */}
        <div className="d-flex justify-content-end mb-3">
          <button type="button" className="btn text-white d-flex align-items-center gap-2"
            style={{ background: '#00d4aa', borderRadius: 10 }}
            disabled={enImport}
            onClick={() => fileRef.current?.click()}>
            {enImport ? <FontAwesomeIcon icon={faSpinner} spin /> : <FontAwesomeIcon icon={faUpload} />}
            Importer des images
          </button>
          <input ref={fileRef} type="file" accept="image/*" multiple className="d-none" onChange={importerImages} />
        </div>
        <div className="card border-0 shadow-sm" style={{ borderRadius: 14 }}>
          <div className="card-body p-4">
            <h6 className="fw-semibold mb-1 d-flex align-items-center gap-2" style={{ color: 'var(--bs-body-color)' }}>
              <FontAwesomeIcon icon={faImages} style={{ color: '#00d4aa' }} />
              Images produits importées
            </h6>
            <p className="text-muted small mb-4">
              Seules vos images qui ne servent à aucun produit ni commande sont listées ici : vous pouvez les
              supprimer pour faire de la place. Les images importées ici sont disponibles pour un produit, sans être
              recadrées automatiquement : choisissez-les dans la galerie au moment de créer ou modifier un produit.
            </p>

            {!afficher ? (
              <div className="text-center py-5">
                <button type="button" className="btn d-inline-flex align-items-center gap-2"
                  style={{ background: 'rgba(0,212,170,0.12)', color: '#00a881', borderRadius: 10 }}
                  onClick={() => setAfficher(true)}>
                  <FontAwesomeIcon icon={faImages} />
                  Afficher les images de la galerie
                </button>
              </div>
            ) : chargement ? (
              <div className="text-center py-5">
                <FontAwesomeIcon icon={faSpinner} spin size="2x" style={{ color: '#00d4aa' }} />
                <p className="text-muted small mt-2 mb-0">Chargement des images...</p>
              </div>
            ) : images.length === 0 ? (
              <p className="text-muted text-center py-4 small">Aucune image inutilisée : toutes vos images servent à un produit ou une commande.</p>
            ) : (
              <div className="row g-3">
                {images.map(img => (
                  <div key={img.publicId} className="col-6 col-sm-4 col-lg-3 col-xl-2">
                    <div className="position-relative" style={{ borderRadius: 12, overflow: 'hidden', border: '1px solid var(--bs-border-color)' }}>
                      <img src={img.url} alt="" style={{ width: '100%', aspectRatio: '3 / 2', objectFit: 'cover', display: 'block' }} />
                      {/* Image inutilisée : on peut la supprimer */}
                      <button
                        className="btn btn-sm position-absolute top-0 end-0 m-1 d-flex align-items-center justify-content-center"
                        style={{ width: 26, height: 26, padding: 0, background: 'rgba(239,68,68,0.9)', color: '#fff', borderRadius: '50%', border: 'none' }}
                        title="Supprimer cette image (Cloudinary)"
                        onClick={() => setASupprimer(img)}>
                        <FontAwesomeIcon icon={faTrash} style={{ fontSize: 11 }} />
                      </button>
                    </div>
                    <div className="text-muted mt-1" style={{ fontSize: 11 }}>{formatTaille(img.tailleOctets)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {aSupprimer && (
        <ModalConfirmation
          message="Supprimer définitivement cette image de Cloudinary ? Elle n'est actuellement utilisée par aucun produit ni commande — cette action est irréversible."
          onConfirmer={confirmerSuppression}
          chargement={enSuppression}
          onAnnuler={() => setASupprimer(null)}
        />
      )}
    </div>
  );
};

export default SectionImages;
