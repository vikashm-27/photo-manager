-- 1. Create Studio #1 and backfill existing rows
WITH default_studio AS (
  INSERT INTO studios (name, slug, plan, storage_limit_bytes, event_limit)
  VALUES ('Vikash Studios', 'vikash-studios', 'pro', 107374182400, 1000)
  ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
  RETURNING id
)
UPDATE users SET studio_id = (SELECT id FROM default_studio) WHERE studio_id IS NULL;

UPDATE events SET studio_id = (SELECT id FROM studios WHERE slug = 'vikash-studios' LIMIT 1) WHERE studio_id IS NULL;
UPDATE folders SET studio_id = (SELECT id FROM studios WHERE slug = 'vikash-studios' LIMIT 1) WHERE studio_id IS NULL;
UPDATE photos SET studio_id = (SELECT id FROM studios WHERE slug = 'vikash-studios' LIMIT 1) WHERE studio_id IS NULL;
UPDATE selections SET studio_id = (SELECT id FROM studios WHERE slug = 'vikash-studios' LIMIT 1) WHERE studio_id IS NULL;
UPDATE comments SET studio_id = (SELECT id FROM studios WHERE slug = 'vikash-studios' LIMIT 1) WHERE studio_id IS NULL;

-- 2. Enable PostgreSQL Row-Level Security (RLS) as a second layer of defense
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE folders ENABLE ROW LEVEL SECURITY;
ALTER TABLE photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE selections ENABLE ROW LEVEL SECURITY;
ALTER TABLE comments ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_events ON events
  USING (studio_id = current_setting('app.current_studio_id', true)::uuid);

CREATE POLICY tenant_isolation_folders ON folders
  USING (studio_id = current_setting('app.current_studio_id', true)::uuid);

CREATE POLICY tenant_isolation_photos ON photos
  USING (studio_id = current_setting('app.current_studio_id', true)::uuid);

CREATE POLICY tenant_isolation_selections ON selections
  USING (studio_id = current_setting('app.current_studio_id', true)::uuid);

CREATE POLICY tenant_isolation_comments ON comments
  USING (studio_id = current_setting('app.current_studio_id', true)::uuid);
