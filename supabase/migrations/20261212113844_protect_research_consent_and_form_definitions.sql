-- A registered definition is stable for both issued tickets and research export.
-- Activating or retiring a version only changes its active flag.
create function experiment_private.preserve_survey_version_definition() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op <> 'UPDATE' then
    raise exception using errcode = '55000', message = 'Survey definitions are append-only';
  end if;
  if (to_jsonb(new) - 'active') is distinct from (to_jsonb(old) - 'active') then
    raise exception using errcode = '55000', message = 'Register a new survey definition version';
  end if;
  return new;
end;
$$;

revoke all on function experiment_private.preserve_survey_version_definition() from public, anon, authenticated, service_role;

create trigger preserve_survey_version_definition
  before update or delete on experiment_private.survey_versions
  for each row execute function experiment_private.preserve_survey_version_definition();

create trigger preserve_survey_versions_on_truncate
  before truncate on experiment_private.survey_versions
  for each statement execute function experiment_private.preserve_survey_version_definition();

create function experiment_private.require_effective_consent_dates() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  checked_at timestamptz := clock_timestamp();
begin
  if new.consented_at > checked_at or new.reflection_consented_at > checked_at then
    raise exception using errcode = '23514', message = 'Research consent dates cannot be in the future';
  end if;
  return new;
end;
$$;

revoke all on function experiment_private.require_effective_consent_dates() from public, anon, authenticated, service_role;

-- Check actual database time after the values are assigned, including callers
-- that use clock_timestamp() for a consent received during the statement.
create trigger require_effective_consent_dates
  before insert or update of consented_at, reflection_consented_at on experiment_private.participants
  for each row execute function experiment_private.require_effective_consent_dates();

-- Installing the trigger prevents new future dates. Stop if any earlier import
-- still contains them, leaving their status and recorded dates for review.
do $$
declare
  checked_at timestamptz := clock_timestamp();
begin
  if exists (
    select 1 from experiment_private.participants
    where consented_at > checked_at or reflection_consented_at > checked_at
  ) then
    raise exception using errcode = '23514', message = 'Review existing future research consent dates before applying this migration';
  end if;
end;
$$;
