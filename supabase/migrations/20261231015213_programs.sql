-- People apply to programs, not labs, and several labs can sit under one
-- program. A lab keeps its program's name as text. This table gives each
-- distinct program one row, and a trigger keeps the two in step, so the
-- website and agents can go on typing a program's name.

create table public.programs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(name) between 1 and 300),
  university text not null check (length(university) between 1 and 200),
  url text check (public.is_http_url(url)),
  notes text not null default '' check (length(notes) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create unique index programs_identity_idx on public.programs (user_id, lower(university), lower(name));

alter table public.labs
  add column pi_connection text not null default '' check (length(pi_connection) <= 2000),
  add column program_id uuid,
  add foreign key (program_id, user_id) references public.programs (id, user_id) on delete set null (program_id);
create index on public.labs (program_id, user_id);

alter table public.programs enable row level security;
create policy "Owner only" on public.programs for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.programs from anon, authenticated;
grant select, insert, update, delete on public.programs to authenticated;
create trigger touch_updated_at before update on public.programs
  for each row execute function public.touch_updated_at();

create function public.link_lab_to_program() returns trigger
language plpgsql set search_path = ''
as $$
declare
  found_id uuid;
begin
  if trim(new.university) = '' or trim(new.program) = '' then
    new.program_id := null;
    return new;
  end if;
  insert into public.programs (user_id, university, name)
  values (new.user_id, trim(new.university), trim(new.program))
  on conflict do nothing;
  select id into found_id from public.programs
  where user_id = new.user_id and lower(university) = lower(trim(new.university)) and lower(name) = lower(trim(new.program));
  new.program_id := found_id;
  return new;
end $$;

create trigger link_lab_to_program before insert or update of university, program on public.labs
  for each row execute function public.link_lab_to_program();

-- Renaming a program renames it on its labs.
create function public.rename_program_on_labs() returns trigger
language plpgsql set search_path = ''
as $$
begin
  update public.labs set university = new.university, program = new.name
  where program_id = new.id and user_id = new.user_id and (university, program) is distinct from (new.university, new.name);
  return new;
end $$;

create trigger rename_program_on_labs after update of university, name on public.programs
  for each row execute function public.rename_program_on_labs();

-- Labs saved before this migration get their programs.
update public.labs set program = program where program <> '' and university <> '';
