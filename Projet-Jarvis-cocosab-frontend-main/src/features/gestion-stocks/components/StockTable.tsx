import type { Produit } from "../types/stock.types";

export function StockTable({ produits }: { produits: Produit[] }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-50 border-b border-slate-200">
          <tr>
            <th className="px-4 py-3 font-medium">Référence</th>
            <th className="px-4 py-3 font-medium">Désignation</th>
            <th className="px-4 py-3 font-medium">Quantité</th>
            <th className="px-4 py-3 font-medium">Prix Unitaire</th>
          </tr>
        </thead>
        <tbody>
          {produits.length === 0 ? (
            <tr>
              <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                Aucun produit enregistré.
              </td>
            </tr>
          ) : (
            produits.map((p) => (
              <tr key={p.id} className="border-b border-slate-100">
                <td className="px-4 py-3">{p.reference}</td>
                <td className="px-4 py-3">{p.designation}</td>
                <td className="px-4 py-3">{p.quantite}</td>
                <td className="px-4 py-3">{p.prixUnitaire} FCFA</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
