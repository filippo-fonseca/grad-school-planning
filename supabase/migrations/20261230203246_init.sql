-- Gradfolio schema.
--
-- Every table belongs to exactly one user and is protected by row level
-- security, so the web app and a user's MCP agent can share the same access
-- path: both arrive with the user's own token and see only that user's rows.

create function public.is_http_url(value text) returns boolean
language sql immutable set search_path = ''
as $$ select value is null or value ~* '^https?://[^\s]+$' $$;

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = ''
as $$ begin new.updated_at = now(); return new; end $$;

-- Profile: one row per user ---------------------------------------------------

create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  name text not null default '' check (length(name) <= 120),
  headline text not null default '' check (length(headline) <= 200),
  location text not null default '' check (length(location) <= 120),
  target_term text not null default '' check (length(target_term) <= 60),
  bio text not null default '' check (length(bio) <= 600),
  about text not null default '' check (length(about) <= 10000),
  interests text[] not null default '{}' check (cardinality(interests) <= 40),
  accent text not null default 'evergreen'
    check (accent in ('evergreen', 'cobalt', 'plum', 'rust', 'ocean', 'graphite')),
  website_url text check (public.is_http_url(website_url)),
  linkedin_url text check (public.is_http_url(linkedin_url)),
  scholar_url text check (public.is_http_url(scholar_url)),
  github_username text check (github_username ~ '^[A-Za-z0-9-]{1,39}$'),
  orcid text check (orcid ~ '^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$'),
  avatar_path text check (avatar_path like user_id::text || '/%'),
  resume_path text check (resume_path like user_id::text || '/%'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Accolades -------------------------------------------------------------------

create table public.education (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  school text not null check (length(school) between 1 and 200),
  degree text not null default '' check (length(degree) <= 300),
  start_date date,
  end_date date,
  details text not null default '' check (length(details) <= 3000),
  url text check (public.is_http_url(url)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint education_dates_check check (end_date is null or start_date is null or end_date >= start_date)
);

create table public.publications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (length(title) between 1 and 500),
  authors text not null default '' check (length(authors) <= 2000),
  venue text not null default '' check (length(venue) <= 300),
  year int check (year between 1900 and 2100),
  status text not null default 'published'
    check (status in ('published', 'accepted', 'under_review', 'preprint', 'in_progress')),
  abstract text not null default '' check (length(abstract) <= 10000),
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  doi text check (doi ~ '^10\.\d{4,9}/\S+$'),
  url text check (public.is_http_url(url)),
  code_url text check (public.is_http_url(code_url)),
  pdf_path text check (pdf_path like user_id::text || '/%'),
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null default 'extracurricular'
    check (kind in ('research', 'extracurricular', 'work', 'teaching', 'award', 'project', 'service')),
  title text not null check (length(title) between 1 and 300),
  organization text not null default '' check (length(organization) <= 300),
  url text check (public.is_http_url(url)),
  description text not null default '' check (length(description) <= 5000),
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  start_date date,
  end_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint activities_dates_check check (end_date is null or start_date is null or end_date >= start_date)
);

create table public.updates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null check (length(body) between 1 and 3000),
  url text check (public.is_http_url(url)),
  posted_on date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Planning --------------------------------------------------------------------

create table public.labs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  lab_name text not null check (length(lab_name) between 1 and 300),
  pi_name text not null default '' check (length(pi_name) <= 200),
  pi_email text check (pi_email ~ '^[^@\s]+@[^@\s]+$'),
  university text not null default '' check (length(university) <= 200),
  program text not null default '' check (length(program) <= 300),
  url text check (public.is_http_url(url)),
  summary text not null default '' check (length(summary) <= 2000),
  why_fit text not null default '' check (length(why_fit) <= 5000),
  notes text not null default '' check (length(notes) <= 10000),
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  status text not null default 'researching'
    check (status in ('researching', 'contacted', 'in_conversation', 'applying', 'submitted',
                      'interview', 'admitted', 'declined')),
  priority text not null default 'target' check (priority in ('dream', 'target', 'likely')),
  deadline date,
  application_url text check (public.is_http_url(application_url)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.lab_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  lab_id uuid not null,
  title text not null check (length(title) between 1 and 300),
  done boolean not null default false,
  due_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- The pair keeps a task from ever pointing at another user's lab.
  foreign key (lab_id, user_id) references public.labs (id, user_id) on delete cascade
);

create table public.recommenders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(name) between 1 and 200),
  role text not null default '' check (length(role) <= 300),
  email text check (email ~ '^[^@\s]+@[^@\s]+$'),
  relationship text not null default '' check (length(relationship) <= 1000),
  status text not null default 'considering'
    check (status in ('considering', 'asked', 'agreed', 'submitted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Same policy, grants, index and trigger for every table ----------------------

do $$
declare t text;
begin
  foreach t in array array['profiles', 'education', 'publications', 'activities', 'updates',
                           'labs', 'lab_tasks', 'recommenders'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "Owner only" on public.%I for all to authenticated
         using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format(
      'create trigger touch_updated_at before update on public.%I
         for each row execute function public.touch_updated_at()', t);
    if t <> 'profiles' then
      execute format('create index on public.%I (user_id)', t);
    end if;
  end loop;
end $$;

create index on public.lab_tasks (lab_id, user_id);

-- Every new account starts with a profile -------------------------------------

create function public.create_profile_for_new_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (user_id, name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name',
                                new.raw_user_meta_data ->> 'name', ''), 120));
  return new;
end $$;

revoke all on function public.create_profile_for_new_user() from public, anon, authenticated;

create trigger create_profile_for_new_user after insert on auth.users
  for each row execute function public.create_profile_for_new_user();

-- Account deletion. Tokens issued to agents carry a client_id claim, and an
-- agent must never be able to delete its user's account.

create function public.delete_own_account() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or (auth.jwt() ->> 'client_id') is not null then
    raise exception 'Only the account owner can delete an account' using errcode = '42501';
  end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;

-- Private files, stored as <user id>/<anything> --------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('files', 'files', false, 20971520,
        array['application/pdf', 'image/png', 'image/jpeg', 'image/webp']);

create policy "Owner reads files" on storage.objects for select to authenticated
  using (bucket_id = 'files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Owner adds files" on storage.objects for insert to authenticated
  with check (bucket_id = 'files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Owner replaces files" on storage.objects for update to authenticated
  using (bucket_id = 'files' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Owner deletes files" on storage.objects for delete to authenticated
  using (bucket_id = 'files' and (storage.foldername(name))[1] = (select auth.uid())::text);
