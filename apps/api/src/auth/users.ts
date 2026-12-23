import { hashPassword, schema } from "@jarvis/db";
import {
  permission as permissionSchema,
  type Role,
  role as roleSchema,
  type UpdateUserInput,
  type UserAccount,
} from "@jarvis/shared";
import { asc, eq, inArray } from "drizzle-orm";
import { recordAudit } from "../audit/service.js";
import { requireRow } from "../db-errors.js";
import { AppError, type Deps } from "../http.js";

const { users, userRoles, userPermissions, sessions } = schema;

async function accounts(deps: Deps, userIds?: string[]): Promise<UserAccount[]> {
  const rows = await deps.db
    .select()
    .from(users)
    .where(userIds ? inArray(users.id, userIds) : undefined)
    .orderBy(asc(users.username));
  const roles = await deps.db.select().from(userRoles);
  const permissions = await deps.db.select().from(userPermissions);
  return rows.map((u) => ({
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    roles: roles.filter((r) => r.userId === u.id).map((r) => roleSchema.parse(r.role)),
    permissions: Object.fromEntries(
      permissions
        .filter((p) => p.userId === u.id)
        .map((p) => [permissionSchema.parse(p.permission), p.enabled]),
    ),
    active: u.active,
  }));
}

export const listUsers = (deps: Deps) => accounts(deps);

/**
 * Activation, profils et mot de passe d'un compte, par l'administrateur. Tout changement ferme les sessions du
 * compte. L'administrateur ne peut ni se désactiver ni se retirer son propre profil : il resterait toujours un
 * administrateur.
 */
export async function updateUser(
  deps: Deps,
  actorId: string,
  userId: string,
  input: UpdateUserInput,
): Promise<UserAccount> {
  requireRow(await deps.db.select().from(users).where(eq(users.id, userId)), "Compte introuvable");
  const roles: Role[] | undefined = input.roles
    ? [...new Set(input.roles)].filter((role) => role !== "livreur" || !input.roles?.includes("gerant"))
    : undefined;
  if (userId === actorId && (input.active === false || (roles && !roles.includes("admin")))) {
    throw new AppError(409, "conflict", "Vous ne pouvez pas désactiver ou rétrograder votre propre compte");
  }
  const passwordHash = input.password ? await hashPassword(input.password) : undefined;
  if (input.permissions && (input.permissions["user.manage"] || input.permissions["job.manage"])) {
    throw new AppError(403, "forbidden", "L'administration reste réservée à l'administrateur");
  }
  if (input.permissions && Object.keys(input.permissions).length > 0) {
    const effectiveRoles =
      roles ??
      (await deps.db.select().from(userRoles).where(eq(userRoles.userId, userId))).map((r) => r.role);
    if (!effectiveRoles.some((r) => r === "gerant" || r === "vendeur")) {
      throw new AppError(
        422,
        "invalid_request",
        "Les droits personnalisés sont réservés au gérant et au vendeur",
      );
    }
  }
  await deps.db.transaction(async (tx) => {
    const changes = {
      ...(input.active !== undefined ? { active: input.active } : {}),
      ...(passwordHash ? { passwordHash } : {}),
    };
    if (Object.keys(changes).length > 0) await tx.update(users).set(changes).where(eq(users.id, userId));
    if (roles) {
      await tx.delete(userRoles).where(eq(userRoles.userId, userId));
      await tx.insert(userRoles).values(roles.map((role) => ({ userId, role })));
    }
    if (roles && !roles.some((r) => r === "gerant" || r === "vendeur")) {
      await tx.delete(userPermissions).where(eq(userPermissions.userId, userId));
    } else if (input.permissions) {
      await tx.delete(userPermissions).where(eq(userPermissions.userId, userId));
      if (Object.keys(input.permissions).length > 0) {
        await tx.insert(userPermissions).values(
          Object.entries(input.permissions).map(([permission, enabled]) => ({
            userId,
            permission,
            enabled,
          })),
        );
      }
    }
    await tx.delete(sessions).where(eq(sessions.userId, userId));
    await recordAudit(tx, {
      action: "user.update",
      entity: "user",
      entityId: userId,
      actorId,
      // Le mot de passe n'est jamais écrit dans le journal.
      details: { active: input.active, roles, passwordChanged: Boolean(input.password) },
    });
  });
  const [account] = await accounts(deps, [userId]);
  return requireRow(account ? [account] : [], "Compte introuvable");
}
