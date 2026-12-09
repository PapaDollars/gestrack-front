// Page vitrine (landing page publique) GesTrack
import React from 'react';
import { Link } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faRocket, faShieldAlt, faMobileAlt, faGift, faTags, faCheck, faArrowRight } from '@fortawesome/free-solid-svg-icons';
import logo from '@/assets/img/logo.png';
import { FEATURES, FAQ_ITEMS, DUREE_ESSAI_JOURS } from '@/pages/public/accueil/constants';
import FaqItem from '@/pages/public/accueil/components/FaqItem';
import { ROUTES, EMAIL_CONTACT } from '@/utils/url/frontend';
import useTitrePage from '@/hooks/useTitrePage';
import LiensLegaux from '@/pages/public/components/LiensLegaux';
import BackToTop from '@/components/common/BackToTop';

// Badge « Essai gratuit » du haut : descend jusqu'à l'encadré Essai et tarifs
const ID_ESSAI_TARIFS = 'essai-et-tarifs';
const allerAuxTarifs = () => document.getElementById(ID_ESSAI_TARIFS)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

// Points mis en avant dans l'encadré Essai et tarifs
const POINTS_ESSAI = [
  'Toutes les pages du plan A.2 Pro pendant l\'essai',
  'Démarre dès la création du compte, sans carte ni paiement',
  'Vos données conservées quand vous passez à un plan payant',
];

