import { imprimerDocument, fmt, fmtDate, fmtDateFichier, badgeDette, badgeAction } from './pdf';
import { resteAPayer, cssConditions } from '@/utils/factures';

const aujourdhui = () => fmtDateFichier(new Date().toISOString());

// Libellé d'une entrée : journée complète ou plage de semaine (identique à l'écran)
const libelleEntree = (dateStr, periode) => {
  if (!dateStr || dateStr === '?') return '—';
  const d = new Date(dateStr + 'T12:00:00');
  if (periode === 'semaine') {
    const lun = new Date(d);
    const jour = d.getDay() || 7;
    lun.setDate(d.getDate() - jour + 1);
    const dim = new Date(lun);
    dim.setDate(lun.getDate() + 6);
    return `Sem. du ${lun.getDate()}/${lun.getMonth() + 1} au ${dim.getDate()}/${dim.getMonth() + 1}/${dim.getFullYear()}`;
  }
  return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
};

// ──────────────────────────────────────────────
// Facture client (produits + avance + reste)
// ──────────────────────────────────────────────
// conditionsVente : texte affiché en bas de la facture (Paramètres › Factures) ; vide = rien
// Texte saisi par l'utilisateur inséré dans le HTML du document : caractères spéciaux échappés
const echapperHtml = (t) => String(t)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// Même protection pour toutes les données insérées dans les documents (noms, notes, produits,
// descriptions…) : chaque texte est échappé avant d'entrer dans le HTML. Sans ça, un texte
// piégé (ex. « <img onerror=…> » dans un nom) s'exécuterait dans la fenêtre d'impression, qui
// partage la session de l'appli. Les nombres, booléens et dates restent tels quels.
const echapperProfond = (v) => {
  if (typeof v === 'string') return echapperHtml(v);
  if (Array.isArray(v)) return v.map(echapperProfond);
  if (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, echapperProfond(x)]));
  }
  return v;
};

export const imprimerFacture = (facture, afficherRemise = false, afficherPhotos = false, conditionsVente = '', conditionsStyle) => {
  facture = echapperProfond(facture); // textes échappés (voir echapperProfond)
  const labelMoyen = facture.moyenPaiement === 'om' ? 'Orange Money'
                   : facture.moyenPaiement === 'mtn' ? 'MTN Mobile Money'
                   : 'Espèces';
  // Sous-total avant remise — la remise elle-même reste toujours un choix de l'utilisateur
  // à afficher ou non sur le document remis au client (voir Factures.jsx).
  const sousTotalProduits = (facture.lignes || []).reduce((s, l) => s + (l.sousTotal || 0), 0);
  const montrerRemise = afficherRemise && facture.remise > 0;

  const lignesHTML = (facture.lignes || []).map(l => `
    <tr>
      <td style="display:flex;align-items:center;gap:8px">
        ${afficherPhotos && l.image ? `<img src="${l.image}" style="width:30px;height:30px;object-fit:contain;border-radius:4px;flex-shrink:0">` : ''}
        <span>${l.nom}</span>
      </td>
      <td style="text-align:center">${l.quantite}${l.unite && l.unite !== 'ps' ? ` ${l.unite}` : ''}</td>
      <td>${fmt(l.prixUnitaire)}</td>
      <td class="fw-bold" style="color:#1d4ed8">${fmt(l.sousTotal)}</td>
    </tr>`).join('');

  const html = `
<div class="page">
  <div class="entete">
    <div>
      <div class="logo">Ges<span>Track</span></div>
      <div style="font-size:11px;color:#6b7280;margin-top:4px">Suivi & Contrôle</div>
    </div>
    <div class="meta">
      <strong>FACTURE ${facture.numero}</strong>
      Émise le ${fmtDate(facture.createdAt)}
    </div>
  </div>

  <div class="section">
    <div class="section-titre">Client</div>
    <div class="client-grid">
      <div class="client-item"><span class="label">Nom</span><span class="val">${facture.clientPrenom} ${facture.clientNom}</span></div>
      ${facture.clientTelephone ? `<div class="client-item"><span class="label">Téléphone</span><span class="val">${facture.clientTelephone}</span></div>` : ''}
    </div>
  </div>

  <div class="section">
    <div class="section-titre">Produits (${(facture.lignes || []).length})</div>
    <table>
      <thead><tr>
        <th>Produit</th><th style="text-align:center">Qté</th><th>Prix unitaire</th><th>Sous-total</th>
      </tr></thead>
      <tbody>${lignesHTML}</tbody>
    </table>
  </div>

  <!-- Totaux : un seul bloc insécable (total, avance, paiement, reste à payer, avis de dette) -->
  <div class="section insecable">
    ${montrerRemise ? `
    <div class="facture-ligne"><span>Sous-total produits</span><span>${fmt(sousTotalProduits)}</span></div>
    <div class="facture-ligne">
      <span>Remise${facture.remiseMotif ? ` (${facture.remiseMotif})` : ''}</span>
      <span class="montant-rouge">− ${fmt(facture.remise)}</span>
    </div>` : ''}
    <!-- Montant total : mis en avant (grand encadré) -->
    <!-- Fond blanc + bordure foncée : reste lisible à l'impression (noir et blanc, économie d'encre) -->
    <div style="display:flex;justify-content:space-between;align-items:center;padding:14px 18px;margin-top:12px;background:#fff;border:2px solid #0f2027;border-radius:8px">
      <span style="font-size:14px;font-weight:700;letter-spacing:0.5px;color:#0f2027">MONTANT TOTAL</span>
      <span style="font-size:24px;font-weight:800;color:#0f2027">${fmt(facture.montantTotal)}</span>
    </div>
    ${facture.avance > 0 ? `
    <div class="facture-ligne" style="margin-top:8px">
      <span>Avance (${labelMoyen})</span>
      <span class="montant-vert">− ${fmt(facture.avance)}</span>
    </div>` : ''}
    ${(facture.paiements || facture.moyensPaiement?.length) ? `
    <div class="facture-ligne" style="margin-top:8px">
      <span>Payée par</span>
      <span style="font-weight:600">${facture.paiements
        ? [['especes', 'Espèces'], ['om', 'Orange Money'], ['mtn', 'MTN Mobile Money']]
            .filter(([k]) => facture.paiements[k] > 0).map(([k, l]) => `${l} ${fmt(facture.paiements[k])}`).join(' · ')
        : facture.moyensPaiement.map(m => ({ especes: 'Espèces', om: 'Orange Money', mtn: 'MTN Mobile Money' }[m] || m)).join(' + ')}</span>
    </div>` : ''}
    ${resteAPayer(facture) > 0 ? `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;padding:10px 14px;border:2px solid #dc2626;border-radius:8px;background:#fef2f2">
      <span style="font-weight:700;color:#991b1b;font-size:13px">Reste à payer</span>
      <span style="font-weight:800;color:#dc2626;font-size:18px">${fmt(resteAPayer(facture))}</span>
    </div>` : `
    <div style="text-align:right;margin-top:6px;font-size:12px;font-weight:700;color:#16a34a">✓ Entièrement réglé</div>`}
    ${facture.detteId ? `<div style="margin-top:12px;padding:8px 12px;background:#fef3c7;border-radius:8px;font-size:12px;color:#92400e">
      ⚠ Une dette de ${fmt(facture.resteADoit)} a été créée automatiquement pour ce client.
    </div>` : ''}
  </div>

  ${(conditionsVente || '').trim() ? `<!-- Conditions de vente (Paramètres › Factures) -->
  <div class="insecable" style="margin-top:14px;padding:8px 12px;border:1px dashed #9ca3af;border-radius:8px;font-size:11px;color:#374151;text-align:center;${cssConditions(conditionsStyle)}">
    ${echapperHtml(conditionsVente.trim()).replace(/\n/g, '<br>')}
  </div>` : ''}

  <div class="pied">Document généré par GesTrack · ${new Date().toLocaleDateString('fr-FR')}</div>

  <div class="btn-imprimer">
    <button class="btn btn-secondary">✕ Fermer</button>
    <button class="btn btn-share">↗ Partager</button>
    <button class="btn btn-primary">⬇ Télécharger / Imprimer</button>
  </div>
</div>`;

  imprimerDocument(
    html,
    `Facture ${facture.numero}`,
    `facture du ${fmtDateFichier(facture.createdAt)}`,
  );
};

