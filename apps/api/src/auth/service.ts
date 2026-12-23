import { createHash, randomBytes } from "node:crypto";
import { hashPassword, schema, verifyPassword } from "@jarvis/db";
import {
  type CurrentRole,
  type PermissionOverrides,
  permission as permissionSchema,
  type Role,
  role as roleSchema,
  type SessionUser,
} from "@jarvis/shared";
import { and, eq, gt, lt } from "drizzle-orm";
import { AppError, type Deps } from "../http.js";
import {
  decryptTotpSecret,
  encryptTotpSecret,
  newTotpSecret,
  totpProvisioningUri,
  verifyTotp,
} from "./mfa-crypto.js";

const { users, userRoles, userPermissions, sessions, userMfa, mfaChallenges, trustedDevices } = schema;
const MAX_LOGIN_FAILURES = 5;
const LOGIN_LOCK_MINUTES = 15;
const MFA_CHALLENGE_MINUTES = 5;
const TRUSTED_DEVICE_DAYS = 30;
const MAX_MFA_ATTEMPTS = 5;

/** Ordre de préférence du profil actif à la connexion. */
const ROLE_PRIORITY: readonly Role[] = ["admin", "gerant", "vendeur", "comptabilite", "livreur"];

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function defaultActiveRole(roles: readonly Role[]): CurrentRole {
  const found = ROLE_PRIORITY.find((r) => roles.includes(r)) as CurrentRole | undefined;
  if (!found) throw new AppError(403, "forbidden", "Aucun profil sur ce compte");
  return found;
}

/** Une session est valide tant que l'inactivité n'a pas dépassé la durée autorisée. */
export function isExpired(expiresAt: Date, now: Date): boolean {
  return expiresAt.getTime() <= now.getTime();
}

export function nextExpiry(now: Date, idleMinutes: number): Date {
  return new Date(now.getTime() + idleMinutes * 60_000);
}

// Hachage factice : même durée de calcul que pour un vrai compte, pour ne pas révéler les noms valides.
const DUMMY_HASH_PROMISE = hashPassword("mot-de-passe-factice");

async function rolesOf(deps: Deps, userId: string): Promise<CurrentRole[]> {
  const rows = await deps.db
    .select({ role: userRoles.role })
    .from(userRoles)
    .where(eq(userRoles.userId, userId));
  return rows.map((r) => roleSchema.parse(r.role));
}

async function permissionsOf(deps: Deps, userId: string): Promise<PermissionOverrides> {
  const rows = await deps.db
    .select({ permission: userPermissions.permission, enabled: userPermissions.enabled })
    .from(userPermissions)
    .where(eq(userPermissions.userId, userId));
  return Object.fromEntries(
    rows
      .filter((row) => permissionSchema.safeParse(row.permission).success)
      .map((row) => [row.permission, row.enabled]),
  ) as PermissionOverrides;
}

async function openSession(
  deps: Deps,
  user: typeof users.$inferSelect,
  roles: CurrentRole[],
  permissions: PermissionOverrides,
) {
  const activeRole = defaultActiveRole(roles);
  const token = randomBytes(32).toString("base64url");
  const now = deps.now();
  await deps.db.insert(sessions).values({
    tokenHash: hashToken(token),
    userId: user.id,
    activeRole,
    createdAt: now,
    lastSeenAt: now,
    expiresAt: nextExpiry(now, deps.sessionIdleMinutes),
  });
  const sessionUser: SessionUser = {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    roles,
    permissions,
    activeRole,
  };
  return { token, user: sessionUser };
}

function invalidLogin(): never {
  throw new AppError(401, "unauthorized", "Identifiants invalides");
}

