import { StockTable } from "../components/StockTable";

export function StocksPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-slate-900">Gestion des Stocks</h1>
      <StockTable produits={[]} />
    </div>
  );
}