// ──────────────────────────────────────────────
// Rapport complet client (toutes ses dettes)
// ──────────────────────────────────────────────
export const imprimerRapportClient = (client, dettes) => {
  client = echapperProfond(client); dettes = echapperProfond(dettes); // textes échappés (voir echapperProfond)
  const actives    = dettes.filter(d => d.statut === 'EN_COURS' || d.statut === 'EN_RETARD');
  const reglees    = dettes.filter(d => d.statut === 'SOLDEE');
  const abandons   = dettes.filter(d => d.statut === 'ABANDONNEE');
  const totalDu    = actives.reduce((s, d) => s + d.montantActuel, 0);
  const totalRegle = reglees.reduce((s, d) => s + d.montantInitial, 0);
  const totalAbandonne = abandons.reduce((s, d) => s + (d.montantAbandonne || d.montantInitial || 0), 0);

  const lignesDettes = dettes.map(d => `
    <tr>
      <td>${fmtDate(d.createdAt)}</td>
      <td>${d.description || '—'}</td>
      <td>${fmt(d.montantInitial)}</td>
      <td class="${d.statut === 'SOLDEE' ? 'montant-vert' : d.statut === 'ABANDONNEE' ? 'montant-grey' : 'montant-rouge'}">${fmt(d.montantActuel)}</td>
      <td>${badgeDette(d.statut)}</td>
      <td>${fmtDate(d.updatedAt)}</td>
    </tr>`).join('');

  const html = `
<div class="page">
  <div class="entete">
    <div>
      <div class="logo">Ges<span>Track</span></div>
      <div style="font-size:11px;color:#6b7280;margin-top:4px">Suivi & Contrôle</div>
    </div>
    <div class="meta">
      <strong>Rapport Client</strong>
      Généré le ${fmtDate(new Date().toISOString())}
    </div>
  </div>

  <div class="section">
    <div class="section-titre">Informations client</div>
    <div class="client-grid">
      <div class="client-item"><span class="label">Nom complet</span><span class="val">${client.prenom} ${client.nom}</span></div>
      <div class="client-item"><span class="label">Profession</span><span class="val">${client.profession || '—'}</span></div>
      ${client.surnom ? `<div class="client-item"><span class="label">Surnom</span><span class="val">${client.surnom}</span></div>` : ''}
      <div class="client-item"><span class="label">Téléphone</span><span class="val">${client.telephone || '—'}</span></div>
      ${client.telephoneWhatsapp ? `<div class="client-item"><span class="label">WhatsApp</span><span class="val">${client.telephoneWhatsapp}</span></div>` : ''}
      ${client.age ? `<div class="client-item"><span class="label">Âge</span><span class="val">${client.age} ans</span></div>` : ''}
    </div>
  </div>

  <div class="section">
    <div class="section-titre">Résumé financier</div>
    <div class="resume-grid">
      <div class="resume-card">
        <div class="montant montant-rouge">${fmt(totalDu)}</div>
        <div class="lib">Restant dû</div>
      </div>
      <div class="resume-card">
        <div class="montant montant-vert">${fmt(totalRegle)}</div>
        <div class="lib">Total réglé</div>
      </div>
      <div class="resume-card">
        <div class="montant montant-grey">${fmt(totalAbandonne)}</div>
        <div class="lib">Abandonné</div>
      </div>
    </div>
  </div>

  <div class="section">
    <div class="section-titre">Liste des dettes (${dettes.length})</div>
    ${dettes.length === 0
      ? '<p style="color:#9ca3af;font-style:italic;font-size:12px">Aucune dette enregistrée</p>'
      : `<table>
          <thead><tr>
            <th>Date</th><th>Description</th><th>Initial</th><th>Actuel</th><th>Statut</th><th>Dernière maj.</th>
          </tr></thead>
          <tbody>${lignesDettes}</tbody>
         </table>`
    }
  </div>

  ${client.notes ? `
  <div class="section">
    <div class="section-titre">Notes</div>
    <p style="font-size:12px;color:#374151;white-space:pre-wrap">${client.notes}</p>
  </div>` : ''}

  <div class="pied">Document généré par GesTrack · ${new Date().toLocaleDateString('fr-FR')}</div>

  <div class="btn-imprimer">
    <button class="btn btn-secondary">✕ Fermer</button>
    <button class="btn btn-share">↗ Partager</button>
    <button class="btn btn-primary">⬇ Télécharger / Imprimer</button>
  </div>
</div>`;

  imprimerDocument(
    html,
    `Rapport — ${client.prenom} ${client.nom}`,
    `rapport client de ${client.prenom} ${client.nom} du ${aujourdhui()}`,
  );
};


