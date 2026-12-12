-- Content identities belong to the actual opened visit, including list/support visits.
-- Null means the visit predates this metadata or its client did not supply the edition.
alter table experiment_private.survey_visits
  add column material_version text check (material_version ~ '^[a-z0-9][a-z0-9/._-]{0,63}$'),
  add column question_set_version text check (question_set_version ~ '^[a-z0-9][a-z0-9/._-]{0,63}$');

comment on column experiment_private.survey_visits.question_set_version is
  'Question set offered for this unit. Actual quiz screen exposure is recorded separately.';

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
    if jsonb_typeof(p_data->'material_version') not in ('string', 'null')
      or jsonb_typeof(p_data->'question_set_version') not in ('string', 'null') then
      raise exception using errcode = '22023', message = 'Invalid visit version';
    end if;
    insert into experiment_private.survey_visits
      (user_id, id, node_id, entry, display_id, material_version, question_set_version)
      values (participant_id, p_id, p_data->>'node_id', p_data->>'entry', candidate_id,
        p_data->>'material_version', p_data->>'question_set_version')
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

create or replace function experiment_private.export_analysis() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  operator_id uuid := experiment_private.require_research_operator();
  analysis jsonb;
begin
  -- Use the same participant row locks as withdrawal and participant writes.
  -- All CSV tables come from this one database snapshot.
  with active as materialized (
    select p.user_id, ids.participant_id
    from experiment_private.participants p
    join experiment_private.research_participant_ids ids using (user_id)
    where p.consented_at is not null and p.withdrawn_at is null
    order by p.user_id
    for share of p
  ),
  surveys as materialized (
    select a.participant_id, s.id as survey_id, s.version as survey_version,
      s.display_id, s.node_id, s.visit_id, s.error_id, s.submitted_at is not null as submitted,
      s.eligibility, s.answers
    from active a join experiment_private.post_learning_surveys s using (user_id)
  )
  select jsonb_build_object(
    'manifest', jsonb_build_array(jsonb_build_object('schema_version', 'analysis/3', 'exported_at', statement_timestamp())),
    'participants', coalesce((
      select jsonb_agg(jsonb_build_object('participant_id', participant_id) order by participant_id) from active
    ), '[]'::jsonb),
    'displays', coalesce((
      select jsonb_agg(jsonb_build_object('participant_id', d.participant_id, 'display_id', d.id,
        'route_version', d.route_version, 'catalog_version', d.catalog_version, 'data_version', d.data_version,
        'display_sequence', d.sequence_number) order by d.participant_id, d.sequence_number)
      from (
        select a.participant_id, event.id, event.route_version, event.catalog_version, event.data_version,
          row_number() over (partition by a.participant_id order by event.display_order) as sequence_number
        from active a join experiment_private.survey_displays event using (user_id)
      ) d
    ), '[]'::jsonb),
    'candidates', coalesce((
      select jsonb_agg(jsonb_build_object('participant_id', a.participant_id, 'display_id', c.display_id,
        'node_id', c.node_id, 'position', c.position, 'startable', c.startable, 'reason_codes', c.reasons)
        order by a.participant_id, d.display_order, c.position)
      from active a join experiment_private.survey_displays d using (user_id)
      join experiment_private.survey_candidates c on (c.user_id, c.display_id) = (d.user_id, d.id)
    ), '[]'::jsonb),
    'visits', coalesce((
      select jsonb_agg(jsonb_build_object('participant_id', v.participant_id, 'visit_id', v.id, 'node_id', v.node_id,
        'entry', v.entry, 'display_id', v.display_id, 'completed', v.completed, 'visit_sequence', v.sequence_number,
        'material_version', v.material_version, 'question_set_version', v.question_set_version)
        order by v.participant_id, v.sequence_number)
      from (
        select a.participant_id, event.id, event.node_id, event.entry, event.display_id,
          event.material_version, event.question_set_version, event.completed_at is not null as completed,
          row_number() over (partition by a.participant_id order by event.visit_order) as sequence_number
        from active a join experiment_private.survey_visits event using (user_id)
      ) v
    ), '[]'::jsonb),
    'visit_stages', coalesce((
      select jsonb_agg(jsonb_build_object('participant_id', a.participant_id, 'visit_id', reached.visit_id,
        'stage', reached.stage) order by a.participant_id, v.visit_order, reached.stage)
      from active a join experiment_private.survey_visits v using (user_id)
      join experiment_private.survey_visit_stages reached on (reached.user_id, reached.visit_id) = (v.user_id, v.id)
    ), '[]'::jsonb),
    'errors', coalesce((
      select jsonb_agg(jsonb_build_object('participant_id', a.participant_id, 'error_id', e.id, 'visit_id', e.visit_id,
        'error_code', e.error_code, 'origin', e.origin, 'explanation_shown', e.explanation_shown, 'review_shown', e.review_shown)
        order by a.participant_id, e.error_order)
      from active a join experiment_private.survey_errors e using (user_id)
    ), '[]'::jsonb),
    'surveys', coalesce((
      select jsonb_agg((to_jsonb(s) - 'eligibility') - 'answers' order by s.participant_id) from surveys s
    ), '[]'::jsonb),
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object('survey_version', v.version, 'question_id', q.value->>'id',
        'position', q.ordinality, 'question_text', q.value->>'text', 'target', q.value->>'target',
        'section', q.value->>'section', 'scale', coalesce(nullif(q.value->'scale', 'null'::jsonb), v.scale))
        order by v.version, q.ordinality)
      from experiment_private.survey_versions v
      cross join lateral jsonb_array_elements(v.questions) with ordinality q
      where exists (select 1 from surveys s where s.survey_version = v.version)
    ), '[]'::jsonb),
    'answers', coalesce((
      select jsonb_agg(jsonb_build_object('participant_id', s.participant_id, 'survey_id', s.survey_id,
        'survey_version', s.survey_version, 'question_id', q.value->>'id',
        'reference_visit_id', question_visit.visit_id,
        'state', case when s.eligibility->(q.value->>'id') is distinct from 'true'::jsonb then 'not_applicable'
          when not s.submitted then 'unsubmitted'
          when jsonb_typeof(s.answers->(q.value->>'id')) = 'number' then 'answered'
          else s.answers->>(q.value->>'id') end,
        'score', case when jsonb_typeof(s.answers->(q.value->>'id')) = 'number'
          then s.answers->(q.value->>'id') end)
        order by s.participant_id, q.ordinality)
      from surveys s
      join experiment_private.survey_versions v on v.version = s.survey_version
      join active a on a.participant_id = s.participant_id
      cross join lateral jsonb_array_elements(v.questions) with ordinality q
      left join experiment_private.survey_question_visits question_visit
        on question_visit.user_id = a.user_id and question_visit.question_id = q.value->>'id'
    ), '[]'::jsonb)
  ) into analysis;

  insert into experiment_private.research_operations (operator_id, action)
    values (operator_id, 'export');
  return analysis;
end;
$$;
