import { VentesList } from "../components/VentesList";

export function VentesPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-slate-900">Ventes & Facturation</h1>
      <VentesList ventes={[]} />
    </div>
  );
}
