export interface Vente {
  id: string;
  date: string;
  clientNom: string;
  montantTotal: number;
  statut: "PAYEE" | "EN_ATTENTE" | "ANNULEE";
}
