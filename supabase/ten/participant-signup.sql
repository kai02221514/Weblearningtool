begin;
set local lock_timeout = '3s';

-- TEN-08 only applies to the ten-chapter DB with the existing split consent records.
do $guard$
begin
  if public.experiment_catalog_version() is distinct from 'experiment-ten/v1'
    or (select required_consent_version from experiment_private.survey_versions
        where active and version = 'follow-up/5') is distinct from 'follow-up-consent/6'
    or not exists (
      select 1 from pg_trigger where tgrelid = 'auth.users'::regclass
        and tgname = 'capture_signup_consent' and tgenabled in ('O','A')
        and tgfoid = 'experiment_private.capture_signup_consent()'::regprocedure
    ) then
    raise exception using errcode = '55000', message = 'Expected the ten-chapter enrollment database';
  end if;
end;
$guard$;

-- Validate the exact choice. Never supply missing consent or change a negative response.
create function experiment_private.require_ten_signup_notice() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if (new.raw_user_meta_data -> 'signup_research_consent') is distinct from
    '{"version":"follow-up-consent/6","reflections":true,"catalog":"experiment-ten/v1","notice":"ten-prior/v1"}'::jsonb
  then
    raise exception using errcode = '22023', message = 'Current ten-chapter signup notice required';
  end if;

  -- Pass the original consent fields to the existing AFTER INSERT trigger.
  -- It validates the active form and records both timestamps atomically.
  new.raw_user_meta_data := new.raw_user_meta_data #- '{signup_research_consent,notice}';
  return new;
end;
$$;
revoke all on function experiment_private.require_ten_signup_notice() from public, anon, authenticated, service_role;

create trigger require_ten_signup_notice before insert on auth.users
for each row when (new.raw_user_meta_data ? 'signup_research_consent')
execute function experiment_private.require_ten_signup_notice();

-- Auth sets invited_at *after* inserting an invited user. Check unmarked
-- inserts at commit so admin invitations still work without enrollment.
create function experiment_private.require_ten_invitation() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if not exists (select from auth.users where id = new.id and invited_at is not null) then
    raise exception using errcode = '22023', message = 'Ten-chapter participation or invitation required';
  end if;
  return null;
end;
$$;
revoke all on function experiment_private.require_ten_invitation() from public, anon, authenticated, service_role;

create constraint trigger require_ten_invitation after insert on auth.users
deferrable initially deferred for each row
when ((new.raw_user_meta_data -> 'signup_research_consent') is null)
execute function experiment_private.require_ten_invitation();

commit;
