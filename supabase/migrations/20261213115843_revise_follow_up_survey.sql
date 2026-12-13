-- D-059: new immutable instrument. Activation is an explicit operation.
-- Retain the original acceptance and reuse questions as separate constructs.
with revised as (
  select ordinal * 2 as position,
    case item->>'id'
      when 'order_fit' then item || jsonb_build_object(
        'id','timing_fit','text','それまでに学んだ内容を考えると、この単元をこの時点で学ぶのは、自分に合っていましたか。')
      when 'reflection_next_action' then item || jsonb_build_object(
        'id','reflection_future_practice','text','振り返りは、今後練習したいことや、もう一度確認したいことを決める手がかりになりましたか。')
      else item
    end as question
  from experiment_private.survey_versions v
  cross join lateral jsonb_array_elements(v.questions) with ordinality q(item,ordinal)
  where v.version='follow-up/2'
  union all
  select 7, jsonb_build_object(
    'id','reason_acceptance','target','reason','section','推薦について',
    'text','表示された理由を読んで、この単元が今の自分に勧められたことに納得できましたか。')
  union all
  select 31, jsonb_build_object(
    'id','learning_continuation_intent','target','learning_started','section','振り返り・今後の学習',
    'text','今回の学習を終えた今、これからもプログラミングの学習を続けたいと思いますか。')
)
insert into experiment_private.survey_versions(version,active,questions,scale,required_consent_version)
select 'follow-up/3', false, (select jsonb_agg(question order by position) from revised),
       scale, 'follow-up-consent/4'
from experiment_private.survey_versions where version='follow-up/2';

-- Do not issue a legacy ticket to a v4 participant before activation.
-- D-058 participants continue to use the v2 numeric questionnaire.
create or replace function experiment_private.survey_version_for(p_user_id uuid) returns text
language sql stable security invoker set search_path = '' as $$
  select case
    when p.consent_version='follow-up-consent/4' then
      case when v.version='follow-up/3' and p.metrics_scope is not null then v.version end
    when v.version='follow-up/3' then
      case when p.consent_version in ('follow-up-consent/2','follow-up-consent/3')
        then 'follow-up/2' else 'follow-up/1' end
    when v.required_consent_version is null or v.required_consent_version=p.consent_version
      or (v.version='follow-up/2' and p.metrics_scope is not null) then v.version
    else 'follow-up/1' end
  from experiment_private.survey_versions v join experiment_private.participants p on p.user_id=p_user_id
  where v.active and p.consented_at is not null and p.withdrawn_at is null;
$$;

-- Centralize the recording gate for both instruments. A consent scope is also
-- required by each metrics RPC; the older /2 consent only permits stage records.
create function experiment_private.survey_tracks_stages(p_user_id uuid) returns boolean
language sql stable security invoker set search_path = '' as $$
  select coalesce(experiment_private.survey_version_for(p_user_id) in ('follow-up/2','follow-up/3'), false);
$$;
revoke all on function experiment_private.survey_tracks_stages(uuid) from public, anon, authenticated, service_role;

create or replace function experiment_private.set_metrics_scope() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.consent_version in ('follow-up-consent/3','follow-up-consent/4') and new.consented_at is not null and new.withdrawn_at is null then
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
  if new.version in ('follow-up/2','follow-up/3') then
    select metrics_scope into new.metrics_scope from experiment_private.participants where user_id=new.user_id;
  end if;
  return new;
end;
$$;

create or replace function experiment_private.answer_initial_assessment(
  p_scope uuid,p_programming_experience text,p_rule_confidence text,p_knowledge_concept text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  learner uuid := experiment_private.lock_survey_participant();
begin
  if not exists (select 1 from experiment_private.participants
      where user_id=learner and metrics_scope=p_scope and experiment_private.survey_tracks_stages(learner))
    or left(p_knowledge_concept,6)<>'roles_' then
    raise exception using errcode='42501',message='Metrics consent required';
  end if;
  perform experiment_private.save_diagnosis(p_programming_experience,p_rule_confidence,p_knowledge_concept);
  insert into experiment_private.initial_assessments
    values(learner,p_scope,p_programming_experience,p_rule_confidence,p_knowledge_concept)
    on conflict do nothing;
end;
$$;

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
      and experiment_private.survey_tracks_stages(participant_id),
    'completed_node_ids', coalesce((select jsonb_agg(node_id order by node_id)
      from experiment_private.completions where user_id = participant_id), '[]'::jsonb)
  ) || coalesce((select jsonb_build_object(
      'metrics_scope', p.metrics_scope,
      'needs_initial_assessment', not exists (select 1 from experiment_private.initial_assessments a
        where a.user_id=p.user_id and a.scope=p.metrics_scope))
    from experiment_private.participants p where p.user_id=participant_id and not issued
      and p.metrics_scope is not null and experiment_private.survey_tracks_stages(participant_id)), '{}'::jsonb);
end;
$$;

create or replace function experiment_private.record_learning_metric(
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
    and p.metrics_scope=p_scope and experiment_private.survey_tracks_stages(learner)) then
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
    if not experiment_private.survey_tracks_stages(participant_id) then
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
