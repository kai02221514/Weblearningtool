-- Keep the existing research-only endpoint, authorization and withdrawal boundary.
-- Export fixed question references and consented stage rows under analysis/2.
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
    'manifest', jsonb_build_array(jsonb_build_object('schema_version', 'analysis/2', 'exported_at', statement_timestamp())),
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
        'entry', v.entry, 'display_id', v.display_id, 'completed', v.completed, 'visit_sequence', v.sequence_number)
        order by v.participant_id, v.sequence_number)
      from (
        select a.participant_id, event.id, event.node_id, event.entry, event.display_id,
          event.completed_at is not null as completed,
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
