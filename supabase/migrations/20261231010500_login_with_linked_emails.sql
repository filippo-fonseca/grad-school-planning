-- Any email listed on a profile also works for logging in. Supabase Auth knows
-- one email per account, so the site trades a linked email and the right
-- password for the main email, then logs in with that.
--
-- Linked emails aren't verified, so they are only another name for the account:
-- listing someone else's address gives no access to anything of theirs, and
-- doesn't stop them from using it.

update public.profiles set emails = array(select lower(e) from unnest(emails) with ordinality as list(e, n) order by n)
where emails <> '{}';

create index profiles_emails_idx on public.profiles using gin (emails);

-- Wrong passwords per linked email. Supabase's own limits don't see these.
create table public.login_failures (
  email text not null,
  failed_at timestamptz not null default now()
);
create index on public.login_failures (email, failed_at);
alter table public.login_failures enable row level security;
revoke all on public.login_failures from anon, authenticated;

create function public.main_email_for_login(linked_email text, password text) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  wanted text := lower(trim(linked_email));
  found text;
  candidate record;
begin
  if wanted is null or password is null or length(wanted) > 254 or length(password) > 200 then
    return null;
  end if;
  -- One guess at a time per email, so parallel requests can't slip past the limit.
  perform pg_advisory_xact_lock(hashtextextended(wanted, 0));
  delete from public.login_failures where failed_at < now() - interval '15 minutes';
  if (select count(*) from public.login_failures where email = wanted) >= 10 then
    return null;
  end if;

  if not exists (select 1 from public.profiles where emails @> array[wanted]) then
    -- Takes as long as a real check, so timing doesn't reveal which emails are linked.
    perform extensions.crypt(password, extensions.gen_salt('bf', 10));
    return null;
  end if;

  -- A loop, because a join may check the password of every account in the database.
  for candidate in
    select u.email, u.encrypted_password as hash
    from public.profiles p join auth.users u on u.id = p.user_id
    where p.emails @> array[wanted] and u.encrypted_password <> ''
    order by p.created_at
  loop
    if candidate.hash = extensions.crypt(password, candidate.hash) then
      found := candidate.email;
      exit;
    end if;
  end loop;

  if found is null then
    insert into public.login_failures (email) values (wanted);
  end if;
  return found;
end $$;

revoke all on function public.main_email_for_login(text, text) from public;
-- Visitors who are logging in have no session yet.
grant execute on function public.main_email_for_login(text, text) to anon, authenticated;
