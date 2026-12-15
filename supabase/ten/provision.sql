-- TEN-01c. One-time setup for a NEW, empty synthetic local project only.
-- This file is deliberately outside supabase/migrations. Never link a project.
-- After applying the unchanged migrations in an isolated local stack, run
--   docker exec -i -e PGOPTIONS="-c wlt.ten_project=$P" "supabase_db_$P" \
--     psql -X -U postgres -v ON_ERROR_STOP=1 < supabase/ten/provision.sql
-- For TEN-06 and later, also apply supabase/ten/code-practice.sql after this file.
-- P must be the dedicated wltprod-ten01c-... project ID, not an existing stack.
-- Rollback means switching back to the original stack, never rewriting data.

begin;
set local lock_timeout = '3s';

do $guard$
begin
  if coalesce(current_setting('wlt.ten_project', true), '') !~ '^wltprod-ten01c-[a-z0-9_-]+$'
    or current_database() <> 'postgres' or session_user <> 'postgres'
    or inet_client_addr() is not null
    or to_regprocedure('public.experiment_catalog_version()') is not null then
    raise exception using errcode = '55000', message = 'Dedicated local ten-chapter stack required';
  end if;
  -- Participant, personal and operator records have foreign keys to auth.users.
  -- The operations log can outlive an account. Check it separately.
  lock table auth.users, experiment_private.research_operations, experiment_private.survey_versions
    in share row exclusive mode;
  if exists (select from auth.users) or exists (select from experiment_private.research_operations)
    or exists (select from experiment_private.participants)
    or (select max(version) from supabase_migrations.schema_migrations) is distinct from '20261213211000'
    or (select version from experiment_private.survey_versions where active) is distinct from 'follow-up/1'
    or not exists (select from experiment_private.survey_versions
      where version='follow-up/5' and required_consent_version='follow-up-consent/6'
        and jsonb_array_length(questions)=19)
    or not exists (select from pg_trigger where tgrelid='experiment_private.post_learning_surveys'::regclass
      and tgname='require_route_survey_completion' and tgenabled in ('O','A')) then
    raise exception using errcode = '55000', message = 'Expected empty, unactivated route-evaluation database';
  end if;
end;
$guard$;

-- The same catalog drives constraints, review options, metrics and issuance.
-- NULL errors = no practice or hint metrics. Empty array = editable practice
-- with a check button, but no individual error categories.
create function experiment_private.ten_catalog()
returns table (node_id text, concepts text[], errors text[], preference text)
language sql immutable set search_path = '' as $$
  values
    ('html-900', array['html-structure','css-appearance','js-interaction'], null::text[], null::text),
    ('html-910', array['heading-paragraph','head-body','inner-first'], '{}'::text[], null),
    ('html-940', array['ordered-list','unordered-list','list-item','class-name'], '{}'::text[], null),
    ('html-980', array['label-link','field-name','submit-button'], array['E_EXP_FORM_INPUT_NAME'], 'js-910'),
    ('css-911', array['selector','property-value','declaration-separator','box-model'],
      array['E_EXP_CSS_DECLARATION_SEPARATOR'], 'css-912'),
    ('css-912', array['selector-match','flex-gap','flex-axes','focus'], null, null),
    ('js-910', array['select-by-id','current-value','missing-element','value-type','branch','repeat'],
      array['E_EXP_JS_DOM_SELECTOR'], 'js-920'),
    ('js-920', array['event-kind','callback','default-action','return-value','object-property'],
      array['E_EXP_JS_EVENT_BINDING','E_EXP_JS_PREVENT_DEFAULT'], 'js-930'),
    ('js-930', array['form-data','validate-text','append-text'],
      array['E_EXP_JS_FORMDATA_KEY','E_EXP_JS_HTML_OUTPUT'], 'js-940'),
    ('js-940', array['array-index','push-pop','for-of','redraw'], null, null);
$$;

