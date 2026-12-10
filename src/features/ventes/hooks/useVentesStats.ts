import { Vente } from "../types/vente.types";

export function useVentesStats(ventes: Vente[] = []) {
  const total = ventes
    .filter((v) => v.statut === "PAYEE")
    .reduce((acc, v) => acc + v.montantTotal, 0);
  return { total };
}
