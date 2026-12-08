// Paramètres › Factures : conditions de vente imprimées en bas des factures.
// Trois choix d'un clic : rien, le texte par défaut, ou mon texte (avec mise en forme).
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faBold, faItalic, faBan, faFileLines, faPen, faCircleCheck, faEraser,
} from '@fortawesome/free-solid-svg-icons';
import { useParametres } from '@/context/ParametresContext';
import FormulaireParametres from '@/pages/parametres/components/FormulaireParametres';
import {
  CONDITIONS_VENTE_DEFAUT, POLICES_CONDITIONS, STYLE_CONDITIONS_DEFAUT, styleConditions,
} from '@/utils/factures';

const LONGUEUR_MAX = 600;
const VERT = '#00a881';

const CHOIX = [
  { id: 'aucun', libelle: 'Rien', detail: 'Aucune mention en bas des factures', icone: faBan },
  { id: 'defaut', libelle: 'Texte par défaut', detail: '« Ni reprises, ni échangées… »', icone: faFileLines },
  { id: 'perso', libelle: 'Mon texte', detail: 'Écrit et mis en forme par vous', icone: faPen },
];

const modeDe = (texte) => {
  if (!texte.trim()) return 'aucun';
  return texte === CONDITIONS_VENTE_DEFAUT ? 'defaut' : 'perso';
};

// Bouton bascule (gras / italique)
const Bascule = ({ actif, onClick, icon, titre }) => (
  <button type="button" title={titre} aria-label={titre} aria-pressed={actif} onClick={onClick}
    className="btn btn-sm d-flex align-items-center justify-content-center"
    style={{ width: 34, height: 31, borderRadius: 8,
      background: actif ? VERT : 'var(--bs-secondary-bg)', color: actif ? '#fff' : 'var(--bs-body-color)' }}>
    <FontAwesomeIcon icon={icon} />
  </button>
);

const CarteChoix = ({ actif, libelle, detail, icone, onClick }) => (
  <button type="button" role="radio" aria-checked={actif} onClick={onClick}
    className="btn text-start d-flex align-items-center gap-2 position-relative w-100"
    style={{
      padding: '10px 24px 10px 12px', borderRadius: 12,
      border: `2px solid ${actif ? VERT : 'var(--bs-border-color)'}`,
      background: actif ? 'rgba(0,168,129,0.08)' : 'var(--bs-body-bg)',
    }}>
    <span className="d-flex align-items-center justify-content-center flex-shrink-0"
      style={{ width: 34, height: 34, borderRadius: 9, background: actif ? VERT : 'var(--bs-tertiary-bg)', color: actif ? '#fff' : 'var(--bs-secondary-color)' }}>
      <FontAwesomeIcon icon={icone} />
    </span>
    <span style={{ minWidth: 0, lineHeight: 1.25 }}>
      <span className="d-block fw-semibold" style={{ color: 'var(--bs-body-color)', fontSize: 14 }}>{libelle}</span>
      <span className="d-block text-muted" style={{ fontSize: 12 }}>{detail}</span>
    </span>
    {actif && <FontAwesomeIcon icon={faCircleCheck} className="position-absolute" style={{ top: 7, right: 8, color: VERT, fontSize: 13 }} />}
  </button>
);

