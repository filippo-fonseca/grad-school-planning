-- Which GitHub repos to show: null picks the most starred, and an empty list shows none.
alter table public.profiles
  add column github_repos text[] check (cardinality(github_repos) <= 30),
  -- An image behind the header, in place of the pattern.
  add column banner_path text check (banner_path like user_id::text || '/%'),
  -- How each image sits in its frame: {x, y, zoom}.
  add column avatar_frame jsonb check (jsonb_typeof(avatar_frame) = 'object' and length(avatar_frame::text) <= 200),
  add column banner_frame jsonb check (jsonb_typeof(banner_frame) = 'object' and length(banner_frame::text) <= 200);
