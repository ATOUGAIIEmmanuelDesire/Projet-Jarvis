import { Navigate, Outlet } from "react-router-dom";
import { useAuthStore } from "@/app/store";
import type { UserRole } from "@/config/roles";

interface ProtectedRouteProps {
  allowedRoles: UserRole[];
}

export function ProtectedRoute({ allowedRoles }: ProtectedRouteProps) {
  const { user, token } = useAuthStore();

  // Pour le développement initial sans backend actif, décommenter si besoin
  // return <Outlet />;

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  if (user && !allowedRoles.includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}