// ──────────────────────────────────────────────
// Toutes les dettes d'un client (sans totaux réglé/abandonné)
// ──────────────────────────────────────────────
export const imprimerToutesDettesClient = (client, dettes) => {
  client = echapperProfond(client); dettes = echapperProfond(dettes); // textes échappés (voir echapperProfond)
  const actives = dettes.filter(d => d.statut === 'EN_COURS' || d.statut === 'EN_RETARD');
  const totalDu = actives.reduce((s, d) => s + d.montantActuel, 0);

  const lignesDettes = dettes.map(d => `
    <tr>
      <td>${fmtDate(d.createdAt)}</td>
      <td>${d.description || '—'}</td>
      <td>${fmt(d.montantInitial)}</td>
      <td class="${d.statut === 'SOLDEE' ? 'montant-vert' : d.statut === 'ABANDONNEE' ? 'montant-grey' : 'montant-rouge'}">${
        d.statut === 'ABANDONNEE' ? fmt(d.montantAbandonne || d.montantInitial) : fmt(d.montantActuel)
      }</td>
      <td>${badgeDette(d.statut)}</td>
      <td>${fmtDate(d.updatedAt)}</td>
    </tr>`).join('');

  const html = `
<div class="page">
  <div class="entete">
    <div>
      <div class="logo">Ges<span>Track</span></div>
      <div style="font-size:11px;color:#6b7280;margin-top:4px">Suivi & Contrôle</div>
    </div>
    <div class="meta">
      <strong>Dettes du client</strong>
      Généré le ${fmtDate(new Date().toISOString())}
    </div>
  </div>

  <div class="section">
    <div class="section-titre">Informations client</div>
    <div class="client-grid">
      <div class="client-item"><span class="label">Nom complet</span><span class="val">${client.prenom} ${client.nom}</span></div>
      <div class="client-item"><span class="label">Profession</span><span class="val">${client.profession || '—'}</span></div>
      ${client.surnom ? `<div class="client-item"><span class="label">Surnom</span><span class="val">${client.surnom}</span></div>` : ''}
      <div class="client-item"><span class="label">Téléphone</span><span class="val">${client.telephone || '—'}</span></div>
      ${client.telephoneWhatsapp ? `<div class="client-item"><span class="label">WhatsApp</span><span class="val">${client.telephoneWhatsapp}</span></div>` : ''}
    </div>
  </div>

  <div class="section">
    <div class="section-titre">Résumé</div>
    <div class="resume-grid" style="grid-template-columns:1fr 1fr">
      <div class="resume-card">
        <div class="montant montant-rouge">${fmt(totalDu)}</div>
        <div class="lib">Restant dû</div>
      </div>
      <div class="resume-card">
        <div class="montant" style="color:#374151">${dettes.length}</div>
        <div class="lib">Dette(s) au total</div>
      </div>
    </div>
  </div>

  <div class="section">
    <div class="section-titre">Liste des dettes (${dettes.length})</div>
    ${dettes.length === 0
      ? '<p style="color:#9ca3af;font-style:italic;font-size:12px">Aucune dette enregistrée</p>'
      : `<table>
          <thead><tr>
            <th>Date</th><th>Description</th><th>Initial</th><th>Actuel</th><th>Statut</th><th>Dernière maj.</th>
          </tr></thead>
          <tbody>${lignesDettes}</tbody>
         </table>`
    }
  </div>

  <div class="pied">Document généré par GesTrack · ${new Date().toLocaleDateString('fr-FR')}</div>

  <div class="btn-imprimer">
    <button class="btn btn-secondary">✕ Fermer</button>
    <button class="btn btn-share">↗ Partager</button>
    <button class="btn btn-primary">⬇ Télécharger / Imprimer</button>
  </div>
</div>`;

  imprimerDocument(
    html,
    `Dettes — ${client.prenom} ${client.nom}`,
    `dettes de ${client.prenom} ${client.nom} du ${aujourdhui()}`,
  );
};


