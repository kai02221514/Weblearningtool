-- Validate the issued form on first submission only. Existing submissions,
-- including historical missingness codes, are returned unchanged on retry.
create or replace function experiment_private.submit_post_learning_survey(p_id uuid, p_answers jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  participant_id uuid := experiment_private.lock_survey_participant();
  survey experiment_private.post_learning_surveys%rowtype;
  form experiment_private.survey_versions%rowtype;
begin
  select * into survey from experiment_private.post_learning_surveys where user_id = participant_id and id = p_id;
  if not found then
    raise exception using errcode = '42501', message = 'Survey access denied';
  end if;
  if survey.submitted_at is null then
    select * into strict form from experiment_private.survey_versions where version = survey.version;
    if jsonb_typeof(p_answers) is distinct from 'object' or p_answers = '{}'::jsonb then
      raise exception using errcode = '22023', message = 'Invalid survey answer';
    end if;
    if exists (
      select 1 from jsonb_each(survey.eligibility) e
      where e.value = 'true'::jsonb and not (p_answers ? e.key)
    ) or exists (
      select 1 from jsonb_each(p_answers) a
      where survey.eligibility->a.key is distinct from 'true'::jsonb
        or jsonb_typeof(a.value) <> 'number'
        or not exists (
          select 1 from jsonb_array_elements(form.questions) q
          cross join lateral jsonb_array_elements(coalesce(nullif(q->'scale', 'null'::jsonb), form.scale)) s
          where q->>'id' = a.key and s->'value' = a.value
        )
    ) then
      raise exception using errcode = '22023', message = 'Invalid survey answer';
    end if;
    update experiment_private.post_learning_surveys set
      answers = (select jsonb_object_agg(e.key, case when e.value = 'true'::jsonb
        then p_answers->e.key else '"not_applicable"'::jsonb end)
        from jsonb_each(survey.eligibility) e),
      submitted_at = statement_timestamp()
      where user_id = participant_id;
  end if;
  return experiment_private.survey_payload(participant_id);
end;
$$;