create function experiment_private.ten_node_ids() returns text[]
language sql immutable set search_path = '' as $$
  select array(select node_id from experiment_private.ten_catalog());
$$;

create function experiment_private.valid_ten_review(p_node text, p_errors text[]) returns boolean
language sql immutable set search_path = '' as $$
  select exists (
    select from experiment_private.ten_catalog() c
    where c.node_id = p_node and p_errors <@ c.errors
      and coalesce(array_ndims(p_errors), 1) = 1
      and cardinality(p_errors) = (select count(distinct code) from unnest(p_errors) e(code))
  );
$$;

-- CHECK constraints on personal progress run under the caller's role.
revoke all on function experiment_private.ten_catalog(), experiment_private.ten_node_ids(),
  experiment_private.valid_ten_review(text, text[]) from public, anon, authenticated, service_role;
grant execute on function experiment_private.ten_catalog(), experiment_private.ten_node_ids(),
  experiment_private.valid_ten_review(text, text[]) to authenticated;

alter table public.user_learning_completions
  drop constraint user_learning_completions_node_id_check,
  add constraint user_learning_completions_node_id_check check (node_id = any(experiment_private.ten_node_ids()));
alter table public.user_practice_reviews
  drop constraint user_practice_reviews_node_id_check,
  drop constraint user_practice_reviews_error_ids_check,
  add constraint user_practice_reviews_error_ids_check check (experiment_private.valid_ten_review(node_id, error_ids));
alter table experiment_private.completions
  drop constraint completions_node_id_check,
  add constraint completions_node_id_check check (node_id = any(experiment_private.ten_node_ids()));
alter domain experiment_private.survey_node_id drop constraint survey_node_id_check;
alter domain experiment_private.survey_node_id
  add constraint survey_node_id_check check (value = any(experiment_private.ten_node_ids()));

-- A stale client must not silently mix editions, even if the browser check was skipped.
alter table experiment_private.survey_displays
  add constraint ten_catalog_version check (catalog_version = 'experiment-ten/v1'
    and route_version = 'route-spec/1.2' and data_version = 'experiment-ten-errors/v1');
alter table experiment_private.survey_visits
  alter column material_version set not null,
  alter column question_set_version set not null,
  add constraint ten_visit_versions check (material_version = 'experiment-lessons/ten-v1'
    and question_set_version = 'quiz-' || node_id || '/v1.0');
alter table experiment_private.survey_errors
  drop constraint survey_errors_error_code_check,
  add constraint survey_errors_error_code_check check (error_code in (
    'E_EXP_FORM_INPUT_NAME', 'E_EXP_CSS_DECLARATION_SEPARATOR', 'E_EXP_JS_DOM_SELECTOR',
    'E_EXP_JS_EVENT_BINDING', 'E_EXP_JS_PREVENT_DEFAULT', 'E_EXP_JS_FORMDATA_KEY', 'E_EXP_JS_HTML_OUTPUT'
  ));
alter table experiment_private.participants
  add constraint ten_consent_version check (consent_version = 'follow-up-consent/6');
alter table experiment_private.post_learning_surveys
  add constraint ten_form_version check (version = 'follow-up/5');

create or replace function experiment_private.valid_unit_metacognition(
  p_node_id text, p_version text, p_concept_ids text[]
) returns boolean language sql immutable set search_path = '' as $$
  select exists (
    select from experiment_private.ten_catalog() c
    where c.node_id = p_node_id and p_version = 'metacognition/experiment-ten-v1'
      and coalesce(array_ndims(p_concept_ids), 1) = 1
      and cardinality(p_concept_ids) = (select count(distinct choice) from unnest(p_concept_ids) as t(choice))
      and (p_concept_ids = array['none'] or p_concept_ids <@ c.concepts)
  );
$$;

