-- PostGIS for café locations, areas and distance checks (check in within 150 m).
-- Supabase keeps extensions in the "extensions" schema, not "public".
create extension if not exists postgis with schema extensions;
