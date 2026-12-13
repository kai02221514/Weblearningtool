-- D-061: same 17 questions, distinct reference policy. Activation is manual.
insert into experiment_private.survey_versions(version,active,questions,scale,required_consent_version)
select 'follow-up/4', false, questions, scale, 'follow-up-consent/5'
from experiment_private.survey_versions where version='follow-up/3';

-- Older participants keep their own questionnaire after the operator switches versions.
create or replace function experiment_private.survey_version_for(p_user_id uuid) returns text
language sql stable security invoker set search_path = '' as $$
  select case
    when p.consent_version='follow-up-consent/5' then
      case when v.version='follow-up/4' and p.metrics_scope is not null then 'follow-up/4' end
    when p.consent_version='follow-up-consent/4' then
      case when v.version in ('follow-up/3','follow-up/4') and p.metrics_scope is not null then 'follow-up/3' end
    when v.version in ('follow-up/3','follow-up/4') then
      case when p.consent_version in ('follow-up-consent/2','follow-up-consent/3')
        then 'follow-up/2' else 'follow-up/1' end
    when v.required_consent_version is null or v.required_consent_version=p.consent_version
      or (v.version='follow-up/2' and p.metrics_scope is not null) then v.version
    else 'follow-up/1' end
  from experiment_private.survey_versions v join experiment_private.participants p on p.user_id=p_user_id
  where v.active and p.consented_at is not null and p.withdrawn_at is null;
$$;

create or replace function experiment_private.survey_tracks_stages(p_user_id uuid) returns boolean
language sql stable security invoker set search_path = '' as $$
  select coalesce(experiment_private.survey_version_for(p_user_id) in ('follow-up/2','follow-up/3','follow-up/4'), false);
$$;

create or replace function experiment_private.set_metrics_scope() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.consent_version in ('follow-up-consent/3','follow-up-consent/4','follow-up-consent/5') and new.consented_at is not null and new.withdrawn_at is null then
    if tg_op = 'INSERT' or old.consent_version is distinct from new.consent_version
      or old.consented_at is distinct from new.consented_at or old.withdrawn_at is not null then
      new.metrics_scope := gen_random_uuid();
    else
      new.metrics_scope := old.metrics_scope;
    end if;
  else
    new.metrics_scope := null;
  end if;
  return new;
end;
$$;

create or replace function experiment_private.stamp_survey_scope() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.version in ('follow-up/2','follow-up/3','follow-up/4') then
    select metrics_scope into new.metrics_scope from experiment_private.participants where user_id=new.user_id;
  end if;
  return new;
end;
$$;

create or replace function experiment_private.require_revised_survey_completion()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  skip_intro boolean;
begin
  -- Require an explicit assessment in this consent period, but use the
  -- current diagnosis for the skip (the learner may have retaken it).
  select d.programming_experience = 'yes'
      and d.rule_confidence in ('partial', 'confident')
      and d.knowledge_concept = 'roles_correct'
    into skip_intro
    from experiment_private.participants p
    join experiment_private.initial_assessments a on a.user_id = p.user_id and a.scope = p.metrics_scope
    join experiment_private.diagnoses d on d.user_id = p.user_id
    where p.user_id = new.user_id and p.consent_version = (
      select required_consent_version from experiment_private.survey_versions where version = new.version
    )
      and p.consented_at is not null and p.withdrawn_at is null;

  -- As in the dashboard, the learner's own completions and the research
  -- copy can overlap. Check each required ID without copying personal data.
  if not found or exists (
    select 1 from unnest(array[
      'html-800','html-810','html-840','html-880','css-811','js-810','js-820','js-830'
    ]) as required(node_id)
    where not (required.node_id = 'html-800' and skip_intro)
      and not exists (select 1 from experiment_private.completions c
        where c.user_id = new.user_id and c.node_id = required.node_id)
      and not exists (select 1 from public.user_learning_completions c
        where c.user_id = new.user_id and c.node_id = required.node_id)
  ) then
    raise exception using errcode = 'PT409', message = 'Required learning is incomplete';
  end if;
  return new;
end;
$$;

create trigger require_support_survey_completion
  before insert on experiment_private.post_learning_surveys
  for each row when (new.version = 'follow-up/4')
  execute function experiment_private.require_revised_survey_completion();

