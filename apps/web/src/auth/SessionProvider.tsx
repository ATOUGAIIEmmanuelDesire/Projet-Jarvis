import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  ApiError,
  api,
  EVENEMENT_SESSION,
  garderJeton,
  type LoginInput,
  newIdempotencyKey,
  oublierJeton,
  type Session,
} from "../api/index.js";
import type { Profil } from "../nav/volets.js";

export type Mode = "gestion" | "livreur";

interface SessionState {
  session: Session | null;
  loading: boolean;
  mode: Mode;
  /** Profils effectifs : un compte livreur reste limité à ses livraisons. */
  profilsActifs: Profil[];
  login: (input: LoginInput) => Promise<string | null>;
  completeMfaLogin: (challengeToken: string, code: string, rememberDevice: boolean) => Promise<void>;
  logout: (expiree?: boolean) => Promise<void>;
}

const SessionContext = createContext<SessionState | null>(null);
const INACTIVITE_MS = 30 * 60 * 1000;
const CLE = "jarvis.session";
/** Posé quand la session se ferme toute seule (inactivité, jeton refusé) : la connexion l'explique. */
export const CLE_EXPIREE = "jarvis.expiree";

function lire(): Session | null {
  try {
    const brute = JSON.parse(localStorage.getItem(CLE) ?? "null") as Session | null;
    // Les sessions enregistrées avant les cinq profils gardent « pdg » ou « caissier » : on les traduit.
    if (!brute) return null;
    const traduit = (p: Profil): Profil => (p === "pdg" ? "admin" : p === "caissier" ? "gerant" : p);
    return { ...brute, profils: brute.profils.map(traduit), profilActif: traduit(brute.profilActif) };
  } catch {
    return null;
  }
}

export function SessionProvider({ children, initial }: { children: ReactNode; initial?: Session | null }) {
  // La session est gardée sur l'appareil pour rester ouverte hors ligne ; l'API la revalide au retour du réseau.
  const [session, setSession] = useState<Session | null>(initial === undefined ? lire() : initial);
  const [loading, setLoading] = useState(initial === undefined);

  useEffect(() => {
    if (initial !== undefined) return;
    api
      .me()
      .then((s) => {
        setSession(s);
        localStorage.setItem(CLE, JSON.stringify(s));
      })
      .catch((e: unknown) => {
        if (e instanceof ApiError && e.status === 401) {
          // Une première visite reçoit aussi un refus : rien n'a expiré pour qui n'était pas connecté.
          if (lire()) sessionStorage.setItem(CLE_EXPIREE, "1");
          setSession(null);
          oublierJeton();
          localStorage.removeItem(CLE);
        }
      })
      .finally(() => setLoading(false));
  }, [initial]);

  const logout = useCallback(async (expiree = false) => {
    if (expiree) sessionStorage.setItem(CLE_EXPIREE, "1");
    setSession(null);
    localStorage.removeItem(CLE);
    await api.logout(newIdempotencyKey()).catch(() => null);
    oublierJeton();
  }, []);

  // Jeton refusé par le serveur (expiré ou révoqué) : retour à la connexion, les saisies en attente restent.
  useEffect(() => {
    const expirer = () => void logout(true);
    window.addEventListener(EVENEMENT_SESSION, expirer);
    return () => window.removeEventListener(EVENEMENT_SESSION, expirer);
  }, [logout]);

  // Déconnexion automatique après 30 minutes sans action.
  useEffect(() => {
    if (!session) return;
    let timer = window.setTimeout(() => void logout(true), INACTIVITE_MS);
    const reset = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void logout(true), INACTIVITE_MS);
    };
    const events = ["pointerdown", "keydown"] as const;
    for (const e of events) window.addEventListener(e, reset);
    return () => {
      window.clearTimeout(timer);
      for (const e of events) window.removeEventListener(e, reset);
    };
  }, [session, logout]);

  const login = useCallback(async (input: LoginInput): Promise<string | null> => {
    const result = await api.login(input, newIdempotencyKey());
    if (result.mfaRequired) return result.challengeToken;
    garderJeton(result.token);
    localStorage.setItem(CLE, JSON.stringify(result.session));
    setSession(result.session);
    return null;
  }, []);

  const completeMfaLogin = useCallback(
    async (challengeToken: string, code: string, rememberDevice: boolean) => {
      const result = await api.completeMfaLogin(challengeToken, code, rememberDevice, newIdempotencyKey());
      garderJeton(result.token);
      localStorage.setItem(CLE, JSON.stringify(result.session));
      setSession(result.session);
    },
    [],
  );

  const value = useMemo<SessionState>(() => {
    const seulLivreur = session?.profils.length === 1 && session.profils[0] === "livreur";
    const effectif: Mode = seulLivreur ? "livreur" : "gestion";
    const profilsVisibles: Profil[] =
      effectif === "livreur"
        ? ["livreur"]
        : session?.profilActif === "comptabilite"
          ? ["comptabilite"]
          : (session?.profils ?? []);
    return {
      session,
      loading,
      mode: effectif,
      profilsActifs: profilsVisibles,
      login,
      completeMfaLogin,
      logout,
    };
  }, [session, loading, login, completeMfaLogin, logout]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionState {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession doit être utilisé dans <SessionProvider>");
  return ctx;
}