// ──────────────────────────────────────────────
// Facture d'une dette unique avec historique
// ──────────────────────────────────────────────
export const imprimerFactureDette = (client, dette, historique) => {
  client = echapperProfond(client); dette = echapperProfond(dette); historique = echapperProfond(historique); // textes échappés (voir echapperProfond)
  const numFacture = `DT-${dette.id?.slice(-6).toUpperCase()}`;

  const moyen = {
    especes: 'Espèces', om: 'Orange Money', mtn: 'MTN Mobile Money',
  };

  // Lignes annulées : absentes du document remis au client et du total payé
  const histoFiltre = (historique || []).filter(h => h.action !== 'RAPPEL_AUTOMATIQUE' && !h.annule);

  const lignesHisto = histoFiltre.map(h => `
    <div class="histo-item">
      <div>
        ${badgeAction(h.action)}
        ${h.montantConcerne != null
          ? `<strong style="color:${h.action === 'REDUCTION' ? '#16a34a' : h.action === 'AJOUT' ? '#ea580c' : '#374151'}">
              ${h.action === 'REDUCTION' ? '−' : h.action === 'AJOUT' ? '+' : ''}${fmt(h.montantConcerne)}
             </strong> &nbsp;`
          : ''}
        <span style="color:#6b7280">${h.details || ''}</span>
        ${h.moyenPaiement ? `&nbsp;<em style="color:#9ca3af;font-size:11px">(${moyen[h.moyenPaiement] || h.moyenPaiement})</em>` : ''}
      </div>
      <div style="color:#9ca3af;font-size:11px;white-space:nowrap">${fmtDate(h.timestamp)}</div>
    </div>`).join('');

  const totalPaye = (historique || [])
    .filter(h => h.action === 'REDUCTION' && !h.annule)
    .reduce((s, h) => s + (h.montantConcerne || 0), 0);

  const html = `
<div class="page">
  <div class="entete">
    <div>
      <div class="logo">Ges<span>Track</span></div>
      <div style="font-size:11px;color:#6b7280;margin-top:4px">Suivi & Contrôle</div>
    </div>
    <div class="meta">
      <strong>Facture de dette</strong>
      N° ${numFacture}<br>
      Créée le ${fmtDate(dette.createdAt)}
    </div>
  </div>

  <div class="section">
    <div class="section-titre">Client</div>
    <div class="client-grid">
      <div class="client-item"><span class="label">Nom complet</span><span class="val">${client.prenom} ${client.nom}</span></div>
      <div class="client-item"><span class="label">Profession</span><span class="val">${client.profession || '—'}</span></div>
      ${client.surnom ? `<div class="client-item"><span class="label">Surnom</span><span class="val">${client.surnom}</span></div>` : ''}
      <div class="client-item"><span class="label">Téléphone</span><span class="val">${client.telephone || '—'}</span></div>
    </div>
  </div>

  <div class="section insecable">
    <div class="section-titre">Détails de la dette</div>
    <div class="facture-ligne">
      <span style="color:#6b7280">Description</span>
      <span style="font-weight:600">${dette.description || 'Sans description'}</span>
    </div>
    <div class="facture-ligne">
      <span style="color:#6b7280">Date de création</span>
      <span>${fmtDate(dette.createdAt)}</span>
    </div>
    <div class="facture-ligne">
      <span style="color:#6b7280">Montant initial</span>
      <span style="font-weight:600">${fmt(dette.montantInitial)}</span>
    </div>
    <div class="facture-ligne">
      <span style="color:#6b7280">Total payé</span>
      <span class="montant-vert">${fmt(totalPaye)}</span>
    </div>
    <div class="facture-ligne">
      <span style="color:#6b7280">Statut</span>
      ${badgeDette(dette.statut)}
    </div>
    <div class="facture-total">
      <span class="lib">Montant restant dû</span>
      <span class="montant">${dette.statut === 'SOLDEE' ? '0 FCFA' : fmt(dette.montantActuel)}</span>
    </div>
  </div>

  ${histoFiltre.length > 0 ? `
  <div class="section">
    <div class="section-titre">Historique des transactions (${histoFiltre.length})</div>
    ${lignesHisto}
  </div>` : ''}

  <div class="pied">Document généré par GesTrack · ${new Date().toLocaleDateString('fr-FR')} · N° ${numFacture}</div>

  <div class="btn-imprimer">
    <button class="btn btn-secondary">✕ Fermer</button>
    <button class="btn btn-share">↗ Partager</button>
    <button class="btn btn-primary">⬇ Télécharger / Imprimer</button>
  </div>
</div>`;

  imprimerDocument(
    html,
    `Facture ${numFacture} — ${client.prenom} ${client.nom}`,
    `facture de dette du ${fmtDateFichier(dette.createdAt)}`,
  );
};

const BTNS = `
  <div class="btn-imprimer">
    <button class="btn btn-secondary">✕ Fermer</button>
    <button class="btn btn-share">↗ Partager</button>
    <button class="btn btn-primary">⬇ Télécharger / Imprimer</button>
  </div>`;

const ENTETE_DOC = (titre, sousTitre, centre = '') => `
<div class="entete">
  <div>
    <div class="logo">Ges<span>Track</span></div>
    <div style="font-size:11px;color:#6b7280;margin-top:4px">Suivi & Contrôle</div>
  </div>
  ${centre ? `<div style="flex:1;text-align:center;padding:0 10px">
    <div style="font-size:15px;font-weight:800;color:#0f2027;text-transform:uppercase;letter-spacing:1px">${centre}</div>
  </div>` : ''}
  <div class="meta">
    <strong>${titre}</strong>
    ${sousTitre}<br>Généré le ${fmtDate(new Date().toISOString())}
  </div>
</div>`;