export async function login(deps: Deps, username: string, password: string, trustedToken?: string) {
  const now = deps.now();
  const outcome = await deps.db.transaction(async (tx) => {
    const [user] = await tx
      .select()
      .from(users)
      .where(eq(users.username, username.trim()))
      .limit(1)
      .for("update");
    const validPassword = await verifyPassword(password, user?.passwordHash ?? (await DUMMY_HASH_PROMISE));
    if (!user?.active || !validPassword || (user.lockedUntil && user.lockedUntil > now)) {
      if (user?.active && (!user.lockedUntil || user.lockedUntil <= now)) {
        const attempts = (user.lockedUntil ? 0 : user.failedLoginAttempts) + 1;
        await tx
          .update(users)
          .set({
            failedLoginAttempts: Math.min(attempts, MAX_LOGIN_FAILURES),
            lockedUntil:
              attempts >= MAX_LOGIN_FAILURES ? new Date(now.getTime() + LOGIN_LOCK_MINUTES * 60_000) : null,
          })
          .where(eq(users.id, user.id));
      }
      return { kind: "failure" as const };
    }

    await tx.update(users).set({ failedLoginAttempts: 0, lockedUntil: null }).where(eq(users.id, user.id));
    const assignedRoles = await tx
      .select({ role: userRoles.role })
      .from(userRoles)
      .where(eq(userRoles.userId, user.id));
    const roles = assignedRoles.map((r) => roleSchema.parse(r.role));
    const [mfa] = await tx.select().from(userMfa).where(eq(userMfa.userId, user.id));
    if (!roles.includes("admin") || !mfa?.enabledAt || !mfa.secretEncrypted) {
      return { kind: "session" as const, user, roles };
    }

    if (trustedToken) {
      const [device] = await tx
        .select()
        .from(trustedDevices)
        .where(
          and(
            eq(trustedDevices.userId, user.id),
            eq(trustedDevices.tokenHash, hashToken(trustedToken)),
            gt(trustedDevices.expiresAt, now),
          ),
        )
        .limit(1);
      if (device) {
        await tx.update(trustedDevices).set({ lastSeenAt: now }).where(eq(trustedDevices.id, device.id));
        return { kind: "session" as const, user, roles };
      }
    }

    const challengeToken = randomBytes(32).toString("base64url");
    await tx.insert(mfaChallenges).values({
      tokenHash: hashToken(challengeToken),
      userId: user.id,
      expiresAt: new Date(now.getTime() + MFA_CHALLENGE_MINUTES * 60_000),
      createdAt: now,
    });
    return { kind: "challenge" as const, challengeToken };
  });

  if (outcome.kind === "failure") return invalidLogin();
  if (outcome.kind === "challenge") {
    return { mfaRequired: true as const, challengeToken: outcome.challengeToken };
  }
  return openSession(deps, outcome.user, outcome.roles, await permissionsOf(deps, outcome.user.id));
}

export async function completeMfaLogin(
  deps: Deps,
  input: { challengeToken: string; code: string; rememberDevice: boolean; deviceLabel: string },
) {
  const now = deps.now();
  const outcome = await deps.db.transaction(async (tx) => {
    const [challenge] = await tx
      .select()
      .from(mfaChallenges)
      .where(eq(mfaChallenges.tokenHash, hashToken(input.challengeToken)))
      .limit(1)
      .for("update");
    if (!challenge || challenge.expiresAt <= now || challenge.attempts >= MAX_MFA_ATTEMPTS) {
      if (challenge) await tx.delete(mfaChallenges).where(eq(mfaChallenges.tokenHash, challenge.tokenHash));
      return { kind: "failure" as const };
    }
    const [mfa] = await tx.select().from(userMfa).where(eq(userMfa.userId, challenge.userId));
    if (!mfa?.enabledAt || !mfa.secretEncrypted) {
      await tx.delete(mfaChallenges).where(eq(mfaChallenges.tokenHash, challenge.tokenHash));
      return { kind: "failure" as const };
    }

    let secret: string;
    try {
      secret = decryptTotpSecret(mfa.secretEncrypted, deps.mfaEncryptionKey);
    } catch {
      throw new AppError(503, "internal_error", "La clé MFA du serveur n'est pas configurée correctement");
    }
    if (!verifyTotp(secret, input.code, now)) {
      const attempts = challenge.attempts + 1;
      if (attempts >= MAX_MFA_ATTEMPTS) {
        await tx.delete(mfaChallenges).where(eq(mfaChallenges.tokenHash, challenge.tokenHash));
      } else {
        await tx
          .update(mfaChallenges)
          .set({ attempts })
          .where(eq(mfaChallenges.tokenHash, challenge.tokenHash));
      }
      return { kind: "failure" as const };
    }

    const [user] = await tx.select().from(users).where(eq(users.id, challenge.userId));
    if (!user?.active) {
      await tx.delete(mfaChallenges).where(eq(mfaChallenges.tokenHash, challenge.tokenHash));
      return { kind: "failure" as const };
    }
    const assignedRoles = await tx
      .select({ role: userRoles.role })
      .from(userRoles)
      .where(eq(userRoles.userId, user.id));
    const roles = assignedRoles.map((r) => roleSchema.parse(r.role));
    await tx.delete(mfaChallenges).where(eq(mfaChallenges.tokenHash, challenge.tokenHash));
    let trustedDeviceToken: string | undefined;
    if (input.rememberDevice) {
      trustedDeviceToken = randomBytes(32).toString("base64url");
      await tx.insert(trustedDevices).values({
        userId: user.id,
        tokenHash: hashToken(trustedDeviceToken),
        label: input.deviceLabel.trim().slice(0, 100) || "Appareil JARVIS",
        createdAt: now,
        lastSeenAt: now,
        expiresAt: new Date(now.getTime() + TRUSTED_DEVICE_DAYS * 24 * 60 * 60_000),
      });
    }
    return { kind: "session" as const, user, roles, trustedDeviceToken };
  });
  if (outcome.kind === "failure") return invalidLogin();
  const session = await openSession(
    deps,
    outcome.user,
    outcome.roles,
    await permissionsOf(deps, outcome.user.id),
  );
  return {
    ...session,
    ...(outcome.trustedDeviceToken ? { trustedDeviceToken: outcome.trustedDeviceToken } : {}),
  };
}

