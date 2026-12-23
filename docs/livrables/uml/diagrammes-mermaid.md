# Diagrammes UML — version présentation

Les diagrammes ci-dessous sont une version allégée, pensée pour PowerPoint.
Les fichiers PlantUML équivalents se trouvent dans ce dossier.

## 1. Cas d'utilisation principaux

```mermaid
flowchart LR
  subgraph Acteurs
    Admin["Administrateur"]
    Gerant["Gérant"]
    Vendeur["Vendeur"]
    Compta["Comptabilité"]
    Livreur["Livreur"]
  end

  subgraph JARVIS["JARVIS / CocoSAB"]
    Auth["Connexion / MFA"]
    Pilot["CoCoPilot : alertes et audit"]
    Reports["CoCoRapport : statistiques et exports"]
    Sales["Ventes gaz et market"]
    Customers["Clients et historique"]
    Stock["Stock, réceptions et inventaires"]
    Thresholds["Seuils d'alerte"]
    Cash["Caisse et clôture"]
    Orders["Commandes et livraisons"]
    Tour["Tournée livreur"]
    Settings["Comptes et paramètres"]
  end

  Admin --> Auth --> Pilot --> Reports
  Gerant --> Auth
  Vendeur --> Auth
  Compta --> Auth
  Livreur --> Auth

  Admin --> Settings
  Admin --> Thresholds
  Gerant --> Thresholds
  Gerant --> Orders
  Vendeur --> Orders
  Compta --> Reports
  Livreur --> Tour

  Admin --> Sales
  Gerant --> Sales
  Vendeur --> Sales

  Admin --> Customers
  Gerant --> Customers
  Vendeur --> Customers

  Admin --> Stock
  Gerant --> Stock
  Vendeur --> Stock

  Admin --> Cash
  Gerant --> Cash
  Vendeur --> Cash
```

## 2. Architecture simplifiée

```mermaid
flowchart LR
  subgraph Interfaces
    PWA["PWA CocoSAB"]
    IDB["IndexedDB + outbox"]
    Android["Android livreur"]
    Site["Site vitrine"]
  end

  subgraph API["API Hono /api/v1"]
    Auth["Auth, rôles et MFA"]
    Business["Modules métier"]
    Reports["Rapports et exports"]
    Sync["Replay hors ligne"]
    Jobs["Notifications et jobs"]
  end

  DB[("PostgreSQL : transactions, journaux, audit")]
  Push["Service push"]
  Files["CSV / Excel / Sage"]

  PWA <--> IDB
  Site --> PWA
  PWA --> Auth
  PWA --> Business
  PWA --> Reports
  IDB --> Sync
  Android --> Auth
  Android --> Business

  Auth --> DB
  Business --> DB
  Reports --> DB
  Sync --> DB
  Jobs --> DB
  Jobs --> Push
  Reports --> Files
```

## 3. Séquence — vente

```mermaid
sequenceDiagram
  actor U as Vendeur
  participant W as PWA
  participant A as API
  participant D as PostgreSQL

  U->>W: Sélectionne produits, client, caisse, paiement
  W->>A: POST /sales + Idempotency-Key
  A->>D: Crée vente, lignes, stock et encaissement
  D-->>A: Transaction confirmée
  A-->>W: Vente + reçu
  W-->>U: Confirmation
```

## 4. Séquence — réception fournisseur

```mermaid
sequenceDiagram
  actor U as Utilisateur stock
  participant W as PWA
  participant A as API
  participant D as PostgreSQL

  U->>W: Saisit fournisseur, lignes, coûts, caisse
  W-->>U: Total par article et total général
  U->>W: Confirme
  W->>A: POST /stock/receptions + Idempotency-Key
  A->>D: Réception + stock + sortie de caisse
  D-->>A: Confirmée
  A-->>W: Réception créée
```

## 5. Séquence — caisse

```mermaid
sequenceDiagram
  actor U as Utilisateur caisse
  participant W as PWA / Rapport
  participant A as API
  participant D as PostgreSQL

  U->>W: Choix caisse, période et filtres
  W->>A: GET /reports/cash-journal
  A->>D: Lit entrées, sorties, transferts et fonds
  A-->>W: Journal + solde théorique

  U->>W: Enregistre un mouvement
  W->>A: POST /cash/... + Idempotency-Key
  A->>D: Ajoute l'écriture et l'audit

  U->>W: Ouvre le X
  W->>A: GET /reports/x
  A-->>W: Solde par caisse et compteurs
```

