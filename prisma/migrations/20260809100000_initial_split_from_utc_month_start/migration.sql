-- Backdate each household's earliest open-ended (or first) split version to the
-- start of its UTC calendar month so mid-month household creation still covers
-- transactions dated earlier in that month.
UPDATE "SplitRatioVersion" AS v
SET "effectiveFrom" = (
  date_trunc('month', v."effectiveFrom" AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
)
WHERE v.id IN (
  SELECT DISTINCT ON (v2."householdId") v2.id
  FROM "SplitRatioVersion" AS v2
  ORDER BY v2."householdId", v2."effectiveFrom" ASC
);
