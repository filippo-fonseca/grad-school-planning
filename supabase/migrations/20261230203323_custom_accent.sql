-- Pages can use any color, not just the presets.
alter table public.profiles drop constraint profiles_accent_check;
alter table public.profiles add constraint profiles_accent_check
  check (accent in ('evergreen', 'cobalt', 'plum', 'rust', 'ocean', 'graphite') or accent ~ '^#[0-9a-f]{6}$');

-- Accounts created before the first migration ran have no profile yet.
insert into public.profiles (user_id, name)
select id, left(coalesce(raw_user_meta_data ->> 'full_name', raw_user_meta_data ->> 'name', ''), 120)
from auth.users
on conflict (user_id) do nothing;
