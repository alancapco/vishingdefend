-- Update Emily Ng to speak Cantonese
UPDATE "VictimPersona" 
SET "languageStyle" = jsonb_set(
  COALESCE("languageStyle", '{}'::jsonb),
  '{language}',
  '"zh-HK"'
)
WHERE name = 'Emily Ng';

-- Update Wang Fang to speak Mandarin (if exists)
UPDATE "VictimPersona" 
SET "languageStyle" = jsonb_set(
  COALESCE("languageStyle", '{}'::jsonb),
  '{language}',
  '"zh-CN"'
)
WHERE name LIKE '%王芳%' OR name LIKE '%Wang Fang%';

-- Show updated personas
SELECT name, "languageStyle" FROM "VictimPersona" WHERE name IN ('Emily Ng', '王芳 (Wang Fang)');
