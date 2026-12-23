import { loadEnvFile } from "node:process";
import { fileURLToPath } from "node:url";

/**
 * Charge le `.env` de la racine du monorepo en développement, sans écraser les variables
 * déjà définies (la production injecte les siennes). À importer avant tout accès à `process.env`.
 */
try {
  loadEnvFile(fileURLToPath(new URL("../../../.env", import.meta.url)));
} catch {
  // Pas de fichier .env : les variables viennent alors de l'environnement réel.
}
