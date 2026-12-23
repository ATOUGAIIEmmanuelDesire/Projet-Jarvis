import { z } from "zod";
import { permissionOverrides, permissionOverridesInput } from "./permissions.js";

/** Profils internes. Un gérant ou un vendeur peut aussi effectuer les livraisons. */
export const role = z.enum(["admin", "gerant", "vendeur", "comptabilite", "livreur"]);
export type CurrentRole = z.infer<typeof role>;
/** Valeurs legacy conservées uniquement pour les tests et les données avant migration. */
export type Role = CurrentRole | "caissier" | "pdg";

export const roles = z.array(role).min(1);
export const accountRoles = z.array(role).length(1);

export const loginInput = z.object({
  username: z.string().trim().min(2).max(64),
  password: z.string().min(8).max(200),
  trustedDeviceToken: z.string().min(32).max(200).optional(),
});
export type LoginInput = z.infer<typeof loginInput>;

export const mfaLoginInput = z.object({
  challengeToken: z.string().min(32).max(200),
  code: z.string().regex(/^\d{6}$/),
  rememberDevice: z.boolean().default(false),
  deviceLabel: z.string().trim().max(100).default("Appareil JARVIS"),
});
export type MfaLoginInput = z.infer<typeof mfaLoginInput>;

export const mfaSetupInput = z.object({ password: z.string().min(8).max(200) });
export const mfaCodeInput = z.object({ code: z.string().regex(/^\d{6}$/) });
export const mfaDisableInput = z.object({
  password: z.string().min(8).max(200),
  code: z.string().regex(/^\d{6}$/),
});

export const sessionUser = z.object({
  id: z.uuid(),
  username: z.string(),
  displayName: z.string(),
  roles,
  /** Profil actuellement actif (bascule de profil sans reconnexion). */
  activeRole: role,
  permissions: permissionOverrides.optional(),
});
export type SessionUser = z.infer<typeof sessionUser>;

export function hasAnyRole(userRoles: readonly Role[], allowed: readonly Role[]): boolean {
  return userRoles.some((r) => allowed.includes(r));
}

/** Compte tel que l'administrateur le gère : jamais de mot de passe en lecture. */
export const userAccount = z.object({
  id: z.uuid(),
  username: z.string(),
  displayName: z.string(),
  roles: z.array(role),
  active: z.boolean(),
  permissions: permissionOverrides,
});
export type UserAccount = z.infer<typeof userAccount>;
export const userAccounts = z.array(userAccount);

export const updateUserInput = z
  .object({
    active: z.boolean().optional(),
    roles: accountRoles.optional(),
    password: z.string().min(8).max(200).optional(),
    permissions: permissionOverridesInput.optional(),
  })
  .refine((u) => Object.values(u).some((v) => v !== undefined), { message: "Au moins un champ à modifier" });
export type UpdateUserInput = z.infer<typeof updateUserInput>;
