-- Cinq profils métier : le PDG devient l'administrateur, vendeur et comptabilité rejoignent le comptoir.
-- La contrainte est élargie avant la réécriture des données, puis resserrée sur la liste définitive.
ALTER TABLE user_roles DROP CONSTRAINT user_roles_role;
--> statement-breakpoint
UPDATE user_roles SET role = 'admin' WHERE role = 'pdg';
--> statement-breakpoint
ALTER TABLE user_roles ADD CONSTRAINT user_roles_role CHECK (role IN ('admin', 'gerant', 'vendeur', 'comptabilite', 'livreur'));
--> statement-breakpoint
UPDATE sessions SET active_role = 'admin' WHERE active_role = 'pdg';
--> statement-breakpoint
UPDATE notifications SET recipient_role = 'admin' WHERE recipient_role = 'pdg';
--> statement-breakpoint
UPDATE settings
SET value = (
  SELECT jsonb_object_agg(
    field.key,
    CASE
      WHEN field.key IN ('reminders', 'stockAlerts', 'reports') THEN
        (
          SELECT coalesce(
            jsonb_agg(DISTINCT CASE WHEN member.value = 'pdg' THEN 'admin' ELSE member.value END),
            '[]'::jsonb
          )
          FROM jsonb_array_elements_text(field.value) AS member(value)
        )
      ELSE field.value
    END
  )::text
  FROM jsonb_each(settings.value::jsonb) AS field(key, value)
)
WHERE key = 'notification_recipients';
