-- A recommender's photo is an uploaded file, or else a link to an image.
alter table public.recommenders
  add column photo_path text check (photo_path like user_id::text || '/%'),
  add column photo_url text check (public.is_http_url(photo_url) and length(photo_url) <= 2000);
