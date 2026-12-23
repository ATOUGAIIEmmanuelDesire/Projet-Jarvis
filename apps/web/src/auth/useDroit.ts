import { hasPermission, type Permission } from "@jarvis/shared";
import { useSession } from "./SessionProvider.js";

/** Aligne les actions visibles sur les vérifications effectuées par l'API. */
export function useDroit(permission: Permission): boolean {
  const { session } = useSession();
  return hasPermission(session?.profilActif ?? "livreur", permission, session?.permissions);
}