// ──────────────────────────────────────────────
// Rapport Mes Finances (ventes boutique + magasin)
// ──────────────────────────────────────────────
export const imprimerRapportFinances = (ventes, titrePeriode, groupement) => {
  ventes = echapperProfond(ventes); titrePeriode = echapperProfond(titrePeriode); // textes échappés (voir echapperProfond)
  const MOIS = ['Jan','Fév','Mar','Avr','Mai','Jun','Jul','Aoû','Sep','Oct','Nov','Déc'];
  const totalGeneral = ventes.reduce((s, v) => s + v.montant, 0);

  // Construire le tableau selon le niveau de détail
  let tableau = '';
  if (ventes.length === 0) {
    tableau = '<p style="color:#9ca3af;font-size:12px;font-style:italic">Aucune vente sur la période</p>';
  } else if (groupement === 'jour') {
    // ── Par jour : détails complets avec chaque vente ──
    const jours = {};
    ventes.forEach(v => {
      const cle = v.timestamp.split('T')[0];
      if (!jours[cle]) jours[cle] = { items: [], total: 0 };
      jours[cle].items.push(v);
      jours[cle].total += v.montant;
    });
    const lignes = Object.entries(jours).sort(([a],[b]) => b.localeCompare(a)).map(([cle, g]) => {
      const label = new Date(cle + 'T12:00:00').toLocaleDateString('fr-FR', { weekday:'long', day:'numeric', month:'long', year:'numeric' });
      return `
        <tr style="background:#f3f4f6">
          <td colspan="3" style="font-weight:700;padding:8px 10px">${label}</td>
          <td style="font-weight:700;color:#00a881;padding:8px 10px;text-align:right">${fmt(g.total)}</td>
        </tr>
        ${g.items.map(v => `<tr>
          <td style="color:#9ca3af;font-size:11px;padding-left:20px">${v.produitNom || '—'}</td>
          <td style="color:#6b7280">${v.categorie || '—'}</td>
          <td style="text-align:right">${v.quantite ? `${v.quantite} ${v.unite || ''}` : '—'}</td>
          <td class="montant-vert" style="text-align:right">${fmt(v.montant)}</td>
        </tr>`).join('')}`;
    }).join('');
    tableau = `<table>
      <thead><tr><th>Produit</th><th>Catégorie</th><th style="text-align:right">Qté</th><th style="text-align:right">Montant</th></tr></thead>
      <tbody>${lignes}</tbody>
      <tfoot><tr style="background:#0f2027;color:#fff"><td colspan="3" style="padding:8px 10px;font-weight:700">Total général</td>
        <td style="padding:8px 10px;font-weight:800;color:#00d4aa;text-align:right">${fmt(totalGeneral)}</td></tr></tfoot>
    </table>`;

  } else if (groupement === 'semaine') {
    // ── Par semaine : total de la semaine uniquement ──
    const semaines = {};
    ventes.forEach(v => {
      const d = new Date(v.timestamp);
      const lun = new Date(d);
      const j = lun.getDay() || 7;
      lun.setDate(d.getDate() - j + 1);
      const cle = lun.toISOString().split('T')[0];
      if (!semaines[cle]) semaines[cle] = { label: '', total: 0, nb: 0 };
      const dim = new Date(lun); dim.setDate(lun.getDate() + 6);
      semaines[cle].label = `Sem. du ${lun.getDate()}/${lun.getMonth()+1} au ${dim.getDate()}/${dim.getMonth()+1}/${dim.getFullYear()}`;
      semaines[cle].total += v.montant;
      semaines[cle].nb++;
    });
    const lignes = Object.entries(semaines).sort(([a],[b]) => b.localeCompare(a)).map(([, g]) => `
      <tr>
        <td style="font-weight:600">${g.label}</td>
        <td style="text-align:right;color:#6b7280">${g.nb} vente(s)</td>
        <td class="montant-vert" style="text-align:right;font-weight:700">${fmt(g.total)}</td>
      </tr>`).join('');
    tableau = `<table>
      <thead><tr><th>Semaine</th><th style="text-align:right">Nb. ventes</th><th style="text-align:right">Total</th></tr></thead>
      <tbody>${lignes}</tbody>
      <tfoot><tr style="background:#0f2027;color:#fff"><td colspan="2" style="padding:8px 10px;font-weight:700">Total général</td>
        <td style="padding:8px 10px;font-weight:800;color:#00d4aa;text-align:right">${fmt(totalGeneral)}</td></tr></tfoot>
    </table>`;

  } else {
    // ── Par mois : total mensuel uniquement ──
    const mois = {};
    ventes.forEach(v => {
      const d = new Date(v.timestamp);
      const cle = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
      if (!mois[cle]) mois[cle] = { label: `${MOIS[d.getMonth()]} ${d.getFullYear()}`, total: 0, nb: 0 };
      mois[cle].total += v.montant;
      mois[cle].nb++;
    });
    const lignes = Object.entries(mois).sort(([a],[b]) => b.localeCompare(a)).map(([, g]) => `
      <tr>
        <td style="font-weight:600">${g.label}</td>
        <td style="text-align:right;color:#6b7280">${g.nb} vente(s)</td>
        <td class="montant-vert" style="text-align:right;font-weight:700">${fmt(g.total)}</td>
      </tr>`).join('');
    tableau = `<table>
      <thead><tr><th>Mois</th><th style="text-align:right">Nb. ventes</th><th style="text-align:right">Total</th></tr></thead>
      <tbody>${lignes}</tbody>
      <tfoot><tr style="background:#0f2027;color:#fff"><td colspan="2" style="padding:8px 10px;font-weight:700">Total général</td>
        <td style="padding:8px 10px;font-weight:800;color:#00d4aa;text-align:right">${fmt(totalGeneral)}</td></tr></tfoot>
    </table>`;
  }

  const html = `<div class="page">
  ${ENTETE_DOC('Rapport Finances', titrePeriode)}
  <div class="section">
    <div class="resume-grid" style="grid-template-columns:1fr 1fr">
      <div class="resume-card"><div class="montant montant-vert">${fmt(totalGeneral)}</div><div class="lib">Total des ventes</div></div>
      <div class="resume-card"><div class="montant" style="color:#374151">${ventes.length}</div><div class="lib">Transactions</div></div>
    </div>
  </div>
  <div class="section">
    <div class="section-titre">${groupement === 'jour' ? 'Détail journalier' : groupement === 'semaine' ? 'Résumé hebdomadaire' : 'Résumé mensuel'}</div>
    ${tableau}
  </div>
  <div class="pied">GesTrack · ${new Date().toLocaleDateString('fr-FR')}</div>
  ${BTNS}
</div>`;

  imprimerDocument(
    html,
    `Finances — ${titrePeriode}`,
    `rapport finances ${titrePeriode.toLowerCase()} du ${aujourdhui()}`,
  );
};


