-- Reverse one escapeHtml pass on free-text columns stored before sanitizeText
-- stopped HTML-escaping on write. Replace &lt;/&gt;/&quot;/&#39; before &amp;
-- so a stored encoding of "&" becomes "&" and a stored "&amp;lt;" stays "&lt;".

UPDATE "Transaction"
SET "title" = replace(replace(replace(replace(replace("title", '&lt;', '<'), '&gt;', '>'), '&quot;', '"'), '&#39;', ''''), '&amp;', '&')
WHERE "title" LIKE '%&lt;%'
   OR "title" LIKE '%&gt;%'
   OR "title" LIKE '%&quot;%'
   OR "title" LIKE '%&#39;%'
   OR "title" LIKE '%&amp;%';

UPDATE "Transaction"
SET "description" = replace(replace(replace(replace(replace("description", '&lt;', '<'), '&gt;', '>'), '&quot;', '"'), '&#39;', ''''), '&amp;', '&')
WHERE "description" IS NOT NULL
  AND (
       "description" LIKE '%&lt;%'
    OR "description" LIKE '%&gt;%'
    OR "description" LIKE '%&quot;%'
    OR "description" LIKE '%&#39;%'
    OR "description" LIKE '%&amp;%'
  );

UPDATE "RecurringDefinition"
SET "title" = replace(replace(replace(replace(replace("title", '&lt;', '<'), '&gt;', '>'), '&quot;', '"'), '&#39;', ''''), '&amp;', '&')
WHERE "title" LIKE '%&lt;%'
   OR "title" LIKE '%&gt;%'
   OR "title" LIKE '%&quot;%'
   OR "title" LIKE '%&#39;%'
   OR "title" LIKE '%&amp;%';

UPDATE "RecurringDefinition"
SET "description" = replace(replace(replace(replace(replace("description", '&lt;', '<'), '&gt;', '>'), '&quot;', '"'), '&#39;', ''''), '&amp;', '&')
WHERE "description" IS NOT NULL
  AND (
       "description" LIKE '%&lt;%'
    OR "description" LIKE '%&gt;%'
    OR "description" LIKE '%&quot;%'
    OR "description" LIKE '%&#39;%'
    OR "description" LIKE '%&amp;%'
  );

UPDATE "RecurringDefinition"
SET "generationWarning" = replace(replace(replace(replace(replace("generationWarning", '&lt;', '<'), '&gt;', '>'), '&quot;', '"'), '&#39;', ''''), '&amp;', '&')
WHERE "generationWarning" IS NOT NULL
  AND (
       "generationWarning" LIKE '%&lt;%'
    OR "generationWarning" LIKE '%&gt;%'
    OR "generationWarning" LIKE '%&quot;%'
    OR "generationWarning" LIKE '%&#39;%'
    OR "generationWarning" LIKE '%&amp;%'
  );

UPDATE "Account"
SET "name" = replace(replace(replace(replace(replace("name", '&lt;', '<'), '&gt;', '>'), '&quot;', '"'), '&#39;', ''''), '&amp;', '&')
WHERE "name" LIKE '%&lt;%'
   OR "name" LIKE '%&gt;%'
   OR "name" LIKE '%&quot;%'
   OR "name" LIKE '%&#39;%'
   OR "name" LIKE '%&amp;%';

UPDATE "Category"
SET "name" = replace(replace(replace(replace(replace("name", '&lt;', '<'), '&gt;', '>'), '&quot;', '"'), '&#39;', ''''), '&amp;', '&')
WHERE "name" LIKE '%&lt;%'
   OR "name" LIKE '%&gt;%'
   OR "name" LIKE '%&quot;%'
   OR "name" LIKE '%&#39;%'
   OR "name" LIKE '%&amp;%';

UPDATE "Category"
SET "helpText" = replace(replace(replace(replace(replace("helpText", '&lt;', '<'), '&gt;', '>'), '&quot;', '"'), '&#39;', ''''), '&amp;', '&')
WHERE "helpText" IS NOT NULL
  AND (
       "helpText" LIKE '%&lt;%'
    OR "helpText" LIKE '%&gt;%'
    OR "helpText" LIKE '%&quot;%'
    OR "helpText" LIKE '%&#39;%'
    OR "helpText" LIKE '%&amp;%'
  );

UPDATE "Household"
SET "name" = replace(replace(replace(replace(replace("name", '&lt;', '<'), '&gt;', '>'), '&quot;', '"'), '&#39;', ''''), '&amp;', '&')
WHERE "name" LIKE '%&lt;%'
   OR "name" LIKE '%&gt;%'
   OR "name" LIKE '%&quot;%'
   OR "name" LIKE '%&#39;%'
   OR "name" LIKE '%&amp;%';
