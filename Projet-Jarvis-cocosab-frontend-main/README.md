# JARVIS — Frontend (COCOSAB SARL)

Architecture Frontend React + TypeScript + Vite basée sur une organisation par domaines métiers (_Feature-Based Architecture_).

## Installation

```bash
npm install
cp .env.example .env
npm run dev
```

## Structure des dossiers

- `src/app/` : Configuration globale (Router, Providers, Store).
- `src/assets/` : Ressources statiques (images, icônes, polices).
- `src/components/ui/` : Composants UI génériques et réutilisables.
- `src/config/` : Constantes, variables d'environnement et permissions/rôles.
- `src/features/` : Modules métiers (`auth`, `dashboard`, `gestion-stocks`, `ventes`, etc.).
- `src/layouts/` : Gabarits de mise en page (`DashboardLayout`, `AuthLayout`).
- `src/lib/` : Client HTTP (Axios) et utilitaires.
- `src/types/` : Interfaces TypeScript partagées.
