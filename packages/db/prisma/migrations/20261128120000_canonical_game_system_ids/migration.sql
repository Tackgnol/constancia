-- Rewrites stored Game System ids to their canonical form. gameSystemId is now a closed set
-- (GameSystemId) and writes are enum-validated; older rows may hold an alias or another spelling.
-- The normalisation mirrors normalizeGameSystemLookupKey: trim, lowercase, [\s_:]+ -> '-'.
-- Rows that already hold the canonical id, and rows whose id maps to nothing known, are left
-- alone: run `SELECT DISTINCT "gameSystemId" FROM "campaigns";` first to spot the latter.
WITH normalised AS (
  SELECT
    "id",
    CASE
      WHEN key IN (
        'vtm-v5', 'vtm-5', 'vtm5', 'vampire-the-masquerade-5e', 'vampire-the-masquerade-v5',
        'vampire-the-masquerade-5th-edition'
      ) THEN 'vtm-v5'
      WHEN key IN ('mork-borg', 'morkborg') THEN 'mork-borg'
      WHEN key IN ('5e-srd', '5e', 'srd-5e', 'srd-5.2.1', 'fifth-edition') THEN '5e-srd'
    END AS canonical
  FROM (
    SELECT "id", regexp_replace(lower(trim("gameSystemId")), '[[:space:]_:]+', '-', 'g') AS key
    FROM "campaigns"
  ) AS keyed
)
UPDATE "campaigns" AS c
SET "gameSystemId" = n.canonical
FROM normalised AS n
WHERE c."id" = n."id"
  AND n.canonical IS NOT NULL
  AND c."gameSystemId" <> n.canonical;