async function requireAdmin(deps: Deps, userId: string) {
  const assignedRoles = await deps.db
    .select({ role: userRoles.role })
    .from(userRoles)
    .where(eq(userRoles.userId, userId));
  if (!assignedRoles.some((r) => r.role === "admin")) {
    throw new AppError(403, "forbidden", "Cette action est réservée à l'administrateur");
  }
  const [user] = await deps.db.select().from(users).where(eq(users.id, userId));
  if (!user?.active) throw new AppError(401, "unauthorized", "Session invalide");
  return user;
}

export async function mfaStatus(deps: Deps, userId: string) {
  await requireAdmin(deps, userId);
  const [row] = await deps.db.select().from(userMfa).where(eq(userMfa.userId, userId));
  return { enabled: Boolean(row?.enabledAt), enabledAt: row?.enabledAt?.toISOString() ?? null };
}

export async function beginMfaSetup(deps: Deps, userId: string, password: string) {
  const user = await requireAdmin(deps, userId);
  if (!(await verifyPassword(password, user.passwordHash))) invalidLogin();
  const secret = newTotpSecret();
  const now = deps.now();
  const expiresAt = new Date(now.getTime() + 10 * 60_000);
  let pendingSecretEncrypted: string;
  try {
    pendingSecretEncrypted = encryptTotpSecret(secret, deps.mfaEncryptionKey);
  } catch {
    throw new AppError(503, "internal_error", "La clé MFA du serveur n'est pas configurée correctement");
  }
  await deps.db
    .insert(userMfa)
    .values({ userId, pendingSecretEncrypted, pendingExpiresAt: expiresAt })
    .onConflictDoUpdate({
      target: userMfa.userId,
      set: { pendingSecretEncrypted, pendingExpiresAt: expiresAt },
    });
  return {
    secret,
    provisioningUri: totpProvisioningUri(secret, user.username),
    expiresAt: expiresAt.toISOString(),
  };
}

export async function enableMfa(deps: Deps, userId: string, code: string) {
  await requireAdmin(deps, userId);
  const now = deps.now();
  const enabled = await deps.db.transaction(async (tx) => {
    const [row] = await tx.select().from(userMfa).where(eq(userMfa.userId, userId)).for("update");
    if (!row?.pendingSecretEncrypted || !row.pendingExpiresAt || row.pendingExpiresAt <= now) return false;
    let secret: string;
    try {
      secret = decryptTotpSecret(row.pendingSecretEncrypted, deps.mfaEncryptionKey);
    } catch {
      throw new AppError(503, "internal_error", "La clé MFA du serveur n'est pas configurée correctement");
    }
    if (!verifyTotp(secret, code, now)) return false;
    await tx
      .update(userMfa)
      .set({
        secretEncrypted: row.pendingSecretEncrypted,
        enabledAt: now,
        pendingSecretEncrypted: null,
        pendingExpiresAt: null,
      })
      .where(eq(userMfa.userId, userId));
    return true;
  });
  if (!enabled) throw new AppError(401, "unauthorized", "Code invalide ou configuration expirée");
  return { enabled: true, enabledAt: now.toISOString() };
}

export async function disableMfa(deps: Deps, userId: string, password: string, code: string) {
  const user = await requireAdmin(deps, userId);
  if (!(await verifyPassword(password, user.passwordHash))) invalidLogin();
  const now = deps.now();
  await deps.db.transaction(async (tx) => {
    const [row] = await tx.select().from(userMfa).where(eq(userMfa.userId, userId)).for("update");
    if (!row?.secretEncrypted || !row.enabledAt) invalidLogin();
    let secret: string;
    try {
      secret = decryptTotpSecret(row.secretEncrypted, deps.mfaEncryptionKey);
    } catch {
      throw new AppError(503, "internal_error", "La clé MFA du serveur n'est pas configurée correctement");
    }
    if (!verifyTotp(secret, code, now)) invalidLogin();
    await tx.delete(userMfa).where(eq(userMfa.userId, userId));
    await tx.delete(trustedDevices).where(eq(trustedDevices.userId, userId));
    await tx.delete(mfaChallenges).where(eq(mfaChallenges.userId, userId));
  });
  return { enabled: false };
}

