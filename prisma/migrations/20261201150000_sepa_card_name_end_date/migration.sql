-- Cartes : un nom unique par compte ; les 4 derniers chiffres deviennent facultatifs
ALTER TABLE "Card" ADD COLUMN     "name" TEXT;
UPDATE "Card" SET "name" = 'Carte ' || "last4";
-- Deux cartes aux mêmes 4 chiffres dans un compte : on suffixe l'id pour garder les noms uniques
UPDATE "Card" AS c SET "name" = c."name" || ' (' || c."id" || ')'
WHERE EXISTS (SELECT 1 FROM "Card" AS o WHERE o."accountId" = c."accountId" AND o."name" = c."name" AND o."id" < c."id");
ALTER TABLE "Card" ALTER COLUMN "name" SET NOT NULL,
ALTER COLUMN "last4" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Card_accountId_name_key" ON "Card"("accountId", "name");

-- Abonnements : compte débité directement (prélèvement SEPA possible), carte facultative
ALTER TABLE "Subscription" ADD COLUMN     "accountId" INTEGER;
UPDATE "Subscription" AS s SET "accountId" = c."accountId" FROM "Card" AS c WHERE c."id" = s."cardId";
ALTER TABLE "Subscription" ALTER COLUMN "accountId" SET NOT NULL,
ALTER COLUMN "cardId" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- La date de fin remplace la case « Actif » : un abonnement décoché sans date d'arrêt se termine aujourd'hui
UPDATE "Subscription" SET "endedAt" = CURRENT_DATE WHERE "active" = false AND "endedAt" IS NULL;
ALTER TABLE "Subscription" DROP COLUMN "active";

-- La date devient la date de début : une date future (prochain prélèvement saisi comme repère)
-- est ramenée au dernier prélèvement passé, pour que l'abonnement compte dès ce mois-ci.
UPDATE "Subscription" AS s SET "startDate" = s."startDate" - k.n * k.step
FROM (
  SELECT x."id", p.step,
    (SELECT min(g) FROM generate_series(1, 1000) AS g WHERE x."startDate" - g * p.step <= CURRENT_DATE) AS n
  FROM "Subscription" AS x
  CROSS JOIN LATERAL (
    SELECT CASE x."frequency"
      WHEN 'WEEKLY' THEN interval '7 days'
      WHEN 'MONTHLY' THEN interval '1 month'
      WHEN 'QUARTERLY' THEN interval '3 months'
      WHEN 'SEMIANNUAL' THEN interval '6 months'
      ELSE interval '1 year'
    END AS step
  ) AS p
  WHERE x."startDate" > CURRENT_DATE
) AS k
WHERE s."id" = k."id";