## 6. Séquence — livraison Android

```mermaid
sequenceDiagram
  actor L as Livreur
  participant M as Android
  participant A as API
  participant D as PostgreSQL

  L->>M: ID livreur + mot de passe
  M->>A: POST /auth/login
  A->>D: Vérifie session et rôle livreur
  A-->>M: Token + profil
  M->>A: Charge la tournée
  A-->>M: Livraisons assignées
  L->>M: Part en livraison
  M->>A: Départ horodaté
  L->>M: Saisit paiement et verres retournés
  M->>A: POST delivery
  A->>D: Statut + paiement + retours + audit
  A-->>M: Livraison confirmée
```

## 7. Séquence — synchronisation hors ligne

```mermaid
sequenceDiagram
  participant W as PWA
  participant Q as IndexedDB / outbox
  participant A as API
  participant D as PostgreSQL

  W->>Q: Met en file l'opération + idempotence
  W->>A: POST /sync/replay
  A->>D: Recherche la clé d'idempotence
  alt déjà reçue
    D-->>A: Retourne le résultat existant
  else nouvelle
    A->>D: Applique transaction + audit
  end
  A-->>W: Statut de l'opération
  W->>Q: Retire ou conserve l'erreur
  W->>A: Recharge les listes serveur
```

## 8. Modèle de données simplifié

```mermaid
erDiagram
  USERS ||--o{ USER_ROLES : roles
  USERS ||--o{ USER_PERMISSIONS : exceptions
  USERS ||--o{ SESSIONS : sessions
  USERS ||--o{ AUDIT_LOG : trace

  CUSTOMERS ||--o{ SALES : achats
  CUSTOMERS ||--o{ ORDERS : commandes
  BRANDS ||--o{ FORMATS : formats
  SALES ||--o{ SALE_LINES : lignes
  ORDERS ||--o{ ORDER_LINES : livraisons
  CASH_REGISTERS ||--o{ SALES : encaisse
  CASH_REGISTERS ||--o{ RECEPTIONS : règle
  CASH_REGISTERS ||--o{ CASH_ENTRIES : mouvements

  SUPPLIERS ||--o{ RECEPTIONS : fournit
  RECEPTIONS ||--o{ RECEPTION_LINES : détail
  SALE_LINES ||--o{ STOCK_MOVES : sortie
  RECEPTION_LINES ||--o{ STOCK_MOVES : entrée
  ORDER_LINES ||--o{ STOCK_MOVES : livraison
  CASH_ENTRIES ||--o{ CASH_ENTRIES : annule

  USERS {
    uuid id
    string username
    string display_name
    string status
  }
  USER_ROLES {
    uuid user_id
    string role
  }
  USER_PERMISSIONS {
    uuid user_id
    string permission
  }
  SESSIONS {
    uuid id
    uuid user_id
    timestamp expires_at
  }
  CUSTOMERS {
    uuid id
    string name
    string location
    string phone
  }
  BRANDS {
    uuid id
    string name
    string color
  }
  FORMATS {
    uuid id
    uuid brand_id
    decimal size
    decimal price
    int low_threshold
  }
  SALES {
    uuid id
    string sale_number
    uuid customer_id
    uuid register_id
    uuid seller_id
    decimal total
  }
  SALE_LINES {
    uuid id
    uuid sale_id
    uuid product_ref
    int quantity
    decimal line_total
  }
  ORDERS {
    uuid id
    string order_number
    uuid customer_id
    uuid driver_id
    string status
  }
  ORDER_LINES {
    uuid id
    uuid order_id
    uuid product_ref
    int quantity
    decimal amount
  }
  SUPPLIERS {
    uuid id
    string name
    string phone
  }
  RECEPTIONS {
    uuid id
    uuid supplier_id
    uuid register_id
    decimal total_cost
  }
  RECEPTION_LINES {
    uuid id
    uuid reception_id
    uuid product_ref
    int quantity
    decimal total_cost
  }
  STOCK_MOVES {
    uuid id
    uuid product_ref
    string movement_type
    int quantity
  }
  CASH_REGISTERS {
    uuid id
    string name
    decimal opening_float
  }
  CASH_ENTRIES {
    uuid id
    uuid register_id
    string entry_type
    string direction
    decimal amount
    uuid reversal_of
  }
  AUDIT_LOG {
    bigint id
    uuid actor_id
    string action
    timestamp created_at
  }
```
