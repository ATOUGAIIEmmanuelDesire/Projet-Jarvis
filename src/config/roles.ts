export type UserRole = "PROPRIETAIRE" | "GERANT" | "EMPLOYE";

export const ROLES_LABELS: Record<UserRole, string> = {
  PROPRIETAIRE: "Propriétaire",
  GERANT: "Gérant",
  EMPLOYE: "Employé",
};
