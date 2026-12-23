import { Outlet } from "react-router-dom";

export function AuthLayout() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
      <div className="w-full max-w-md bg-white rounded-xl shadow-md p-8">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold text-slate-900">JARVIS</h1>
          <p className="text-sm text-slate-500">COCOSAB SARL</p>
        </div>
        <Outlet />
      </div>
    </div>
  );
}