// ──────────────────────────────────────────────
// Rapport Mon Compte (transactions personnelles)
// ──────────────────────────────────────────────
// groupement : 'jour' | 'semaine' | 'mois' (défaut mois)
export const imprimerRapportCompte = (transactions, titreFiltre, groupement = 'mois') => {
  transactions = echapperProfond(transactions); titreFiltre = echapperProfond(titreFiltre); // textes échappés (voir echapperProfond)
  const MOIS = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
  const TYPES = { especes: 'Espèces', orange_money: 'Orange Money', mobile_money: 'Mobile Money' };
  const COLORS = { especes: '#16a34a', orange_money: '#ea580c', mobile_money: '#7c3aed' };

  const totalGlobal = transactions.reduce((s, t) => s + t.montant, 0);
  const totalParType = {};
  transactions.forEach(t => { totalParType[t.type] = (totalParType[t.type] || 0) + t.montant; });

  // ── Libellé « Mois Année » affiché au centre de l'en-tête ──
  const libelleMois = (cle) => {
    const [y, m] = cle.split('-');
    return m ? `${MOIS[parseInt(m) - 1]} ${y}` : cle;
  };
  const moisPresents = [...new Set(transactions.map(t => t.date?.substring(0, 7)).filter(Boolean))].sort();
  const centreEntete =
    moisPresents.length === 0 ? ''
    : moisPresents.length === 1 ? libelleMois(moisPresents[0])
    : `${libelleMois(moisPresents[0])} — ${libelleMois(moisPresents[moisPresents.length - 1])}`;

  let tableau = '';
  if (transactions.length === 0) {
    tableau = '<p style="color:#9ca3af;font-size:12px;font-style:italic">Aucune transaction</p>';

  } else {
    // ── Une ligne par jour / semaine / mois (du plus ancien au plus récent), avec une colonne
    // par moyen de paiement : bien plus compact qu'une ligne par entrée (moins de pages A4).
    const groupes = {};
    transactions.forEach(t => {
      let cle, label;
      if (groupement === 'jour') {
        // Clé = date + période : une entrée « semaine » garde ainsi sa plage de dates
        const periode = t.periode === 'semaine' ? 'semaine' : 'jour';
        cle = `${t.date || '?'}|${periode}`;
        label = libelleEntree(t.date || '?', periode);
      } else if (groupement === 'semaine') {
        const d = new Date((t.date || '?') + 'T12:00:00');
        const lun = new Date(d); const j = lun.getDay() || 7;
        lun.setDate(d.getDate() - j + 1);
        const dim = new Date(lun); dim.setDate(lun.getDate() + 6);
        cle = lun.toISOString().split('T')[0];
        label = `Sem. du ${lun.getDate()}/${lun.getMonth()+1} au ${dim.getDate()}/${dim.getMonth()+1}/${dim.getFullYear()}`;
      } else {
        cle = t.date?.substring(0, 7) || '?';
        label = libelleMois(cle);
      }
      if (!groupes[cle]) groupes[cle] = { label, total: 0, nb: 0, parType: {}, notesParType: {} };
      // La note reste attachée à son moyen de paiement, et n'apparaît que dans le groupement
      // correspondant à la période de saisie (entrée « jour » → vue Par jour, « semaine » → Par
      // semaine) : dans un cumul plus large, elle laisserait croire qu'elle concerne tout le montant.
      if (t.note && (t.periode || 'jour') === groupement) (groupes[cle].notesParType[t.type] ||= []).push(t.note);
      groupes[cle].total += t.montant;
      groupes[cle].nb++;
      groupes[cle].parType[t.type] = (groupes[cle].parType[t.type] || 0) + t.montant;
    });
    const cellType = (type, val, notes = []) =>
      `<td style="text-align:right;color:${val ? COLORS[type] : '#d1d5db'};font-weight:${val ? 600 : 400}">${val ? fmt(val) : '—'}${
        notes.length ? `<br><span style="color:#9ca3af;font-size:9.5px;font-weight:400;font-style:italic">${notes.join(' · ')}</span>` : ''}</td>`;
    const lignes = Object.entries(groupes).sort(([a],[b]) => a.localeCompare(b)).map(([, g]) => `
      <tr>
        <td style="font-weight:600">${g.label}</td>
        ${Object.keys(TYPES).map(type => cellType(type, g.parType[type], g.notesParType[type])).join('')}
        <td style="text-align:right;color:#6b7280">${g.nb}</td>
        <td class="montant-vert" style="text-align:right;font-weight:700">${fmt(g.total)}</td>
      </tr>`).join('');
    tableau = `<table>
      <thead><tr>
        <th>${groupement === 'jour' ? 'Jour' : groupement === 'semaine' ? 'Semaine' : 'Mois'}</th>
        ${Object.values(TYPES).map(lib => `<th style="text-align:right">${lib}</th>`).join('')}
        <th style="text-align:right">Nb</th><th style="text-align:right">Total</th>
      </tr></thead>
      <tbody>${lignes}</tbody>
      <tfoot><tr style="background:#0f2027;color:#fff">
        <td style="padding:8px 10px;font-weight:700">Total général</td>
        ${Object.keys(TYPES).map(type => `<td style="padding:8px 10px;font-weight:700;text-align:right">${fmt(totalParType[type] || 0)}</td>`).join('')}
        <td style="padding:8px 10px;text-align:right">${transactions.length}</td>
        <td style="padding:8px 10px;font-weight:800;color:#00d4aa;text-align:right">${fmt(totalGlobal)}</td>
      </tr></tfoot>
    </table>`;
  }

  const html = `<div class="page">
  ${ENTETE_DOC('Rapport Mon Compte', titreFiltre, centreEntete)}
  <div class="section">
    <div class="resume-grid" style="grid-template-columns:repeat(4,1fr)">
      <div class="resume-card"><div class="montant montant-vert">${fmt(totalGlobal)}</div><div class="lib">Total</div></div>
      ${Object.entries(totalParType).map(([type, val]) =>
        `<div class="resume-card"><div class="montant" style="color:${COLORS[type]||'#374151'}">${fmt(val)}</div><div class="lib">${TYPES[type]||type}</div></div>`
      ).join('')}
    </div>
  </div>
  <div class="section">
    <div class="section-titre">${groupement === 'jour' ? 'Détail journalier' : groupement === 'semaine' ? 'Résumé hebdomadaire' : 'Résumé mensuel'} (${transactions.length} entrée(s))</div>
    ${tableau}
  </div>
  <div class="pied">GesTrack · ${new Date().toLocaleDateString('fr-FR')}</div>
  ${BTNS}
</div>`;

  imprimerDocument(
    html,
    `Mon Compte — ${titreFiltre}`,
    `rapport mon compte ${titreFiltre.toLowerCase()} du ${aujourdhui()}`,
  );
};


