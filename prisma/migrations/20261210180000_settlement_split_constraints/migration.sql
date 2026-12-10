-- One live (active/stale) settlement per household month.
CREATE UNIQUE INDEX "settlement_one_live_per_month"
ON "Settlement" ("householdId", "yearMonth")
WHERE status IN ('active', 'stale');

-- Split ratio versions must not invert their interval.
ALTER TABLE "SplitRatioVersion"
ADD CONSTRAINT "split_ratio_version_range_valid"
CHECK ("effectiveTo" IS NULL OR "effectiveTo" > "effectiveFrom");
