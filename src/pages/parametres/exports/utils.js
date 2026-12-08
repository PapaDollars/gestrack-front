// Filtrage des produits à exporter
import { passeFiltreStock } from '@/services/unites';
import { dansCategorie } from '@/utils/soldes';

// Source d'un produit : 'tous' | 'boutique' | 'magasin' (tous les dépôts)
//   | 'depot:principal' | 'depot:<id>' (un seul dépôt du magasin, quand le compte en a plusieurs)
export const DEPOT_PRINCIPAL = 'principal';
export const cleDepot = (p) => `depot:${p.depotId || DEPOT_PRINCIPAL}`;

const dansSource = (p, source) => {
  if (source === 'boutique') return p._source === 'Boutique';
  if (source === 'magasin') return p._source === 'Magasin';
  if (source?.startsWith('depot:')) return p._source === 'Magasin' && cleDepot(p) === source;
  return true;
};

export const filtrerParSource = (produits, source) => (produits || []).filter(p => dansSource(p, source));

// Produits correspondant à une source + un filtre stock + une catégorie (y compris les
// catégories « Soldes » et « Vente Flash », voir utils/soldes.js)
export const filtrerProduitsExport = (produits, source, stock, categorie) => filtrerParSource(produits, source)
  .filter(p => passeFiltreStock(p, stock) && (!categorie || dansCategorie(p, categorie)));
