-- Estimated chances per program. The user's own agent does the research and
-- fills in a fixed worksheet. src/lib/chances.ts checks it and does the math.

alter table public.profiles
  add column applicant_notes text not null default '' check (length(applicant_notes) <= 5000),
  add column chances_auto_update boolean not null default true;

-- One row each time an agent sits down to work on the chances.
create table public.chance_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  status text not null default 'running' check (status in ('running', 'finished', 'stopped')),
  trigger text not null check (trigger in ('requested', 'profile_changed', 'plan_changed')),
  agent text not null default '' check (length(agent) <= 60),
  reason text not null default '' check (length(reason) <= 500),
  summary text not null default '' check (length(summary) <= 2000),
  program_ids uuid[] not null check (cardinality(program_ids) between 1 and 100),
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (id, user_id)
);
-- An agent works on one session at a time.
create unique index chance_sessions_one_running_idx on public.chance_sessions (user_id) where status = 'running';

create table public.chance_steps (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  session_id uuid not null,
  kind text not null check (kind in ('research', 'question', 'answer', 'decision', 'change', 'result', 'note')),
  body text not null check (length(body) between 1 and 1000),
  created_at timestamptz not null default now(),
  foreign key (session_id, user_id) references public.chance_sessions (id, user_id) on delete cascade
);
create index on public.chance_steps (session_id, user_id);

create table public.chance_estimates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  session_id uuid not null,
  program_id uuid not null,
  low smallint not null check (low between 1 and 95),
  likely smallint not null check (likely between low and 95),
  high smallint not null check (high between likely and 95),
  confidence text not null check (confidence in ('low', 'medium', 'high')),
  worksheet jsonb not null check (jsonb_typeof(worksheet) = 'object' and length(worksheet::text) <= 60000),
  -- What the profile looked like, to tell later what has changed since.
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  created_at timestamptz not null default now(),
  foreign key (session_id, user_id) references public.chance_sessions (id, user_id) on delete cascade,
  foreign key (program_id, user_id) references public.programs (id, user_id) on delete cascade,
  unique (session_id, program_id)
);
create index on public.chance_estimates (program_id, user_id, created_at desc);

-- Other PIs in a program who may suit the user better than the ones listed.
create table public.pi_suggestions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  program_id uuid not null,
  session_id uuid,
  status text not null default 'open' check (status in ('open', 'added', 'dismissed')),
  pi_name text not null check (length(pi_name) between 1 and 200),
  lab_name text not null check (length(lab_name) between 1 and 300),
  url text not null check (public.is_http_url(url)),
  summary text not null default '' check (length(summary) <= 2000),
  reason text not null check (length(reason) between 1 and 2000),
  taking_students text not null default 'unknown' check (taking_students in ('yes', 'no', 'unknown')),
  answer text not null default '' check (length(answer) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (program_id, user_id) references public.programs (id, user_id) on delete cascade,
  foreign key (session_id, user_id) references public.chance_sessions (id, user_id) on delete set null (session_id)
);
create unique index pi_suggestions_identity_idx on public.pi_suggestions (program_id, lower(pi_name));
create index on public.pi_suggestions (session_id, user_id);

create trigger touch_updated_at before update on public.pi_suggestions
  for each row execute function public.touch_updated_at();

do $$
declare t text;
begin
  foreach t in array array['chance_sessions', 'chance_steps', 'chance_estimates', 'pi_suggestions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "Owner only" on public.%I for all to authenticated
         using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    if t <> 'chance_sessions' then
      execute format('create index on public.%I (user_id)', t);
    end if;
  end loop;
end $$;
create index on public.chance_sessions (user_id, created_at desc);

-- Fixing a typo in a lab's program would otherwise leave the misspelled one
-- behind. A program goes away with its last lab only if it holds nothing else.
create function public.drop_empty_program() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.program_id is not distinct from old.program_id then return null; end if;
  delete from public.programs p
  where p.id = old.program_id and p.user_id = old.user_id and p.url is null and p.notes = ''
    and not exists (select 1 from public.labs where program_id = p.id)
    and not exists (select 1 from public.chance_estimates where program_id = p.id)
    and not exists (select 1 from public.pi_suggestions where program_id = p.id);
  return null;
end $$;

create trigger drop_empty_program after update or delete on public.labs
  for each row execute function public.drop_empty_program();
