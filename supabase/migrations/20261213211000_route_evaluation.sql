-- D-064. Registration remains on the operator-selected edition.
insert into experiment_private.survey_versions(version,active,questions,scale,required_consent_version)
select 'follow-up/5', false, questions || '[
  {"id":"initial_recommendation_fit","target":"initial_recommendation","section":"学習の出発点と順番",
   "text":"学習を始める前の知識や経験を考えると、最初におすすめされた『○○』は、学習の出発点として自分に合っていましたか。"},
  {"id":"learning_sequence_fit","target":"first_visits","section":"学習の出発点と順番",
   "text":"今回、各単元を初めて学んだ順番は、自分の理解の進み方に合っていましたか。"}
]'::jsonb, scale, 'follow-up-consent/6'
from experiment_private.survey_versions where version='follow-up/4';

-- Only displays after the initial assessment in this consent period qualify.
-- Display IDs are immutable. Retried requests do not change this marker.
alter table experiment_private.survey_displays add column assessment_scope uuid;
create function experiment_private.mark_assessed_display() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  select p.metrics_scope into new.assessment_scope
    from experiment_private.participants p
    join experiment_private.initial_assessments a on (a.user_id,a.scope)=(p.user_id,p.metrics_scope)
    where p.user_id=new.user_id and p.consent_version='follow-up-consent/6' and p.withdrawn_at is null;
  return new;
end;
$$;
revoke all on function experiment_private.mark_assessed_display() from public,anon,authenticated,service_role;
create trigger mark_assessed_display before insert on experiment_private.survey_displays
  for each row execute function experiment_private.mark_assessed_display();

alter table experiment_private.post_learning_surveys
  add column initial_display_id uuid,
  add column initial_node_id experiment_private.survey_node_id,
  add column first_visit_ids uuid[],
  add check ((initial_display_id is null)=(initial_node_id is null)),
  add foreign key (user_id,initial_display_id,initial_node_id)
    references experiment_private.survey_candidates(user_id,display_id,node_id);

create or replace function experiment_private.survey_version_for(p_user_id uuid) returns text
language sql stable security invoker set search_path = '' as $$
  select case
    when p.consent_version='follow-up-consent/6' then
      -- Only capture_signup_consent gates new signups. Keep issuing after rollback to /4.
      case when v.version in ('follow-up/4','follow-up/5') and p.metrics_scope is not null then 'follow-up/5' end
    when p.consent_version='follow-up-consent/5' then
      case when v.version in ('follow-up/4','follow-up/5') and p.metrics_scope is not null then 'follow-up/4' end
    when p.consent_version='follow-up-consent/4' then
      case when v.version in ('follow-up/3','follow-up/4','follow-up/5') and p.metrics_scope is not null then 'follow-up/3' end
    when v.version in ('follow-up/3','follow-up/4','follow-up/5') then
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
  select coalesce(experiment_private.survey_version_for(p_user_id) in ('follow-up/2','follow-up/3','follow-up/4','follow-up/5'), false);
$$;

create or replace function experiment_private.set_metrics_scope() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.consent_version in ('follow-up-consent/3','follow-up-consent/4','follow-up-consent/5','follow-up-consent/6') and new.consented_at is not null and new.withdrawn_at is null then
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
  if new.version in ('follow-up/2','follow-up/3','follow-up/4','follow-up/5') then
    select metrics_scope into new.metrics_scope from experiment_private.participants where user_id=new.user_id;
  end if;
  return new;
end;
$$;