export async function listTrustedDevices(deps: Deps, userId: string) {
  await requireAdmin(deps, userId);
  return deps.db
    .select({
      id: trustedDevices.id,
      label: trustedDevices.label,
      createdAt: trustedDevices.createdAt,
      lastSeenAt: trustedDevices.lastSeenAt,
      expiresAt: trustedDevices.expiresAt,
    })
    .from(trustedDevices)
    .where(and(eq(trustedDevices.userId, userId), gt(trustedDevices.expiresAt, deps.now())))
    .orderBy(trustedDevices.createdAt);
}

export async function revokeTrustedDevice(deps: Deps, userId: string, deviceId: string) {
  await requireAdmin(deps, userId);
  const removed = await deps.db
    .delete(trustedDevices)
    .where(and(eq(trustedDevices.id, deviceId), eq(trustedDevices.userId, userId)))
    .returning({ id: trustedDevices.id });
  if (!removed.length) throw new AppError(404, "not_found", "Appareil de confiance introuvable");
  return { revoked: true };
}

/** Retrouve l'utilisateur d'un jeton et prolonge la session ; supprime la session si elle a expiré. */
export async function authenticate(deps: Deps, token: string): Promise<SessionUser | null> {
  const tokenHash = hashToken(token);
  const [row] = await deps.db
    .select({ session: sessions, user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.tokenHash, tokenHash))
    .limit(1);
  if (!row) return null;
  const now = deps.now();
  if (isExpired(row.session.expiresAt, now) || !row.user.active) {
    await deps.db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
    return null;
  }
  await deps.db
    .update(sessions)
    .set({ lastSeenAt: now, expiresAt: nextExpiry(now, deps.sessionIdleMinutes) })
    .where(eq(sessions.tokenHash, tokenHash));
  const roles = await rolesOf(deps, row.user.id);
  const permissions = await permissionsOf(deps, row.user.id);
  return {
    id: row.user.id,
    username: row.user.username,
    displayName: row.user.displayName,
    roles,
    permissions,
    activeRole: roleSchema.parse(row.session.activeRole),
  };
}

export async function logout(deps: Deps, token: string): Promise<void> {
  await deps.db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
}

export async function createUser(
  deps: Deps,
  input: {
    username: string;
    displayName: string;
    password: string;
    roles: Role[];
    permissions?: PermissionOverrides;
  },
): Promise<SessionUser> {
  const username = input.username.trim();
  const [existing] = await deps.db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, username))
    .limit(1);
  if (existing) throw new AppError(409, "conflict", "Ce nom d'utilisateur existe déjà");
  if (input.permissions?.["user.manage"] || input.permissions?.["job.manage"]) {
    throw new AppError(403, "forbidden", "L'administration reste réservée à l'administrateur");
  }
  const roles = [...new Set(input.roles.map((r) => (r === "caissier" ? "gerant" : r)))].filter(
    (r) => r !== "livreur" || !input.roles.includes("gerant"),
  ) as CurrentRole[];
  if (
    input.permissions &&
    Object.keys(input.permissions).length > 0 &&
    !roles.some((r) => r === "gerant" || r === "vendeur")
  ) {
    throw new AppError(
      422,
      "invalid_request",
      "Les droits personnalisés sont réservés au gérant et au vendeur",
    );
  }
  const passwordHash = await hashPassword(input.password);
  return deps.db.transaction(async (tx) => {
    const [row] = await tx
      .insert(users)
      .values({ username, displayName: input.displayName, passwordHash })
      .returning({ id: users.id });
    if (!row) throw new AppError(500, "internal_error", "Création impossible");
    await tx.insert(userRoles).values(roles.map((r) => ({ userId: row.id, role: r })));
    if (input.permissions && Object.keys(input.permissions).length > 0 && roles.includes("gerant")) {
      await tx.insert(userPermissions).values(
        Object.entries(input.permissions).map(([permission, enabled]) => ({
          userId: row.id,
          permission,
          enabled,
        })),
      );
    }
    return {
      id: row.id,
      username,
      displayName: input.displayName,
      roles,
      permissions: input.permissions ?? {},
      activeRole: defaultActiveRole(roles),
    };
  });
}

export async function purgeExpiredSessions(deps: Deps): Promise<void> {
  await deps.db.delete(sessions).where(lt(sessions.expiresAt, deps.now()));
}
