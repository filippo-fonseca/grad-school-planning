-- Other addresses the person uses, such as a school email. The login email
-- stays in auth.users.
alter table public.profiles add column emails text[] not null default '{}'
  constraint profiles_emails_check check (
    cardinality(emails) <= 5 and array_to_string(emails, ' ') !~ '[<>"]' and length(array_to_string(emails, ' ')) <= 1300
  );