create trigger require_route_survey_completion
  before insert on experiment_private.post_learning_surveys
  for each row when (new.version = 'follow-up/5')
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
    '{"version":"follow-up-consent/6","reflections":false}'::jsonb,
    '{"version":"follow-up-consent/6","reflections":true}'::jsonb,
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
    where active and version in ('follow-up/3','follow-up/4','follow-up/5') and required_consent_version = choice->>'version'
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
  ) || case when s.version='follow-up/5' then
    jsonb_build_object('initial_node_id',s.initial_node_id,'sequence_node_ids',(
      select coalesce(jsonb_agg(vv.node_id order by r.pos),'[]'::jsonb)
      from unnest(s.first_visit_ids) with ordinality as r(id,pos)
      join experiment_private.survey_visits vv on vv.user_id=s.user_id and vv.id=r.id))
    else '{}'::jsonb end
    || case when s.version in ('follow-up/4','follow-up/5') and e.id is not null then
    jsonb_build_object('error_origin',e.origin,'error_node_id',ev.node_id) else '{}'::jsonb end
    || case when s.metrics_scope=p.metrics_scope then
    jsonb_build_object('feedback_enabled',true,'feedback',s.feedback) else '{}'::jsonb end
  from experiment_private.post_learning_surveys s
  join experiment_private.participants p using(user_id)
  join experiment_private.survey_versions v using (version)
  left join experiment_private.survey_errors e
    on (e.user_id, e.id) = (s.user_id, s.error_id) and
      (e.origin='natural' or (s.version in ('follow-up/4','follow-up/5') and e.origin='seeded'))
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
  initial experiment_private.survey_candidates%rowtype;
  first_visits uuid[];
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
        and (origin='natural' or (form.version in ('follow-up/4','follow-up/5') and origin='seeded'))
      order by (origin='natural') desc, error_order desc limit 1;

    if form.version = 'follow-up/5' then
      select c.* into initial
        from experiment_private.survey_displays d
        join experiment_private.survey_candidates c on (c.user_id,c.display_id)=(d.user_id,d.id)
        join experiment_private.participants p on p.user_id=d.user_id
        where d.user_id=participant_id and d.assessment_scope=p.metrics_scope and c.startable
        order by d.display_order, c.position limit 1;

      select coalesce(array_agg(firsts.id order by firsts.visit_order),array[]::uuid[]) into first_visits
      from (
        select distinct on (v.node_id) v.id,v.visit_order
          from experiment_private.survey_visits v where v.user_id=participant_id
          order by v.node_id,v.visit_order
      ) firsts;
      if cardinality(first_visits)<2 then first_visits := array[]::uuid[]; end if;
    end if;

    -- Resolve eligibility and question references from the same locked snapshot.
    select jsonb_object_agg(q.id, case q.target
        when 'initial_recommendation' then initial.display_id is not null
        when 'first_visits' then cardinality(first_visits)>=2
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
      (user_id, version, display_id, node_id, visit_id, error_id, eligibility,
       initial_display_id, initial_node_id, first_visit_ids)
    values (participant_id, form.version, candidate.display_id, candidate.node_id, visit.id, practice_error.id,
      eligible_questions, initial.display_id, initial.node_id, first_visits);
    insert into experiment_private.survey_question_visits (user_id, question_id, visit_id)
    select participant_id, a.key, a.value::uuid from jsonb_each_text(question_anchors) a;
  end if;
  return experiment_private.survey_payload(participant_id);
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
  ) || case when exists (select from surveys where survey_version='follow-up/5') then
    jsonb_build_object(
      'manifest',jsonb_build_array(jsonb_build_object('schema_version','analysis/4','exported_at',statement_timestamp())),
      'route_references',coalesce((
        select jsonb_agg(to_jsonb(ref) order by ref.participant_id,ref.question_id,ref.position)
        from (
          select a.participant_id,s.id as survey_id,'initial_recommendation_fit' as question_id,
            1 as position,s.initial_node_id as node_id,s.initial_display_id as display_id,null::uuid as visit_id
          from active a join experiment_private.post_learning_surveys s using(user_id)
          where s.version='follow-up/5' and s.initial_display_id is not null
          union all
          select a.participant_id,s.id,'learning_sequence_fit',r.pos,v.node_id,null::uuid,v.id
          from active a join experiment_private.post_learning_surveys s using(user_id)
          cross join lateral unnest(s.first_visit_ids) with ordinality r(id,pos)
          join experiment_private.survey_visits v on (v.user_id,v.id)=(a.user_id,r.id)
          where s.version='follow-up/5'
        ) ref
      ),'[]'::jsonb)
    ) else '{}'::jsonb end into analysis;

  insert into experiment_private.research_operations (operator_id, action)
    values (operator_id, 'export');
  return analysis;
end;
$$;