const Factures = () => {
  const { parametres } = useParametres();
  // Valeurs enregistrées (référence pour activer le bouton Enregistrer)
  const initiales = useMemo(() => ({
    conditionsVente: parametres.conditionsVente ?? '', // vide par défaut : rien sur les factures
    conditionsVenteStyle: { ...STYLE_CONDITIONS_DEFAUT, ...(parametres.conditionsVenteStyle || {}) },
  }), [parametres]);
  const [form, setForm] = useState(initiales);
  // Dernier texte personnel : retrouvé en revenant sur « Mon texte » après « Rien » ou « Texte par défaut »
  const [monTexte, setMonTexte] = useState('');
  const refZone = useRef(null);

  useEffect(() => {
    setForm(initiales);
    if (modeDe(initiales.conditionsVente) === 'perso') setMonTexte(initiales.conditionsVente);
  }, [initiales]);

  const texte = form.conditionsVente || '';
  // Zone de saisie à la hauteur du texte (tout le texte visible, surtout sur téléphone où les
  // lignes sont courtes) : 4 lignes au moins, 14 au plus — au-delà elle défile
  useLayoutEffect(() => {
    const zone = refZone.current;
    if (!zone) return;
    zone.style.height = 'auto';
    const ligne = parseFloat(getComputedStyle(zone).lineHeight) || 22;
    const marges = zone.offsetHeight - zone.clientHeight + 16;
    zone.style.height = `${Math.min(Math.max(zone.scrollHeight + 2, ligne * 4 + marges), ligne * 14 + marges)}px`;
  });
  const style = form.conditionsVenteStyle;
  const mode = modeDe(texte);
  const setTexte = (t) => setForm(f => ({ ...f, conditionsVente: t }));
  const setStyle = (maj) => setForm(f => ({ ...f, conditionsVenteStyle: { ...f.conditionsVenteStyle, ...maj } }));

  const choisir = (id) => {
    if (mode === 'perso') setMonTexte(texte); // gardé avant de passer à un autre choix
    if (id === 'aucun') setTexte('');
    if (id === 'defaut') setTexte(CONDITIONS_VENTE_DEFAUT);
    if (id === 'perso') {
      setTexte(mode === 'perso' ? texte : monTexte);
      setTimeout(() => refZone.current?.focus(), 0);
    }
  };
  const ecrire = (t) => { setTexte(t); if (modeDe(t) === 'perso') setMonTexte(t); };
  const effacer = () => { setTexte(''); setMonTexte(''); };

  // Éditeur visible pour le texte par défaut (pour le modifier) et pour mon texte. « Mon texte »
  // choisi mais encore vide : l'éditeur reste ouvert (sinon le choix basculerait sur « Rien »).
  const [editeurForce, setEditeurForce] = useState(false);
  const editeurVisible = mode !== 'aucun' || editeurForce;
  const choixAffiche = editeurForce && mode === 'aucun' ? 'perso' : mode;

  return (
    <FormulaireParametres valeurs={form} initiales={initiales}>
      <div className="col-12">
        <div className="card border-0 shadow-sm" style={{ borderRadius: 14 }}>
          <div className="card-body p-3 p-sm-4">
            <h6 className="fw-semibold mb-1" style={{ color: 'var(--bs-body-color)' }}>Conditions de vente</h6>
            <p className="text-muted small mb-3">
              Texte affiché en bas de chaque facture, à l'écran et à l'impression.
            </p>

            <div className="small fw-semibold mb-2" style={{ color: 'var(--bs-body-color)' }}>Que mettre en bas de vos factures ?</div>
            <div role="radiogroup" aria-label="Conditions de vente" className="mb-3"
              style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 8 }}>
              {CHOIX.map(c => (
                <CarteChoix key={c.id} {...c} actif={choixAffiche === c.id}
                  onClick={() => { setEditeurForce(c.id === 'perso'); choisir(c.id); }} />
              ))}
            </div>

            {editeurVisible && (
              <div className="p-2 p-sm-3 mb-3" style={{ background: 'var(--bs-tertiary-bg)', borderRadius: 12 }}>
                {/* Mise en forme : gras, italique, police — et effacer tout le texte d'un coup */}
                <div className="d-flex align-items-center gap-2 mb-2">
                  <Bascule titre="Gras" icon={faBold} actif={style.gras} onClick={() => setStyle({ gras: !style.gras })} />
                  <Bascule titre="Italique" icon={faItalic} actif={style.italique} onClick={() => setStyle({ italique: !style.italique })} />
                  <select className="form-select form-select-sm" style={{ width: 'auto', minWidth: 0, flexShrink: 1 }} aria-label="Police"
                    value={style.police} onChange={(e) => setStyle({ police: e.target.value })}>
                    {Object.entries(POLICES_CONDITIONS).map(([cle, p]) => (
                      <option key={cle} value={cle} style={{ fontFamily: p.famille }}>{p.label}</option>
                    ))}
                  </select>
                  <button type="button" className="btn btn-sm btn-light ms-auto d-flex align-items-center gap-1 flex-shrink-0"
                    title="Effacer tout le texte" aria-label="Effacer tout le texte"
                    disabled={!texte} onClick={() => { effacer(); setEditeurForce(true); refZone.current?.focus(); }}>
                    <FontAwesomeIcon icon={faEraser} /><span className="d-none d-sm-inline">Effacer le texte</span>
                  </button>
                </div>
                <textarea ref={refZone} className="form-control" rows={4} maxLength={LONGUEUR_MAX}
                  style={{ ...styleConditions(style), resize: 'vertical', overflowY: 'auto' }}
                  placeholder="Ex. : Les marchandises vendues ne sont ni reprises, ni échangées."
                  value={texte}
                  onChange={(e) => ecrire(e.target.value)} />
                <div className="d-flex justify-content-between gap-2 mt-1 small text-muted">
                  <span style={{ minWidth: 0 }}>{mode === 'defaut' ? 'Modifiez-le si besoin : il deviendra « Mon texte ».' : ''}</span>
                  <span className="flex-shrink-0">{texte.length} / {LONGUEUR_MAX}</span>
                </div>
              </div>
            )}

            {/* Aperçu : le bas d'une facture */}
            <div className="small fw-semibold text-muted mb-2">Aperçu du bas de facture</div>
            <div className="mx-auto px-4 pt-3 pb-3"
              style={{ maxWidth: 560, background: '#fff', color: '#1a1a1a', borderRadius: 6,
                border: '1px solid var(--bs-border-color)', boxShadow: '0 6px 18px rgba(15,23,42,0.08)' }}>
              <div className="d-flex justify-content-between pb-2 mb-2" style={{ fontSize: 12, borderBottom: '1px solid #e5e7eb', color: '#6b7280' }}>
                <span>Sous-total</span><span>… FCFA</span>
              </div>
              <div className="d-flex justify-content-between fw-bold mb-3" style={{ fontSize: 13 }}>
                <span>Total à payer</span><span style={{ color: VERT }}>… FCFA</span>
              </div>
              {texte.trim() ? (
                <div className="text-center pt-2" style={{ borderTop: '1px dashed #9ca3af', fontSize: 12, whiteSpace: 'pre-line', ...styleConditions(style) }}>
                  {texte.trim()}
                </div>
              ) : (
                <div className="text-center pt-2 fst-italic" style={{ borderTop: '1px dashed #e5e7eb', fontSize: 12, color: '#9ca3af' }}>
                  Aucune mention en bas de la facture
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </FormulaireParametres>
  );
};

export default Factures;
