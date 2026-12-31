-- How students in a program are paid, which decides whether an applicant can go at all.
alter table public.programs
  add column funding text not null default 'unknown'
    check (funding in ('unknown', 'funded', 'advisor_funded', 'fellowship_expected', 'not_guaranteed', 'self_funded')),
  add column funding_details text not null default '' check (length(funding_details) <= 2000),
  add column funding_url text check (public.is_http_url(funding_url));

-- A program that has its funding filled in is kept when its last lab goes, like one with notes.
create or replace function public.drop_empty_program() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.program_id is not distinct from old.program_id then return null; end if;
  delete from public.programs p
  where p.id = old.program_id and p.user_id = old.user_id and p.url is null and p.notes = ''
    and p.funding = 'unknown' and p.funding_details = '' and p.funding_url is null
    and not exists (select 1 from public.labs where program_id = p.id)
    and not exists (select 1 from public.chance_estimates where program_id = p.id)
    and not exists (select 1 from public.pi_suggestions where program_id = p.id);
  return null;
end $$;
