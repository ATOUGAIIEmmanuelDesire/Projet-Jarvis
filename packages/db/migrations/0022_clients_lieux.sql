-- Registre clients : le lieu (quartier, adresse) complete le nom et le telephone.
ALTER TABLE customers ADD COLUMN IF NOT EXISTS "location" text;
