-- Les comptes caissier deviennent des comptes gérant sans perdre leurs accès.
INSERT INTO user_roles (user_id, role)
SELECT old.user_id, 'gerant'
FROM user_roles AS old
WHERE old.role = 'caissier'
  AND NOT EXISTS (
    SELECT 1
    FROM user_roles AS existing_role
    WHERE existing_role.user_id = old.user_id
      AND existing_role.role = 'gerant'
  );

--> statement-breakpoint
DELETE FROM user_roles WHERE role = 'caissier';
--> statement-breakpoint
UPDATE sessions SET active_role = 'gerant' WHERE active_role = 'caissier';
--> statement-breakpoint
UPDATE settings
SET value = (
  SELECT jsonb_object_agg(
    field.key,
    CASE
      WHEN field.key IN ('reminders', 'stockAlerts', 'reports') THEN
        (
          SELECT coalesce(
            jsonb_agg(DISTINCT CASE WHEN member.value = 'caissier' THEN 'gerant' ELSE member.value END),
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

-- Le gérant livre depuis son espace de gestion : il n'a plus besoin d'un second profil.
--> statement-breakpoint
UPDATE sessions
SET active_role = 'gerant'
WHERE active_role = 'livreur'
  AND EXISTS (
    SELECT 1
    FROM user_roles AS manager
    WHERE manager.user_id = sessions.user_id
      AND manager.role = 'gerant'
  );
--> statement-breakpoint
DELETE FROM user_roles AS delivery
WHERE delivery.role = 'livreur'
  AND EXISTS (
    SELECT 1
    FROM user_roles AS manager
    WHERE manager.user_id = delivery.user_id
      AND manager.role = 'gerant'
  );
