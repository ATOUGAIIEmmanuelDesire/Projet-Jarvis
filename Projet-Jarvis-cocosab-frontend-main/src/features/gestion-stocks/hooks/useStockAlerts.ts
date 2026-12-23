import type { Produit } from "../types/stock.types";

export function useStockAlerts(produits: Produit[] = []) {
  return produits.filter((p) => p.quantite <= p.seuilAlerte);
}
