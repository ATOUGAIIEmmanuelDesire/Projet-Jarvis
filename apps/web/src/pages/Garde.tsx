import type { ReactNode } from "react";
import { useLocation } from "react-router";
import { useSession } from "../auth/SessionProvider.js";
import { rubriquesPour, VOLETS, voletsPour } from "../nav/volets.js";
import { Forbidden } from "./Errors.js";

/** N'affiche l'écran que si le profil actif voit le volet. */
export function Garde({
  volet,
  rubrique,
  children,
}: {
  volet: string;
  rubrique?: string;
  children: ReactNode;
}) {
  const { session, profilsActifs } = useSession();
  const { pathname } = useLocation();
  const page = rubrique ?? pathname.split("/")[2];
  const v = VOLETS.find((x) => x.id === volet);
  const autorisee =
    v &&
    voletsPour(profilsActifs, session?.permissions).includes(v) &&
    rubriquesPour(v, profilsActifs, session?.permissions).some((r) => r.id === page);
  return autorisee ? children : <Forbidden />;
}
