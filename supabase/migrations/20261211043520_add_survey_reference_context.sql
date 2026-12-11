-- Show the participant which experience their survey was issued for.
create or replace function experiment_private.survey_payload(p_participant_id uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'id', s.id, 'version', s.version, 'answers', s.answers, 'scale', v.scale,
    'recommendation_node_id', s.node_id, 'error_code', e.error_code,
    'questions', (select jsonb_agg(q.value || jsonb_build_object('available', s.eligibility->(q.value->>'id')) order by q.ordinality)
      from jsonb_array_elements(v.questions) with ordinality as q)
  )
  from experiment_private.post_learning_surveys s
  join experiment_private.survey_versions v using (version)
  left join experiment_private.survey_errors e
    on (e.user_id, e.id) = (s.user_id, s.error_id) and e.origin = 'natural'
  where s.user_id = p_participant_id;
$$;