// ──────────────────────────────────────────────
// Export liste clients (Paramètres)
// ──────────────────────────────────────────────
export const imprimerListeClients = (clients) => {
  clients = echapperProfond(clients); // textes échappés (voir echapperProfond)
  const total = clients.reduce((s, c) => s + (c.totalDette || 0), 0);
  const lignes = clients.map(c => `
    <tr>
      <td><strong>${c.prenom} ${c.nom}</strong>${c.surnom ? `<br><em style="color:#9ca3af;font-size:11px">${c.surnom}</em>` : ''}</td>
      <td>${c.profession || '—'}</td>
      <td>${c.telephone || '—'}${c.telephoneWhatsapp ? `<br><span style="color:#25d366;font-size:11px">WA: ${c.telephoneWhatsapp}</span>` : ''}</td>
      <td class="${c.totalDette > 0 ? 'montant-rouge' : 'montant-vert'}" style="text-align:right">${fmt(c.totalDette || 0)}</td>
    </tr>`).join('');

  const html = `<div class="page">
  ${ENTETE_DOC('Liste des Clients', `${clients.length} client(s) sélectionné(s)`)}
  <div class="section">
    <div class="resume-grid" style="grid-template-columns:1fr 1fr">
      <div class="resume-card"><div class="montant" style="color:#374151">${clients.length}</div><div class="lib">Clients</div></div>
      <div class="resume-card"><div class="montant montant-rouge">${fmt(total)}</div><div class="lib">Total dû global</div></div>
    </div>
  </div>
  <div class="section">
    <div class="section-titre">Clients</div>
    <table>
      <thead><tr><th>Nom</th><th>Profession</th><th>Contact</th><th style="text-align:right">Total dû</th></tr></thead>
      <tbody>${lignes}</tbody>
      <tfoot><tr style="background:#0f2027;color:#fff"><td colspan="3" style="padding:8px 10px;font-weight:700">Total général</td>
        <td style="padding:8px 10px;font-weight:800;color:#00d4aa;text-align:right">${fmt(total)}</td></tr></tfoot>
    </table>
  </div>
  <div class="pied">GesTrack · ${new Date().toLocaleDateString('fr-FR')}</div>
  ${BTNS}
</div>`;

  imprimerDocument(
    html,
    `Liste Clients — ${new Date().toLocaleDateString('fr-FR')}`,
    `liste clients du ${aujourdhui()}`,
  );
};


// ──────────────────────────────────────────────
// Export liste produits (Paramètres)
// ──────────────────────────────────────────────
// avecPrixAchat : colonne « Prix achat » (seulement après le code de l'application — le code
// lui-même n'apparaît jamais sur le document)
export const imprimerListeProduits = (produits, { avecPrixAchat = false, fenetre = null } = {}) => {
  produits = echapperProfond(produits); // textes échappés (voir echapperProfond)
  const nbColonnes = avecPrixAchat ? 4 : 3;
  // Regrouper d'abord par source (Boutique / Magasin) pour ne jamais mélanger les deux
  // stocks dans une même liste — facilite la lecture et les révisions d'inventaire.
  const parSource = { Boutique: [], Magasin: [] };
  produits.forEach(p => { (parSource[p._source] || (parSource[p._source] = [])).push(p); });

  const nbCategories = new Set(produits.map(p => p.categorie || 'Sans catégorie')).size;

  const tableauSource = (items) => {
    const parCategorie = {};
    items.forEach(p => {
      const cat = p.categorie || 'Sans catégorie';
      if (!parCategorie[cat]) parCategorie[cat] = [];
      parCategorie[cat].push(p);
    });
    const sections = Object.entries(parCategorie).sort(([a], [b]) => a.localeCompare(b, 'fr')).map(([cat, prods]) => `
      <tr style="background:#e8f5f3">
        <td colspan="${nbColonnes}" style="font-weight:700;padding:8px 10px;color:#00a881">${cat} (${prods.length})</td>
      </tr>
      ${prods.map(p => {
        const stock = p.stockAffiche || `${p.quantiteStock ?? 0} ${p.unitePrincipale || 'ps'}`;
        return `<tr>
          <td><strong>${p.nom}</strong></td>
          <td class="montant-vert" style="text-align:right">${fmt(p.prixVente)}</td>
          ${avecPrixAchat ? `<td style="text-align:right;color:#6366f1">${p.prixAchat ? fmt(p.prixAchat) : '—'}</td>` : ''}
          <td style="text-align:right"><span class="${(p.stockEnPieces??0) <= 5 ? 'montant-rouge' : 'montant-vert'}">${stock}</span></td>
        </tr>`;
      }).join('')}`).join('');

    return `<table>
      <thead><tr><th>Produit</th><th style="text-align:right">Prix vente</th>${avecPrixAchat ? '<th style="text-align:right">Prix achat</th>' : ''}<th style="text-align:right">Stock</th></tr></thead>
      <tbody>${sections}</tbody>
    </table>`;
  };

  // Chaque source après la première démarre sur une nouvelle page A4 (Magasin après Boutique,
  // puis chaque dépôt « Magasin — <nom> » quand le compte en a plusieurs).
  // break-before est respecté par html2pdf (mode 'css') et par l'impression navigateur.
  const ordreSource = (src) => (src === 'Boutique' ? 0 : src === 'Magasin' ? 1 : 2);
  const sectionsSources = Object.keys(parSource)
    .filter(src => parSource[src]?.length > 0)
    .sort((a, b) => ordreSource(a) - ordreSource(b) || a.localeCompare(b, 'fr'))
    .map((src, idx) => `
      <div class="section"${idx > 0 ? ' style="break-before:page;page-break-before:always"' : ''}>
        <div class="section-titre">${src} — ${parSource[src].length} produit(s)</div>
        ${tableauSource(parSource[src])}
      </div>
    `).join('');

  const html = `<div class="page">
  ${ENTETE_DOC('Liste des Produits', `${produits.length} produit(s) — ${nbCategories} catégorie(s)`)}
  ${sectionsSources}
  <div class="pied">GesTrack · ${new Date().toLocaleDateString('fr-FR')}</div>
  ${BTNS}
</div>`;

  imprimerDocument(
    html,
    `Liste Produits — ${new Date().toLocaleDateString('fr-FR')}`,
    `liste produits du ${aujourdhui()}`,
    fenetre,
  );
};

