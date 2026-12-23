import "./env.js";
import { initialiser } from "@jarvis/db";

const databaseUrl = process.env.DATABASE_URL;
const username = process.env.ADMIN_USERNAME ?? process.env.PDG_USERNAME;
const password = process.env.ADMIN_PASSWORD ?? process.env.PDG_PASSWORD;

if (!databaseUrl || !username || !password) {
  console.error(
    "DATABASE_URL, ADMIN_USERNAME et ADMIN_PASSWORD sont obligatoires (ADMIN_NAME est facultatif).",
  );
  process.exit(1);
}

const { adminCree } = await initialiser(databaseUrl, {
  username,
  displayName: process.env.ADMIN_NAME ?? process.env.PDG_NAME ?? "Administrateur",
  password,
});

console.log(
  adminCree
    ? "Base initialisée : six caisses et compte administrateur."
    : "Base déjà initialisée : caisses vérifiées, aucun compte ajouté.",
);
