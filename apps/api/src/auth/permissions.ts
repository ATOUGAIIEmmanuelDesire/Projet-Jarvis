import { DEFAULT_PERMISSIONS, hasPermission } from "@jarvis/shared";

export type { Permission } from "@jarvis/shared";

/** Une seule politique partagée par l'API et la navigation web. */
export const PERMISSIONS = DEFAULT_PERMISSIONS;
export const can = hasPermission;
