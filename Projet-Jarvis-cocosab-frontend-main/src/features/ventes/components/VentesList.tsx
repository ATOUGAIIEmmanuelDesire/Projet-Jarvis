import type { Vente } from "../types/vente.types";

export function VentesList({ ventes }: { ventes: Vente[] }) {
  return (
    <div className="bg-white p-6 rounded-xl border border-slate-200">
      {ventes.length === 0 ? (
        <p className="text-sm text-slate-500">Aucune vente enregistrée.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {ventes.map((v) => (
            <li key={v.id} className="py-3 flex justify-between text-sm">
              <span>{v.clientNom}</span>
              <span className="font-medium">{v.montantTotal} FCFA</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
