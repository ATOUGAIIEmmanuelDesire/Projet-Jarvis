import { Link, Outlet } from "react-router-dom";

export function DashboardLayout() {
  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Sidebar */}
      <aside className="w-64 bg-slate-900 text-white flex flex-col">
        <div className="p-6 border-b border-slate-800">
          <h2 className="text-xl font-bold tracking-tight">JARVIS</h2>
          <span className="text-xs text-slate-400">COCOSAB SARL</span>
        </div>
        <nav className="flex-1 p-4 space-y-2">
          <Link to="/dashboard" className="block px-4 py-2 rounded-lg hover:bg-slate-800">
            Tableau de bord
          </Link>
          <Link to="/stocks" className="block px-4 py-2 rounded-lg hover:bg-slate-800">
            Gestion des stocks
          </Link>
          <Link to="/ventes" className="block px-4 py-2 rounded-lg hover:bg-slate-800">
            Ventes & Facturation
          </Link>
        </nav>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between">
          <span className="font-medium text-slate-700">Espace de gestion</span>
        </header>
        <main className="flex-1 p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
