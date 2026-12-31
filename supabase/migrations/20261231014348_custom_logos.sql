-- An uploaded image that replaces the logo found automatically. Null means the automatic one.
alter table public.education add column logo_path text check (logo_path like user_id::text || '/%');
alter table public.publications add column logo_path text check (logo_path like user_id::text || '/%');
alter table public.activities add column logo_path text check (logo_path like user_id::text || '/%');
alter table public.labs add column logo_path text check (logo_path like user_id::text || '/%');
