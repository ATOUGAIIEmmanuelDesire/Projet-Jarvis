import type { Permission } from "./permissions.js";
import type { Role } from "./roles.js";

/** Droits de vente et de gestion quotidienne, partagés par le gérant et le vendeur. */
const COMPTOIR = ["gerant", "vendeur"] as const;
const DIRECTION = ["admin"] as const;
const DIRECTION_COMPTOIR = ["admin", "gerant", "vendeur"] as const;
/** Lecture seule : la comptabilité consulte tout sans jamais modifier. */
const LECTURE_COMPTABLE = ["admin", "gerant", "vendeur", "comptabilite"] as const;

export const DEFAULT_PERMISSIONS = {
  "user.manage": DIRECTION,
  "catalog.gas.read": LECTURE_COMPTABLE,
  "catalog.reference.read": ["admin", "gerant", "vendeur", "comptabilite", "livreur"],
  "catalog.gas.write": DIRECTION,
  "catalog.article.write": DIRECTION_COMPTOIR,
  "sale.create": DIRECTION_COMPTOIR,
  "sale.read": LECTURE_COMPTABLE,
  "sale.settle": DIRECTION,
  "sale.cancel": DIRECTION_COMPTOIR,
  "stock.read": LECTURE_COMPTABLE,
  "stock.write": DIRECTION_COMPTOIR,
  "stock.thresholds": ["admin", "gerant"],
  "inventory.validate": DIRECTION,
  "cash.read": LECTURE_COMPTABLE,
  "cash.write": DIRECTION_COMPTOIR,
  "cash.close": DIRECTION_COMPTOIR,
  "cash.manage": DIRECTION,
  "audit.read": LECTURE_COMPTABLE,
  "notification.settings.read": DIRECTION_COMPTOIR,
  "report.read": LECTURE_COMPTABLE,
  "canal.read": LECTURE_COMPTABLE,
  "canal.write": DIRECTION_COMPTOIR,
  "canal.cancel": DIRECTION_COMPTOIR,
  "canal.manage": DIRECTION_COMPTOIR,
  "money.read": LECTURE_COMPTABLE,
  "money.write": DIRECTION_COMPTOIR,
  "money.manage": DIRECTION,
  "delivery.read": ["admin", "gerant", "vendeur", "comptabilite", "livreur"],
  "delivery.manage": DIRECTION_COMPTOIR,
  "delivery.ceiling": DIRECTION,
  "order.read": LECTURE_COMPTABLE,
  "order.manage": DIRECTION_COMPTOIR,
  "delivery.drive": ["admin", "gerant", "vendeur", "livreur"],
  "sync.replay": DIRECTION_COMPTOIR,
  "job.manage": DIRECTION,
} as const satisfies Record<Permission, readonly Role[]>;

/** Profils dont l'administrateur peut ajuster les droits compte par compte. */
export const OVERRIDABLE_ROLES: readonly Role[] = COMPTOIR;

/** Une exception ne peut modifier que les droits d'un compte de comptoir, jamais la direction ni les autres profils. */
export function hasPermission(
  role: Role,
  permission: Permission,
  overrides: Partial<Record<Permission, boolean>> = {},
): boolean {
  const standard = (DEFAULT_PERMISSIONS[permission] as readonly Role[]).includes(role);
  if (!OVERRIDABLE_ROLES.includes(role) || permission === "user.manage" || permission === "job.manage")
    return standard;
  return overrides[permission] ?? standard;
}
