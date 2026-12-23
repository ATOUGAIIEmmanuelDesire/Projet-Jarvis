import { dayRange } from "../cash/rules.js";

/** Délai avant un nouvel essai : 1, 5, 25 minutes... plafonné à une heure. */
export function retryDelayMs(attempts: number): number {
  return Math.min(60 * 60_000, 60_000 * 5 ** Math.max(0, attempts - 1));
}

/** Instant UTC d'une heure de la boutique (« HH:MM ») pour un jour d'activité donné. */
export function shopTime(day: string, at: string): Date {
  const [hours = 0, minutes = 0] = at.split(":").map(Number);
  const [start] = dayRange(day);
  return new Date(start.getTime() + (hours * 60 + minutes) * 60_000);
}

/** Clé qui empêche de planifier deux fois la même tâche quotidienne. */
export const dailyKey = (type: string, day: string) => `${type}:${day}`;