create or replace function experiment_private.capture_signup_consent() returns trigger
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
    '{"version":"follow-up-consent/5","reflections":false}'::jsonb,
    '{"version":"follow-up-consent/5","reflections":true}'::jsonb,
    '{"version":"follow-up-consent/4","reflections":false}'::jsonb,
    '{"version":"follow-up-consent/4","reflections":true}'::jsonb
  ) then
    raise exception using errcode = '22023', message = 'Invalid signup consent';
  end if;

  -- Avoid accepting consent for an inactive instrument or silently skipping the
  -- initial assessment. A failure rolls back the entire signup transaction.
  perform 1 from experiment_private.survey_versions
    where active and version in ('follow-up/3','follow-up/4') and required_consent_version = choice->>'version'
    for share;
  if not found then
    raise exception using errcode = '55000', message = 'Research enrollment is unavailable';
  end if;

  accepted_at := clock_timestamp();
  share_reflections := (choice->>'reflections')::boolean;
  insert into experiment_private.participants (
    user_id, consent_version, consented_at, reflection_consent_version, reflection_consented_at
  ) values (
    new.id, choice->>'version', accepted_at,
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

create or replace function experiment_private.survey_payload(p_participant_id uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'id', s.id, 'version', s.version, 'answers', s.answers, 'scale', v.scale,
    'recommendation_node_id', s.node_id, 'error_code', e.error_code,
    'questions', (
      select jsonb_agg(q.value || jsonb_build_object('available', s.eligibility->(q.value->>'id'))
        || case when visit.id is null then '{}'::jsonb
          else jsonb_build_object('reference_node_id', visit.node_id) end order by q.ordinality)
      from jsonb_array_elements(v.questions) with ordinality as q
      left join experiment_private.survey_question_visits anchor
        on anchor.user_id = s.user_id and anchor.question_id = q.value->>'id'
      left join experiment_private.survey_visits visit
        on (visit.user_id, visit.id) = (anchor.user_id, anchor.visit_id)
    )
  ) || case when s.version='follow-up/4' and e.id is not null then
    jsonb_build_object('error_origin',e.origin,'error_node_id',ev.node_id) else '{}'::jsonb end
    || case when s.metrics_scope=p.metrics_scope then
    jsonb_build_object('feedback_enabled',true,'feedback',s.feedback) else '{}'::jsonb end
  from experiment_private.post_learning_surveys s
  join experiment_private.participants p using(user_id)
  join experiment_private.survey_versions v using (version)
  left join experiment_private.survey_errors e
    on (e.user_id, e.id) = (s.user_id, s.error_id) and
      (e.origin='natural' or (s.version='follow-up/4' and e.origin='seeded'))
  left join experiment_private.survey_visits ev on (ev.user_id,ev.id) = (e.user_id,e.visit_id)
  where s.user_id = p_participant_id;
$$;

create or replace function experiment_private.finish_survey_learning() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  participant_id uuid := experiment_private.lock_survey_participant();
  candidate experiment_private.survey_candidates%rowtype;
  visit experiment_private.survey_visits%rowtype;
  practice_error experiment_private.survey_errors%rowtype;
  form experiment_private.survey_versions%rowtype;
  eligible_questions jsonb;
  question_anchors jsonb;
begin
  if not exists (select 1 from experiment_private.post_learning_surveys where user_id = participant_id) then
    select * into strict form from experiment_private.survey_versions
      where version = experiment_private.survey_version_for(participant_id);
    select * into visit from experiment_private.survey_visits
      where user_id = participant_id and entry = 'recommendation' order by visit_order desc limit 1;
    if found then
      select * into candidate from experiment_private.survey_candidates
        where user_id = participant_id and display_id = visit.display_id and node_id = visit.node_id;
    else
      select c.* into candidate from experiment_private.survey_displays d
        join experiment_private.survey_candidates c on c.user_id = d.user_id and c.display_id = d.id
        where d.user_id = participant_id and c.startable order by d.display_order desc, c.position limit 1;
    end if;
    select * into practice_error from experiment_private.survey_errors
      where user_id = participant_id and (explanation_shown or review_shown)
        and (origin='natural' or (form.version='follow-up/4' and origin='seeded'))
      order by (origin='natural') desc, error_order desc limit 1;

    -- Resolve eligibility and question references from the same locked snapshot.
    select jsonb_object_agg(q.id, case q.target
        when 'recommendation' then candidate.display_id is not null
        when 'reason' then coalesce(cardinality(candidate.reasons) > 0, false)
        when 'completed_recommendation' then visit.completed_at is not null
        when 'explanation' then coalesce(practice_error.explanation_shown, false)
        when 'review' then coalesce(practice_error.review_shown, false)
        when 'learning_started' then exists (
          select 1 from experiment_private.survey_visits v where v.user_id = participant_id
        )
        else anchor.visit_id is not null end),
      coalesce(jsonb_object_agg(q.id, anchor.visit_id) filter (where anchor.visit_id is not null), '{}'::jsonb)
    into eligible_questions, question_anchors
    from jsonb_to_recordset(form.questions) q(id text, target text)
    left join lateral (
      select v.id as visit_id
      from experiment_private.survey_visits v
      where v.user_id = participant_id and (
        q.target = 'material_' || split_part(v.node_id::text, '-', 1)
        or ((q.target = 'practice_' || split_part(v.node_id::text, '-', 1) or q.target = 'reflection')
          and exists (select 1 from experiment_private.survey_visit_stages seen
            where (seen.user_id, seen.visit_id) = (v.user_id, v.id)
              and seen.stage = split_part(q.target, '_', 1)))
      )
      order by v.visit_order desc limit 1
    ) anchor on true;

    insert into experiment_private.post_learning_surveys
      (user_id, version, display_id, node_id, visit_id, error_id, eligibility)
    values (participant_id, form.version, candidate.display_id, candidate.node_id, visit.id, practice_error.id,
      eligible_questions);
    insert into experiment_private.survey_question_visits (user_id, question_id, visit_id)
    select participant_id, a.key, a.value::uuid from jsonb_each_text(question_anchors) a;
  end if;
  return experiment_private.survey_payload(participant_id);
end;
$$;