// ──────────────────────────────────────────────
// Rapport d'inventaire
// ──────────────────────────────────────────────
// infos : { nom, lieu, statut, createdAt, valideAt }
// lignes : [{ nom, categorie, attendu, compte, ecart, statut }] — quantités déjà écrites dans
//          les unités du produit (ex. « 3 dz 1 ps ») ; statut : conforme | manquant | surplus | ignore
// totaux : { total, faits, conformes, manquants, surplus, ignores }
// valeurs (optionnel, code de l'application saisi) : { valeurPertes, valeurSurplus }
export const imprimerRapportInventaire = (infos, lignes, totaux, valeurs = null) => {
  infos = echapperProfond(infos); lignes = echapperProfond(lignes); // textes échappés (voir echapperProfond)
  const COULEURS = { conforme: '#15803d', manquant: '#c2410c', surplus: '#1d4ed8', ignore: '#64748b' };
  const LIBELLES = { conforme: 'Conforme', manquant: 'Manquant', surplus: 'En trop', ignore: 'Ignoré' };
  const ecarts = lignes.filter(l => l.statut === 'manquant' || l.statut === 'surplus');
  const autres = lignes.filter(l => !(l.statut === 'manquant' || l.statut === 'surplus'));
  const ligneHtml = (l) => `<tr>
      <td><strong>${l.nom}</strong>${l.categorie ? `<br><span style="color:#94a3b8;font-size:10px">${l.categorie}</span>` : ''}</td>
      <td style="text-align:right">${l.attendu}</td>
      <td style="text-align:right">${l.compte}</td>
      <td style="text-align:right;font-weight:700;color:${COULEURS[l.statut]}">${l.statut === 'conforme' ? '—' : l.ecart}</td>
      <td style="color:${COULEURS[l.statut]}">${LIBELLES[l.statut]}</td>
      <td style="color:#6b7280">${l.par || '—'}</td>
    </tr>`;
  const tableau = (items) => `<table>
      <thead><tr><th>Produit</th><th style="text-align:right">Attendu</th><th style="text-align:right">Compté</th><th style="text-align:right">Écart</th><th>Statut</th><th>Compté par</th></tr></thead>
      <tbody>${items.map(ligneHtml).join('')}</tbody>
    </table>`;
  const carte = (libelle, valeur, couleur) => `<div class="resume-card" style="flex:1;border:1px solid #e5e7eb;border-radius:8px;padding:8px 10px">
      <div style="font-size:10px;color:#6b7280">${libelle}</div>
      <div style="font-size:16px;font-weight:800;color:${couleur}">${valeur}</div>
    </div>`;
  const dateDoc = (iso) => (iso ? new Date(iso).toLocaleDateString('fr-FR') : '');

  const html = `<div class="page">
  ${ENTETE_DOC(infos.nom, `${infos.lieu} · ${infos.statut === 'valide' ? `validé le ${dateDoc(infos.valideAt)}` : 'en cours'} · lancé le ${dateDoc(infos.createdAt)}`)}
  <div class="section" style="display:flex;gap:8px">
    ${carte('Comptés', `${totaux.faits} / ${totaux.total}`, '#0f2027')}
    ${carte('Conformes', totaux.conformes, '#15803d')}
    ${carte('Manquants', totaux.manquants, '#c2410c')}
    ${carte('En trop', totaux.surplus, '#1d4ed8')}
  </div>
  ${valeurs ? `<div class="section" style="display:flex;gap:8px">
    ${carte('Valeur des pertes (prix d’achat)', fmt(valeurs.valeurPertes || 0), '#c2410c')}
    ${carte('Valeur en trop (prix d’achat)', fmt(valeurs.valeurSurplus || 0), '#1d4ed8')}
  </div>` : ''}
  <div class="section">
    <div class="section-titre">Écarts — ${ecarts.length} produit(s)</div>
    ${ecarts.length ? tableau(ecarts) : '<p style="color:#6b7280">Aucun écart : le stock compté correspond au stock enregistré.</p>'}
  </div>
  ${autres.length ? `<div class="section">
    <div class="section-titre">Autres produits comptés — ${autres.length}</div>
    ${tableau(autres)}
  </div>` : ''}
  <div class="pied">GesTrack · ${new Date().toLocaleDateString('fr-FR')}</div>
  ${BTNS}
</div>`;

  imprimerDocument(html, `${infos.nom}`, `rapport d'inventaire du ${aujourdhui()}`);
};

// ──────────────────────────────────────────────
// Étiquettes QR des produits (à coller sur les rayons, scannées pendant l'inventaire)
// ──────────────────────────────────────────────
// etiquettes : [{ nom, categorie, qr }] — qr : image du code (data:image/png…). Pas de prix : il
// change avec les promotions, l'étiquette collée resterait fausse.
export const imprimerEtiquettesQR = (lieu, etiquettes) => {
  const qrs = etiquettes.map(e => e.qr); // images générées par l'appli, pas du texte saisi
  etiquettes = echapperProfond(etiquettes); lieu = echapperProfond(lieu);
  const cases = etiquettes.map((e, i) => `
    <div style="border:1px dashed #cbd5e1;border-radius:8px;padding:8px;display:flex;gap:8px;align-items:center;min-width:0">
      <img src="${qrs[i]}" alt="" style="width:78px;height:78px;flex-shrink:0">
      <div style="min-width:0">
        <div style="font-weight:700;font-size:11px;line-height:1.25">${e.nom}</div>
        ${e.categorie ? `<div style="font-size:9px;color:#6b7280">${e.categorie}</div>` : ''}
      </div>
    </div>`);
  // Rangées de 3 étiquettes, chacune insécable : le PDF téléchargé (html2pdf) repousse une
  // rangée entière sur la page suivante au lieu de couper des étiquettes entre deux pages
  // (avec une seule grille, html2pdf coupait les étiquettes — vérifié en générant le PDF).
  let rangees = '';
  for (let i = 0; i < cases.length; i += 3) {
    rangees += `<div class="insecable" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:8px">${cases.slice(i, i + 3).join('')}</div>`;
  }
  const html = `<div class="page">
  ${ENTETE_DOC(`Étiquettes QR — ${lieu}`, `${etiquettes.length} produit(s) · à découper et coller sur les rayons`)}
  ${rangees}
  <div class="pied">GesTrack · ${new Date().toLocaleDateString('fr-FR')}</div>
  ${BTNS}
</div>`;
  imprimerDocument(html, `Étiquettes QR — ${lieu}`, `étiquettes QR du ${aujourdhui()}`);
};