-- A failed optional intro quiz invalidates the assumption, not a real completion.
-- Use only the current consent period, across visits and login sessions.
create function experiment_private.ten_intro_quiz_failed(learner uuid) returns boolean
language sql stable set search_path = '' as $$
  select coalesce((
    select not (m.payload->>'passed')::boolean
    from experiment_private.participants p
    join experiment_private.learning_metrics m on m.user_id = p.user_id and m.scope = p.metrics_scope
    join experiment_private.survey_visits v on v.user_id = m.user_id and v.id = m.visit_id
    where p.user_id = learner and v.node_id = 'html-900' and m.kind = 'quiz'
    order by m.seq desc limit 1
  ), false);
$$;
revoke all on function experiment_private.ten_intro_quiz_failed(uuid) from public, anon, authenticated, service_role;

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
    'intro_quiz_failed', experiment_private.ten_intro_quiz_failed(participant_id),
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
  valid boolean := false;
  allowed text[];
  related text;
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
    select c.errors, c.preference into allowed, related
    from experiment_private.survey_visits v
      join experiment_private.participants p using(user_id)
      join experiment_private.ten_catalog() c on c.node_id = v.node_id
      where v.user_id=learner and v.id=p_visit and v.started_at>=p.consented_at
      and v.completed_at is null;
    if not found then
      raise exception using errcode='22023', message='Missing active visit';
    end if;
    case p_kind
    when 'quiz' then
      valid := jsonb_typeof(p_data->'score')='number' and p_data->>'score' ~ '^[0-3]$'
        and p_data=jsonb_build_object('score',(p_data->>'score')::int,'passed',(p_data->>'score')::int>=2,
          'max_score',3,'pass_score',2);
    when 'practice' then
      valid := allowed is not null and p_data ?& allowed and not exists (
        select 1 from jsonb_each_text(p_data) e where not (e.key = any(allowed))
          or e.value is null or e.value not in ('corrected','detected','indeterminate'));
    when 'hint' then
      valid := allowed is not null and p_data='{}'::jsonb;
    when 'preference' then
      valid := related is not null and (
        p_data in ('{"action":"keep"}'::jsonb,'{"action":"clear"}'::jsonb)
        or p_data=jsonb_build_object('action','select','target',related));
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
    if not found or not exists (
      select 1 from experiment_private.ten_catalog() c
      where c.node_id = visit.node_id and p_data->>'error_code' = any(c.errors)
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
      and not experiment_private.ten_intro_quiz_failed(p.user_id)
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
    select 1 from experiment_private.ten_catalog() as required
    where not (required.node_id = 'html-900' and skip_intro)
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

-- The existing trigger runs only for an explicit signup_research_consent marker.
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
  -- The prior eight-unit client also sends /6. Require the precise marker
  -- from the ten-chapter consent screen, including a boolean second choice.
  if choice is null or choice not in (
    '{"version":"follow-up-consent/6","reflections":false,"catalog":"experiment-ten/v1"}'::jsonb,
    '{"version":"follow-up-consent/6","reflections":true,"catalog":"experiment-ten/v1"}'::jsonb
  ) then
    raise exception using errcode = '22023', message = 'Invalid signup consent';
  end if;

  -- Avoid accepting consent for an inactive instrument or silently skipping the
  -- initial assessment. A failure rolls back the entire signup transaction.
  perform 1 from experiment_private.survey_versions
    where active and version = 'follow-up/5' and required_consent_version = choice->>'version'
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

-- Use the existing signup consent trigger and unchanged 19-question instrument.
update experiment_private.survey_versions set active = false where active;
update experiment_private.survey_versions set active = true where version = 'follow-up/5';

-- Before signup no identity or research data is required for the edition check.
create function public.experiment_catalog_version() returns text
language sql immutable set search_path = '' as $$ select 'experiment-ten/v1'::text; $$;
revoke all on function public.experiment_catalog_version() from public, anon, authenticated, service_role;
grant execute on function public.experiment_catalog_version() to anon, authenticated;
notify pgrst, 'reload schema';
commit;