const Vitrine = () => {
  useTitrePage('GesTrack Business — Stock, factures et dettes de votre commerce');
  return (
  <div style={{ fontFamily: 'sans-serif' }}>
    {/* ─── HEADER ─── */}
    <header
      className="d-flex align-items-center justify-content-between px-4 py-3 sticky-top"
      style={{ background: 'rgba(15,32,39,0.97)', backdropFilter: 'blur(8px)', zIndex: 100 }}>
      <Link to={ROUTES.accueil} className="d-flex align-items-center gap-2" title="Page d'accueil de GesTrack">
        <div style={{ background: '#e8f0ef', borderRadius: 10, padding: '4px 12px' }}>
          <img src={logo} alt="GesTrack — page d'accueil" style={{ height: 34, objectFit: 'contain' }} />
        </div>
      </Link>
      <div className="d-flex gap-2 align-items-center">
        <Link to={ROUTES.connexion} className="btn btn-outline-light btn-sm" style={{ borderRadius: 8 }}>
          Se connecter
        </Link>
        <Link to={ROUTES.inscription} className="btn btn-sm fw-semibold text-white" style={{ background: '#00d4aa', border: 'none', borderRadius: 8 }}>
          Créer un compte
        </Link>
      </div>
    </header>

    {/* ─── HERO ─── */}
    <section
      className="d-flex flex-column align-items-center justify-content-center text-center text-white py-5"
      style={{
        background: 'linear-gradient(135deg, #0f2027 0%, #203a43 60%, #2c5364 100%)',
        minHeight: '88vh',
        padding: '60px 24px',
      }}>
      <div style={{ maxWidth: 720 }}>
        <button type="button" onClick={allerAuxTarifs} title="Voir l'essai gratuit et les tarifs"
          className="badge mb-4 px-3 py-2"
          style={{ background: 'rgba(0,212,170,0.15)', color: '#00d4aa', border: '1px solid rgba(0,212,170,0.3)', borderRadius: 20, fontSize: 13, cursor: 'pointer' }}>
          <FontAwesomeIcon icon={faGift} className="me-2" />Essai gratuit de {DUREE_ESSAI_JOURS} jours
        </button>
        <h1 className="fw-bold mb-4" style={{ fontSize: 'clamp(28px, 6vw, 52px)', lineHeight: 1.2 }}>
          Gérez votre entreprise<br />
          <span style={{ color: '#00d4aa' }}>intelligemment</span> avec GesTrack
        </h1>
        <p className="text-white-50 mb-5" style={{ fontSize: 18, maxWidth: 560, margin: '0 auto 40px' }}>
          Dettes, stock boutique, magasin, finances — tout au même endroit. Simple, rapide, sécurisé.
        </p>
        <div className="d-flex flex-wrap gap-3 justify-content-center">
          <Link
            to={ROUTES.inscription}
            className="btn fw-semibold text-white px-4 py-2"
            style={{ background: '#00d4aa', border: 'none', borderRadius: 10, fontSize: 16 }}>
            Créer mon compte
          </Link>
          <Link
            to={ROUTES.connexion}
            className="btn btn-outline-light px-4 py-2"
            style={{ borderRadius: 10, fontSize: 16 }}>
            Se connecter
          </Link>
        </div>
        <div className="d-flex flex-wrap justify-content-center gap-4 mt-5 text-white-50" style={{ fontSize: 13 }}>
          <span><FontAwesomeIcon icon={faShieldAlt} className="me-1" style={{ color: '#00d4aa' }} />Données sécurisées</span>
          <span><FontAwesomeIcon icon={faMobileAlt} className="me-1" style={{ color: '#00d4aa' }} />100% responsive</span>
          <span><FontAwesomeIcon icon={faRocket} className="me-1" style={{ color: '#00d4aa' }} />Connexion en 1 clic avec Google</span>
        </div>
      </div>
    </section>

    {/* ─── FEATURES ─── */}
    <section className="py-5" style={{ background: '#f8fafc' }}>
      <div className="container py-3" style={{ maxWidth: 1100 }}>
        <div className="text-center mb-5">
          <h2 className="fw-bold mb-2" style={{ color: 'var(--bs-body-color)' }}>Tout ce dont vous avez besoin</h2>
          <p className="text-muted">Une suite complète pour piloter votre activité commerciale</p>
        </div>
        <div className="row g-4">
          {FEATURES.map((f) => (
            <div key={f.title} className="col-12 col-md-6 col-lg-4">
              <div
                className="card border-0 h-100 p-4"
                style={{ borderRadius: 16, boxShadow: '0 2px 12px rgba(0,0,0,0.06)', transition: 'transform 0.2s' }}
                onMouseEnter={e => e.currentTarget.style.transform = 'translateY(-4px)'}
                onMouseLeave={e => e.currentTarget.style.transform = 'translateY(0)'}>
                <div
                  className="d-flex align-items-center justify-content-center mb-3"
                  style={{ width: 52, height: 52, borderRadius: 14, background: `${f.color}18` }}>
                  <FontAwesomeIcon icon={f.icon} style={{ color: f.color, fontSize: 22 }} />
                </div>
                <h6 className="fw-bold mb-2" style={{ color: 'var(--bs-body-color)' }}>{f.title}</h6>
                <p className="text-muted small mb-0" style={{ lineHeight: 1.6 }}>{f.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>

    {/* ─── FAQ ─── */}
    <section className="py-5" style={{ background: '#fff' }}>
      <div className="container py-3" style={{ maxWidth: 760 }}>
        <div className="text-center mb-5">
          <h2 className="fw-bold mb-2" style={{ color: 'var(--bs-body-color)' }}>Questions fréquentes</h2>
          <p className="text-muted">Tout ce que vous devez savoir sur GesTrack</p>
        </div>
        {FAQ_ITEMS.map((item) => (
          <FaqItem key={item.q} q={item.q} a={item.a} />
        ))}
      </div>
    </section>

    {/* ─── ESSAI ET TARIFS (cible du badge du haut) ─── */}
    <section id={ID_ESSAI_TARIFS} className="py-5" style={{ background: '#f8fafc', scrollMarginTop: 72 }}>
      <div className="container py-3" style={{ maxWidth: 900 }}>
        <div className="row g-0 overflow-hidden" style={{ borderRadius: 20, boxShadow: '0 8px 30px rgba(15,32,39,0.12)' }}>
          <div className="col-12 col-md-6 p-4 p-md-5 text-white" style={{ background: 'linear-gradient(135deg, #0f2027, #2c5364)' }}>
            <span className="badge mb-3 px-3 py-2" style={{ background: 'rgba(0,212,170,0.2)', color: '#00d4aa', borderRadius: 20, fontSize: 12 }}>
              <FontAwesomeIcon icon={faGift} className="me-2" />Essai gratuit
            </span>
            <h2 className="fw-bold mb-3" style={{ fontSize: 'clamp(24px, 4vw, 32px)' }}>{DUREE_ESSAI_JOURS} jours pour tout essayer</h2>
            <ul className="list-unstyled mb-0" style={{ fontSize: 15 }}>
              {POINTS_ESSAI.map(p => (
                <li key={p} className="d-flex gap-2 mb-2">
                  <FontAwesomeIcon icon={faCheck} className="mt-1 flex-shrink-0" style={{ color: '#00d4aa' }} />
                  <span className="text-white-50">{p}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="col-12 col-md-6 p-4 p-md-5 bg-white d-flex flex-column justify-content-center text-center">
            {/* Pas de prix sur la page d'accueil : ils sont sur la page Tarifs */}
            <div className="text-muted mb-1" style={{ fontSize: 14 }}>Ensuite, choisissez</div>
            <div className="fw-bold mb-1" style={{ fontSize: 'clamp(24px, 4vw, 30px)', color: '#0f2027' }}>le plan qui vous convient</div>
            <div className="text-muted mb-4" style={{ fontSize: 14 }}>3 plans selon la taille de votre commerce, au mois ou à l'année</div>
            <Link to={ROUTES.tarifs}
              className="btn fw-semibold text-white px-4 py-3 d-inline-flex align-items-center justify-content-center gap-2"
              style={{ background: '#00d4aa', border: 'none', borderRadius: 12, fontSize: 16, boxShadow: '0 6px 16px rgba(0,212,170,0.35)' }}>
              <FontAwesomeIcon icon={faTags} /> Voir les plans et les tarifs <FontAwesomeIcon icon={faArrowRight} />
            </Link>
            <div className="text-muted mt-3" style={{ fontSize: 12 }}>Paiement par Orange Money, MTN Mobile Money ou espèces</div>
          </div>
        </div>
      </div>
    </section>

    {/* ─── CTA FINAL ─── */}
    <section
      className="text-center text-white py-5"
      style={{ background: 'linear-gradient(135deg, #0f2027, #203a43)' }}>
      <div className="container py-3" style={{ maxWidth: 600 }}>
        <h2 className="fw-bold mb-3">Prêt à démarrer ?</h2>
        <p className="text-white-50 mb-4">Créez votre compte en une minute (ou en un clic avec Google) : vos {DUREE_ESSAI_JOURS} jours d'essai gratuit démarrent tout de suite.</p>
        <Link
          to={ROUTES.inscription}
          className="btn fw-semibold text-white px-5 py-2"
          style={{ background: '#00d4aa', border: 'none', borderRadius: 10, fontSize: 16 }}>
          Créer mon compte
        </Link>
      </div>
    </section>

    {/* ─── FOOTER ─── */}
    <footer className="text-center text-white-50 py-4" style={{ background: '#0f2027', fontSize: 13 }}>
      <div className="mb-1">
        <span className="fw-semibold text-white">GesTrack</span> — Suivi et contrôle de votre activité commerciale
      </div>
      <div className="mb-2">© {new Date().getFullYear()} GesTrack. Tous droits réservés. Contact : {EMAIL_CONTACT}</div>
      <LiensLegaux clair avecContact={false} />
    </footer>
    <BackToTop />
  </div>
  );
};

export default Vitrine;
