-- D-058: opt-in only. A new consent period never inherits data from an earlier one.
alter table experiment_private.participants add column metrics_scope uuid;
alter table experiment_private.post_learning_surveys
  add column metrics_scope uuid,
  add column feedback text check (char_length(feedback) <= 1000);

create function experiment_private.set_metrics_scope() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.consent_version = 'follow-up-consent/3' and new.consented_at is not null and new.withdrawn_at is null then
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
create trigger set_metrics_scope before insert or update on experiment_private.participants
  for each row execute function experiment_private.set_metrics_scope();

-- Reuse the numeric instrument and its anchors. Only the supplement is new.
create or replace function experiment_private.survey_version_for(p_user_id uuid) returns text
language sql stable security invoker set search_path = '' as $$
  select case when v.required_consent_version is null or v.required_consent_version = p.consent_version
    or (v.version = 'follow-up/2' and p.metrics_scope is not null) then v.version else 'follow-up/1' end
  from experiment_private.survey_versions v join experiment_private.participants p on p.user_id=p_user_id
  where v.active and p.consented_at is not null and p.withdrawn_at is null;
$$;

create function experiment_private.stamp_survey_scope() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.version = 'follow-up/2' then
    select metrics_scope into new.metrics_scope from experiment_private.participants where user_id=new.user_id;
  end if;
  return new;
end;
$$;
create trigger stamp_survey_scope before insert on experiment_private.post_learning_surveys
  for each row execute function experiment_private.stamp_survey_scope();

create table experiment_private.initial_assessments (
  user_id uuid references experiment_private.participants on delete cascade,
  scope uuid not null,
  experience text not null,
  confidence text not null,
  concept text not null,
  primary key(user_id, scope)
);

create table experiment_private.learning_metrics (
  user_id uuid references experiment_private.participants on delete cascade,
  scope uuid not null,
  id uuid not null,
  seq bigint generated always as identity,
  visit_id uuid,
  kind text not null,
  payload jsonb not null,
  primary key(user_id,id),
  foreign key (user_id,visit_id) references experiment_private.survey_visits(user_id,id) on delete cascade
);
create index learning_metrics_visit on experiment_private.learning_metrics(user_id,visit_id,seq);

create table experiment_private.activity_leases (
  user_id uuid primary key references experiment_private.participants on delete cascade,
  scope uuid not null,
  visit_id uuid not null,
  session_id uuid not null,
  checkpoint timestamptz not null
);
alter table experiment_private.learning_metrics enable row level security;
alter table experiment_private.activity_leases enable row level security;
alter table experiment_private.initial_assessments enable row level security;
revoke all on experiment_private.learning_metrics, experiment_private.activity_leases,
  experiment_private.initial_assessments from public, anon, authenticated, service_role;
revoke all on function experiment_private.set_metrics_scope(), experiment_private.stamp_survey_scope()
  from public, anon, authenticated, service_role;

