export function DashboardPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Tableau de bord — JARVIS</h1>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-6 rounded-xl border border-slate-200">
          <p className="text-sm text-slate-500">Chiffre d'affaires</p>
          <p className="text-2xl font-bold mt-1">-- FCFA</p>
        </div>
        <div className="bg-white p-6 rounded-xl border border-slate-200">
          <p className="text-sm text-slate-500">Alertes Stock</p>
          <p className="text-2xl font-bold mt-1">--</p>
        </div>
        <div className="bg-white p-6 rounded-xl border border-slate-200">
          <p className="text-sm text-slate-500">Commandes en cours</p>
          <p className="text-2xl font-bold mt-1">--</p>
        </div>
      </div>
    </div>
  );
}
