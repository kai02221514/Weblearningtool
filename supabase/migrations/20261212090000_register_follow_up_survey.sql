-- Register the review-ready definition without changing the active questionnaire.
alter table experiment_private.survey_versions
  add column required_consent_version text
  check (required_consent_version is null or length(btrim(required_consent_version)) > 0);

with difficulty_scale(value) as (
  values ('[
    {"value":1,"label":"易しすぎた"},
    {"value":2,"label":"やや易しかった"},
    {"value":3,"label":"ちょうどよかった"},
    {"value":4,"label":"やや難しかった"},
    {"value":5,"label":"難しすぎた"}
  ]'::jsonb)
), languages(code, label, position) as (
  values ('html', 'HTML', 1), ('css', 'CSS', 2), ('js', 'JavaScript', 3)
), difficulty_questions as (
  select jsonb_agg(jsonb_build_object(
    'id', kind.target || '_difficulty_' || languages.code,
    'target', kind.target || '_' || languages.code,
    'section', '教材・実践課題の難しさ',
    'text', format(kind.template, languages.label),
    'scale', difficulty_scale.value
  ) order by kind.position, languages.position) as questions
  from languages cross join difficulty_scale
  cross join (values
    ('material', '最後に開いた%s単元の教材の難しさは、どう感じましたか。', 1),
    ('practice', '最後に開いた%sの実践課題の難しさは、どう感じましたか。', 2)
  ) as kind(target, template, position)
)
insert into experiment_private.survey_versions (version, active, questions, scale, required_consent_version)
select 'follow-up/2', false,
  (select jsonb_agg(q.value || jsonb_build_object(
    'section', case when q.ordinality <= 4 then '推薦について' else 'エラー支援について' end
  ) order by q.ordinality)
  from jsonb_array_elements(old.questions) with ordinality as q)
  || difficulty_questions.questions
  || '[
    {"id":"reflection_understanding","target":"reflection","section":"振り返り・今後の学習",
     "text":"振り返り画面は、自分がどこまで理解できているか確かめる手がかりになりましたか。"},
    {"id":"reflection_next_action","target":"reflection","section":"振り返り・今後の学習",
     "text":"振り返り画面は、次に何をするかを具体的に決める手がかりになりましたか。"},
    {"id":"continuation_intent","target":"learning_started","section":"振り返り・今後の学習",
     "text":"同じような内容を学ぶ機会があれば、この学習方法をまた使いたいと思いますか。"}
  ]'::jsonb,
  old.scale, 'follow-up-consent/2'
from experiment_private.survey_versions old cross join difficulty_questions
where old.version = 'follow-up/1';

create table experiment_private.survey_visit_stages (
  user_id uuid not null,
  visit_id uuid not null,
  stage text not null check (stage in ('quiz', 'practice', 'reflection')),
  primary key (user_id, visit_id, stage),
  foreign key (user_id, visit_id)
    references experiment_private.survey_visits (user_id, id) on delete cascade
);

create table experiment_private.survey_question_visits (
  user_id uuid not null references experiment_private.post_learning_surveys (user_id) on delete cascade,
  question_id text not null,
  visit_id uuid not null,
  primary key (user_id, question_id),
  foreign key (user_id, visit_id)
    references experiment_private.survey_visits (user_id, id) on delete cascade
);

alter table experiment_private.survey_visit_stages enable row level security;
alter table experiment_private.survey_question_visits enable row level security;
revoke all on experiment_private.survey_visit_stages, experiment_private.survey_question_visits
  from public, anon, authenticated, service_role;

-- Shared version resolution for stage writes and issuance. Use v1 if the
-- active version requires consent the learner lacks. No active version stops issuance.
create function experiment_private.survey_version_for(p_user_id uuid) returns text
language sql stable security invoker set search_path = '' as $$
  select case
    when v.required_consent_version is null or v.required_consent_version = p.consent_version then v.version
    else 'follow-up/1'
  end
  from experiment_private.survey_versions v
  join experiment_private.participants p on p.user_id = p_user_id
  where v.active and p.consented_at is not null and p.withdrawn_at is null;
