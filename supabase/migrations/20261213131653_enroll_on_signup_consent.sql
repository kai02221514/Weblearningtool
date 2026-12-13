-- The marker is a one-time answer from the signup form. Never consult Auth
-- metadata or JWT claims for participation, authorization or withdrawal.
create function experiment_private.capture_signup_consent() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  choice jsonb := new.raw_user_meta_data -> 'signup_research_consent';
  accepted_at timestamptz;
  share_reflections boolean;
begin
  if new.invited_at is not null or new.is_anonymous or new.is_sso_user
    or nullif(btrim(new.email), '') is null or nullif(new.encrypted_password, '') is null
    or coalesce(new.raw_app_meta_data->>'provider', 'email') <> 'email' then
    raise exception using errcode = '22023', message = 'Email signup required for research consent';
  end if;
  if choice is null or choice not in (
    '{"version":"follow-up-consent/4","reflections":false}'::jsonb,
    '{"version":"follow-up-consent/4","reflections":true}'::jsonb
  ) then
    raise exception using errcode = '22023', message = 'Invalid signup consent';
  end if;

  -- Avoid accepting consent for an inactive instrument or silently skipping the
  -- initial assessment. A failure rolls back the entire signup transaction.
  perform 1 from experiment_private.survey_versions
    where active and version = 'follow-up/3' and required_consent_version = 'follow-up-consent/4'
    for share;
  if not found then
    raise exception using errcode = '55000', message = 'Research enrollment is unavailable';
  end if;

  accepted_at := clock_timestamp();
  share_reflections := (choice->>'reflections')::boolean;
  insert into experiment_private.participants (
    user_id, consent_version, consented_at, reflection_consent_version, reflection_consented_at
  ) values (
    new.id, 'follow-up-consent/4', accepted_at,
    case when share_reflections then 'metacognition-consent/1' end,
    case when share_reflections then accepted_at end
  );
  if not exists (
    select 1 from experiment_private.participants p
      join experiment_private.research_participant_ids i using (user_id)
      where p.user_id = new.id and p.metrics_scope is not null
  ) then
    raise exception using errcode = '55000', message = 'Incomplete research enrollment';
  end if;
  return new;
end;
$$;
revoke all on function experiment_private.capture_signup_consent() from public, anon, authenticated, service_role;

-- This runs before create_profile_after_auth_user in the same transaction.
create trigger capture_signup_consent after insert on auth.users
for each row when (new.raw_user_meta_data ? 'signup_research_consent')
execute function experiment_private.capture_signup_consent();

-- The existing profile trigger removes display_name with an UPDATE during
-- signup. Strip the marker in that UPDATE and in any later metadata edits.
create function experiment_private.strip_signup_consent() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  new.raw_user_meta_data := new.raw_user_meta_data - 'signup_research_consent';
  return new;
end;
$$;
revoke all on function experiment_private.strip_signup_consent() from public, anon, authenticated, service_role;

create trigger strip_signup_consent before update of raw_user_meta_data on auth.users
for each row when (new.raw_user_meta_data ? 'signup_research_consent')
execute function experiment_private.strip_signup_consent();