-- Only an explicit post-consent answer can create this snapshot. Automatic
-- synchronization of the personal diagnosis still uses the original RPC.
create function experiment_private.answer_initial_assessment(
  p_scope uuid,p_programming_experience text,p_rule_confidence text,p_knowledge_concept text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  learner uuid := experiment_private.lock_survey_participant();
begin
  if not exists (select 1 from experiment_private.participants
      where user_id=learner and metrics_scope=p_scope and experiment_private.survey_version_for(learner)='follow-up/2')
    or left(p_knowledge_concept,6)<>'roles_' then
    raise exception using errcode='42501',message='Metrics consent required';
  end if;
  perform experiment_private.save_diagnosis(p_programming_experience,p_rule_confidence,p_knowledge_concept);
  insert into experiment_private.initial_assessments
    values(learner,p_scope,p_programming_experience,p_rule_confidence,p_knowledge_concept)
    on conflict do nothing;
end;
$$;
create function public.answer_initial_assessment(
  p_scope uuid,p_programming_experience text,p_rule_confidence text,p_knowledge_concept text
) returns void language sql security invoker set search_path = '' as $$
  select experiment_private.answer_initial_assessment(p_scope,p_programming_experience,p_rule_confidence,p_knowledge_concept);
$$;
revoke all on function experiment_private.answer_initial_assessment(uuid,text,text,text),
  public.answer_initial_assessment(uuid,text,text,text) from public,anon,authenticated,service_role;
grant execute on function experiment_private.answer_initial_assessment(uuid,text,text,text),
  public.answer_initial_assessment(uuid,text,text,text) to authenticated;

create or replace function experiment_private.read_progress()
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  participant_id uuid := experiment_private.require_active_participant();
  issued boolean := exists (
    select 1 from experiment_private.post_learning_surveys where user_id = participant_id
  );
begin
  return jsonb_build_object(
    'diagnosis', (select jsonb_build_object(
      'programming_experience', programming_experience,
      'rule_confidence', rule_confidence,
      'knowledge_concept', knowledge_concept
    ) from experiment_private.diagnoses where user_id = participant_id),
    'survey_issued', issued,
    'survey_stage_tracking', not issued
      and coalesce(experiment_private.survey_version_for(participant_id) = 'follow-up/2', false),
    'completed_node_ids', coalesce((select jsonb_agg(node_id order by node_id)
      from experiment_private.completions where user_id = participant_id), '[]'::jsonb)
  ) || coalesce((select jsonb_build_object(
      'metrics_scope', p.metrics_scope,
      'needs_initial_assessment', not exists (select 1 from experiment_private.initial_assessments a
        where a.user_id=p.user_id and a.scope=p.metrics_scope))
    from experiment_private.participants p where p.user_id=participant_id and not issued
      and p.metrics_scope is not null and experiment_private.survey_version_for(participant_id)='follow-up/2'), '{}'::jsonb);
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
  ) || case when s.metrics_scope=p.metrics_scope then
    jsonb_build_object('feedback_enabled',true,'feedback',s.feedback) else '{}'::jsonb end
  from experiment_private.post_learning_surveys s
  join experiment_private.participants p using(user_id)
  join experiment_private.survey_versions v using (version)
  left join experiment_private.survey_errors e
    on (e.user_id, e.id) = (s.user_id, s.error_id) and e.origin = 'natural'
  where s.user_id = p_participant_id;
$$;