$$;

revoke all on function experiment_private.survey_version_for(uuid) from public, anon, authenticated, service_role;

create or replace function experiment_private.read_progress()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  participant_id uuid := experiment_private.require_active_participant();
begin
  return jsonb_build_object(
    'diagnosis', (select jsonb_build_object(
      'programming_experience', programming_experience,
      'rule_confidence', rule_confidence,
      'knowledge_concept', knowledge_concept
    ) from experiment_private.diagnoses where user_id = participant_id),
    'survey_stage_tracking', coalesce(experiment_private.survey_version_for(participant_id) = 'follow-up/2', false)
      and not exists (select 1 from experiment_private.post_learning_surveys where user_id = participant_id),
    'completed_node_ids', coalesce((select jsonb_agg(node_id order by node_id)
      from experiment_private.completions where user_id = participant_id), '[]'::jsonb)
  );
end;
$$;

create or replace function experiment_private.log_survey_event(p_kind text, p_id uuid, p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  participant_id uuid := experiment_private.lock_survey_participant();
  visit experiment_private.survey_visits%rowtype;
  candidate_id uuid;
begin
  if exists (select 1 from experiment_private.post_learning_surveys where user_id = participant_id) then
    raise exception using errcode = 'PT409', message = 'Learning has ended';
  end if;
  if p_kind = 'display' then
    if jsonb_typeof(p_data->'candidates') is distinct from 'array'
      or jsonb_array_length(p_data->'candidates') not between 1 and 3 then
      raise exception using errcode = '22023', message = 'Invalid candidates';
    end if;
    insert into experiment_private.survey_displays (user_id, id, route_version, catalog_version, data_version)
      values (participant_id, p_id, p_data->>'route_version', p_data->>'catalog_version', p_data->>'data_version')
      on conflict (user_id, id) do nothing;
    if found then
      insert into experiment_private.survey_candidates (user_id, display_id, node_id, position, startable, reasons)
        select participant_id, p_id, c.node_id, c.position, c.startable, c.reasons
        from jsonb_to_recordset(p_data->'candidates') as c(node_id text, position smallint, startable boolean, reasons text[]);
    end if;
  elsif p_kind = 'start' then
    candidate_id := (p_data->>'display_id')::uuid;
    if candidate_id is not null and not exists (
      select 1 from experiment_private.survey_candidates
      where user_id = participant_id and display_id = candidate_id and node_id = p_data->>'node_id' and startable
    ) then
      raise exception using errcode = '22023', message = 'Recommendation is unavailable';
    end if;
    insert into experiment_private.survey_visits (user_id, id, node_id, entry, display_id)
      values (participant_id, p_id, p_data->>'node_id', p_data->>'entry', candidate_id)
      on conflict (user_id, id) do nothing;
  elsif p_kind = 'complete' then
    update experiment_private.survey_visits set completed_at = statement_timestamp()
      where user_id = participant_id and id = p_id and completed_at is null
      returning * into visit;
    if found then
      perform experiment_private.complete_unit(visit.node_id);
    elsif not exists (select 1 from experiment_private.survey_visits where user_id = participant_id and id = p_id) then
      raise exception using errcode = '22023', message = 'Learning visit is unavailable';
    end if;
  elsif p_kind = 'stage' then
    if experiment_private.survey_version_for(participant_id) is distinct from 'follow-up/2' then
      raise exception using errcode = '42501', message = 'Experiment stage recording access denied';
    end if;
    if jsonb_typeof(p_data) is distinct from 'object'
      or p_data is distinct from jsonb_build_object('stage', p_data->>'stage')
      or not coalesce(p_data->>'stage' in ('quiz', 'practice', 'reflection'), false) then
      raise exception using errcode = '22023', message = 'Invalid learning stage';
    end if;
    if not exists (select 1 from experiment_private.survey_visits
      where user_id = participant_id and id = p_id) then
      raise exception using errcode = '22023', message = 'Learning visit is unavailable';
    end if;
    insert into experiment_private.survey_visit_stages (user_id, visit_id, stage)
      values (participant_id, p_id, p_data->>'stage')
      on conflict (user_id, visit_id, stage) do nothing;
  elsif p_kind = 'error' then
    select * into visit from experiment_private.survey_visits
      where user_id = participant_id and id = (p_data->>'visit_id')::uuid;
    if not found or not coalesce(
      (visit.node_id::text, p_data->>'error_code') in (
        ('html-021', 'E_HTML_INVALID_NESTING'),
        ('css-011', 'E_CSS_SYNTAX_MISSING_SEMICOLON'),
        ('html-880', 'E_EXP_FORM_INPUT_NAME'),
        ('css-811', 'E_EXP_CSS_DECLARATION_SEPARATOR'),
        ('js-810', 'E_EXP_JS_DOM_SELECTOR'),
        ('js-820', 'E_EXP_JS_EVENT_BINDING'),
        ('js-820', 'E_EXP_JS_PREVENT_DEFAULT'),
        ('js-830', 'E_EXP_JS_FORMDATA_KEY'),
        ('js-830', 'E_EXP_JS_HTML_OUTPUT')
      ), false
    ) then
      raise exception using errcode = '22023', message = 'Error is unavailable';
    end if;
    insert into experiment_private.survey_errors as stored
      (user_id, id, visit_id, error_code, origin, explanation_shown, review_shown)
      values (participant_id, p_id, visit.id, p_data->>'error_code', p_data->>'origin',
        (p_data->>'explanation_shown')::boolean, (p_data->>'review_shown')::boolean)
      on conflict (user_id, id) do update set
        explanation_shown = stored.explanation_shown or excluded.explanation_shown,
        review_shown = stored.review_shown or excluded.review_shown
      where stored.visit_id = excluded.visit_id and stored.error_code = excluded.error_code
        and stored.origin = excluded.origin;
  else
    raise exception using errcode = '22023', message = 'Invalid survey event';
  end if;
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
  )
  from experiment_private.post_learning_surveys s
  join experiment_private.survey_versions v using (version)
  left join experiment_private.survey_errors e
    on (e.user_id, e.id) = (s.user_id, s.error_id) and e.origin = 'natural'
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
      where user_id = participant_id and origin = 'natural' and (explanation_shown or review_shown)
      order by error_order desc limit 1;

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
    if jsonb_typeof(p_answers) is distinct from 'object' then
      raise exception using errcode = '22023', message = 'Invalid survey answer';
    end if;
    if exists (
      select 1 from jsonb_each(p_answers) a
      where survey.eligibility->a.key is distinct from 'true'::jsonb
        or (a.value not in ('"unseen"'::jsonb, '"unanswered"'::jsonb)
          and not exists (
            select 1 from jsonb_array_elements(form.questions) q
            cross join lateral jsonb_array_elements(coalesce(nullif(q->'scale', 'null'::jsonb), form.scale)) s
            where q->>'id' = a.key and s->'value' = a.value
          ))
    ) then
      raise exception using errcode = '22023', message = 'Invalid survey answer';
    end if;
    update experiment_private.post_learning_surveys set
      answers = (select jsonb_object_agg(e.key, case when e.value = 'true'::jsonb
        then coalesce(p_answers->e.key, '"unanswered"'::jsonb) else '"not_applicable"'::jsonb end)
        from jsonb_each(survey.eligibility) e),
      submitted_at = statement_timestamp()
      where user_id = participant_id;
  end if;
  return experiment_private.survey_payload(participant_id);
end;
$$;