create or replace function experiment_private.submit_post_learning_survey(p_id uuid, p_answers jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  participant_id uuid := experiment_private.lock_survey_participant();
  survey experiment_private.post_learning_surveys%rowtype;
  comment_text text;
  form experiment_private.survey_versions%rowtype;
begin
  select * into survey from experiment_private.post_learning_surveys where user_id = participant_id and id = p_id;
  if not found then
    raise exception using errcode = '42501', message = 'Survey access denied';
  end if;
  if survey.submitted_at is null then
    if p_answers ? '_feedback' then
      if jsonb_typeof(p_answers->'_feedback') is distinct from 'string'
        or char_length(p_answers->>'_feedback') > 1000
        or not exists (select 1 from experiment_private.participants p
          where p.user_id=participant_id and p.metrics_scope=survey.metrics_scope) then
        raise exception using errcode='22023', message='Invalid survey feedback';
      end if;
      comment_text := nullif(regexp_replace(p_answers->>'_feedback','^[[:space:]]+|[[:space:]]+$','','g'),'');
      p_answers := p_answers - '_feedback';
    end if;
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
      feedback = comment_text,
      submitted_at = statement_timestamp()
      where user_id = participant_id;
  end if;
  return experiment_private.survey_payload(participant_id);
end;
$$;

create function experiment_private.record_learning_metric(
  p_scope uuid, p_id uuid, p_visit uuid, p_kind text, p_data jsonb
) returns void language plpgsql security definer set search_path = '' as $$
declare
  learner uuid := experiment_private.lock_survey_participant();
  unit text;
  valid boolean := false;
  allowed text[];
  lease experiment_private.activity_leases%rowtype;
  stamp timestamptz := clock_timestamp();
  elapsed integer;
  session_key uuid;
begin
  if not exists (select 1 from experiment_private.participants p where p.user_id=learner
    and p.metrics_scope=p_scope and experiment_private.survey_version_for(learner)='follow-up/2') then
    raise exception using errcode='42501', message='Metrics consent required';
  end if;
  if exists (select 1 from experiment_private.post_learning_surveys where user_id=learner) then
    raise exception using errcode='PT409', message='Learning has ended';
  end if;
  if p_id is null or jsonb_typeof(p_data) is distinct from 'object' then
    raise exception using errcode='22023', message='Invalid metric';
  end if;
  if exists (select 1 from experiment_private.learning_metrics where user_id=learner and id=p_id) then
    return;
  end if;
  if p_kind='timer' then
    valid := p_visit is null and p_data=jsonb_build_object('action',p_data->>'action')
      and p_data->>'action' in ('start','pause','resume','cancel','notice');
  else
    select v.node_id into unit from experiment_private.survey_visits v
      join experiment_private.participants p using(user_id)
      where v.user_id=learner and v.id=p_visit and v.started_at>=p.consented_at
      and v.completed_at is null and v.node_id in ('html-800','html-810','html-840','html-880','css-811','js-810','js-820','js-830');
    if not found then
      raise exception using errcode='22023', message='Missing active visit';
    end if;
    case p_kind
    when 'quiz' then
      valid := jsonb_typeof(p_data->'score')='number' and p_data->>'score' ~ '^[0-3]$'
        and p_data=jsonb_build_object('score',(p_data->>'score')::int,'passed',(p_data->>'score')::int>=2,
          'max_score',3,'pass_score',2);
    when 'practice' then
      allowed := case unit
        when 'css-811' then array['E_EXP_CSS_DECLARATION_SEPARATOR']
        when 'html-880' then array['E_EXP_FORM_INPUT_NAME']
        when 'js-810' then array['E_EXP_JS_DOM_SELECTOR']
        when 'js-820' then array['E_EXP_JS_EVENT_BINDING','E_EXP_JS_PREVENT_DEFAULT']
        when 'js-830' then array['E_EXP_JS_FORMDATA_KEY','E_EXP_JS_HTML_OUTPUT']
        else '{}'::text[] end;
      valid := unit <> 'html-800' and p_data ?& allowed and not exists (
        select 1 from jsonb_each_text(p_data) e where not (e.key = any(allowed))
          or e.value is null or e.value not in ('corrected','detected','indeterminate'));
    when 'hint' then
      valid := unit <> 'html-800' and p_data='{}'::jsonb;
    when 'preference' then
      valid := unit in ('html-880','js-810','js-820') and (
        p_data in ('{"action":"keep"}'::jsonb,'{"action":"clear"}'::jsonb)
        or p_data=jsonb_build_object('action','select','target',case unit when 'html-880' then 'js-810'
          when 'js-810' then 'js-820' else 'js-830' end));
    when 'lease','active' then
      session_key := (p_data->>'session_id')::uuid;
      if session_key is null then raise exception using errcode='22023', message='Invalid session'; end if;
      if p_kind='lease' then
        valid := p_data=jsonb_build_object('session_id',session_key);
        insert into experiment_private.activity_leases values(learner,p_scope,p_visit,session_key,stamp)
          on conflict(user_id) do update set scope=p_scope, visit_id=p_visit, session_id=session_key, checkpoint=stamp;
      else
        elapsed := (p_data->>'ms')::int;
        valid := elapsed between 1 and 180000 and p_data=jsonb_build_object('session_id',session_key,'ms',elapsed);
        select * into lease from experiment_private.activity_leases where user_id=learner
          and scope=p_scope and visit_id=p_visit and session_id=session_key;
        -- Only one device has a lease. Never credit more than DB wall time since its last checkpoint.
        elapsed := case when found then least(elapsed, greatest(0,
          least(180000,floor(extract(epoch from stamp-lease.checkpoint)*1000))::int)) else 0 end;
        if found then
          update experiment_private.activity_leases set checkpoint=stamp where user_id=learner;
        end if;
        p_data := jsonb_build_object('session_id',session_key,'ms',elapsed);
      end if;
    else
      raise exception using errcode='22023', message='Unknown metric';
    end case;
  end if;
  if valid is not true then raise exception using errcode='22023', message='Invalid metric'; end if;
  insert into experiment_private.learning_metrics(user_id,scope,id,visit_id,kind,payload)
    values(learner,p_scope,p_id,p_visit,p_kind,p_data);
end;
$$;

create function public.record_learning_metric(p_scope uuid,p_id uuid,p_visit uuid,p_kind text,p_data jsonb)
returns void language sql security invoker set search_path = '' as $$
  select experiment_private.record_learning_metric(p_scope,p_id,p_visit,p_kind,p_data);
$$;

alter table experiment_private.research_operations drop constraint research_operations_action_check,
  add constraint research_operations_action_check check(action in ('export','withdraw','export_reflections','export_metrics'));

create function experiment_private.export_learning_metrics() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  operator_id uuid := experiment_private.require_research_operator();
  snapshot jsonb;
begin
  with active as materialized (
    select p.user_id, ids.participant_id, p.metrics_scope as scope
    from experiment_private.participants p join experiment_private.research_participant_ids ids using(user_id)
    where p.consented_at is not null and p.withdrawn_at is null and p.metrics_scope is not null
    order by p.user_id for share of p
  ), events as (
    select a.participant_id, v.node_id, m.visit_id, m.kind, m.seq, m.payload
    from active a join experiment_private.learning_metrics m using(user_id,scope)
    left join experiment_private.survey_visits v on v.user_id=m.user_id and v.id=m.visit_id
  ), ordered as (
    select participant_id,node_id,visit_id,kind,payload,
      row_number() over(partition by participant_id order by seq) as event_sequence,
      row_number() over(partition by participant_id,node_id,kind order by seq) as occurrence
    from events where kind not in ('active','lease')
  ), durations as (
    select participant_id,node_id,visit_id,payload->>'session_id' as session_id,
      'active/1' as measurement_version, sum((payload->>'ms')::int)/1000.0 as seconds
    from events where kind='active' group by 1,2,3,4
  )
  select jsonb_build_object(
    'manifest',jsonb_build_array(jsonb_build_object('schema_version','metrics/1','exported_at',statement_timestamp())),
    'diagnoses',coalesce((select jsonb_agg(jsonb_build_object('participant_id',participant_id,
      'programming_experience',experience,'rule_confidence',confidence,'knowledge_concept',concept))
      from active join experiment_private.initial_assessments using(user_id,scope)),'[]'),
    'events',coalesce((select jsonb_agg((to_jsonb(o)-'payload') || case when kind='practice'
      then jsonb_build_object('checks',payload) else payload end order by participant_id,event_sequence) from ordered o),'[]'),
    'activity',coalesce((select jsonb_agg(to_jsonb(d)) from durations d),'[]'),
    'comments',coalesce((select jsonb_agg(jsonb_build_object('participant_id',a.participant_id,'survey_id',s.id,
      'feedback',s.feedback)) from active a join experiment_private.post_learning_surveys s
      on s.user_id=a.user_id and s.metrics_scope=a.scope where s.submitted_at is not null),'[]')
  ) into snapshot;
  insert into experiment_private.research_operations(operator_id,action) values(operator_id,'export_metrics');
  return snapshot;
end;
$$;
create function public.export_learning_metrics() returns jsonb language sql security invoker set search_path = '' as $$
  select experiment_private.export_learning_metrics();
$$;
revoke all on function experiment_private.record_learning_metric(uuid,uuid,uuid,text,jsonb),
  public.record_learning_metric(uuid,uuid,uuid,text,jsonb), experiment_private.export_learning_metrics(),
  public.export_learning_metrics() from public,anon,authenticated,service_role;
grant execute on function experiment_private.record_learning_metric(uuid,uuid,uuid,text,jsonb),
  public.record_learning_metric(uuid,uuid,uuid,text,jsonb), experiment_private.export_learning_metrics(),
  public.export_learning_metrics() to authenticated;
