create table experiment_private.survey_versions (
  version text primary key,
  active boolean not null default false,
  questions jsonb not null check (jsonb_typeof(questions) = 'array'),
  scale jsonb not null check (jsonb_typeof(scale) = 'array')
);
create unique index survey_versions_one_active on experiment_private.survey_versions (active) where active;

-- Activate a new version when editing questions. Issued surveys keep their version.
insert into experiment_private.survey_versions values (
  'follow-up/1', true,
  '[
    {"id":"next_clarity","target":"recommendation","text":"次に何を学べばよいかが分かりやすかったですか。"},
    {"id":"reason_understanding","target":"reason","text":"その単元が推薦された理由を理解できましたか。"},
    {"id":"recommendation_acceptance","target":"recommendation","text":"その単元が推薦されたことに納得できましたか。"},
    {"id":"order_fit","target":"completed_recommendation","text":"推薦に沿って学んだ順序は、自分に合っていましたか。"},
    {"id":"error_explanation","target":"explanation","text":"エラーの説明を見て、原因が分かりましたか。"},
    {"id":"review_guidance","target":"review","text":"エラー後の復習案内を見て、次に何を見直せばよいかが分かりましたか。"}
  ]',
  '[
    {"value":1,"label":"全くそう思わない"},
    {"value":2,"label":"あまりそう思わない"},
    {"value":3,"label":"どちらともいえない"},
    {"value":4,"label":"ややそう思う"},
    {"value":5,"label":"とてもそう思う"}
  ]'
);

create domain experiment_private.survey_node_id as text check (value in (
  'html-000', 'html-010', 'html-020', 'html-021', 'html-022', 'html-031',
  'html-040', 'css-000', 'css-010', 'css-011', 'css-020', 'css-060'
));

create table experiment_private.survey_displays (
  user_id uuid not null references experiment_private.diagnoses (user_id) on delete cascade,
  id uuid not null,
  display_order bigint generated always as identity,
  displayed_at timestamptz not null default statement_timestamp(),
  route_version text not null check (route_version ~ '^[a-z][a-z0-9/._-]{0,63}$'),
  catalog_version text not null check (catalog_version ~ '^[a-z0-9][a-z0-9/._-]{0,63}$'),
  data_version text not null check (data_version ~ '^[a-z0-9][a-z0-9/._-]{0,63}$'),
  primary key (user_id, id)
);
create index survey_displays_latest on experiment_private.survey_displays (user_id, display_order desc);

create table experiment_private.survey_candidates (
  user_id uuid not null,
  display_id uuid not null,
  node_id experiment_private.survey_node_id not null,
  position smallint not null check (position between 1 and 3),
  startable boolean not null,
  reasons text[] not null check (
    reasons <@ array['IN_PROGRESS', 'ERROR_REMEDIATION', 'QUIZ_FAILED', 'QUIZ_AUXILIARY_REVIEW',
      'REFLECTION_FLAG', 'NEXT_UNLOCKED', 'DIAGNOSIS_START', 'PREREQUISITE', 'REVIEW']
    and array_position(reasons, null) is null
    and (startable or cardinality(reasons) = 0)
  ),
  primary key (user_id, display_id, node_id),
  unique (user_id, display_id, position),
  foreign key (user_id, display_id) references experiment_private.survey_displays (user_id, id) on delete cascade
);

create table experiment_private.survey_visits (
  user_id uuid not null references experiment_private.diagnoses (user_id) on delete cascade,
  id uuid not null,
  visit_order bigint generated always as identity,
  node_id experiment_private.survey_node_id not null,
  entry text not null check (entry in ('recommendation', 'list', 'support')),
  display_id uuid,
  started_at timestamptz not null default statement_timestamp(),
  completed_at timestamptz,
  primary key (user_id, id),
  check ((entry = 'recommendation') = (display_id is not null)),
  foreign key (user_id, display_id, node_id) references experiment_private.survey_candidates (user_id, display_id, node_id)
);
create index survey_visits_latest_recommendation on experiment_private.survey_visits (user_id, visit_order desc)
  where entry = 'recommendation';

create table experiment_private.survey_errors (
  user_id uuid not null,
  id uuid not null,
  visit_id uuid not null,
  error_order bigint generated always as identity,
  occurred_at timestamptz not null default statement_timestamp(),
  error_code text not null check (error_code in ('E_HTML_INVALID_NESTING', 'E_CSS_SYNTAX_MISSING_SEMICOLON')),
  origin text not null check (origin in ('natural', 'seeded', 'unknown')),
  explanation_shown boolean not null,
  review_shown boolean not null,
  primary key (user_id, id),
  foreign key (user_id, visit_id) references experiment_private.survey_visits (user_id, id) on delete cascade
);
create index survey_errors_latest on experiment_private.survey_errors (user_id, error_order desc)
  where origin = 'natural' and (explanation_shown or review_shown);

create table experiment_private.post_learning_surveys (
  user_id uuid primary key references experiment_private.diagnoses (user_id) on delete cascade,
  id uuid unique not null default gen_random_uuid(),
  version text not null references experiment_private.survey_versions (version),
  display_id uuid,
  node_id experiment_private.survey_node_id,
  visit_id uuid,
  error_id uuid,
  eligibility jsonb not null,
  finished_at timestamptz not null default statement_timestamp(),
  submitted_at timestamptz,
  answers jsonb,
  check ((display_id is null) = (node_id is null)),
  check ((submitted_at is null) = (answers is null)),
  foreign key (user_id, display_id, node_id) references experiment_private.survey_candidates (user_id, display_id, node_id),
  foreign key (user_id, visit_id) references experiment_private.survey_visits (user_id, id),
  foreign key (user_id, error_id) references experiment_private.survey_errors (user_id, id)
);

alter table experiment_private.survey_versions enable row level security;
alter table experiment_private.survey_displays enable row level security;
alter table experiment_private.survey_candidates enable row level security;
alter table experiment_private.survey_visits enable row level security;
alter table experiment_private.survey_errors enable row level security;
alter table experiment_private.post_learning_surveys enable row level security;
revoke all on experiment_private.survey_versions, experiment_private.survey_displays,
  experiment_private.survey_candidates, experiment_private.survey_visits,
  experiment_private.survey_errors, experiment_private.post_learning_surveys
  from public, anon, authenticated, service_role;

-- Serialize survey mutations with the end-of-learning snapshot and consent changes.
-- Lock the participant directly to avoid shared-lock upgrades from concurrent requests.
create function experiment_private.lock_survey_participant() returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  participant_id uuid := auth.uid();
begin
  perform 1 from experiment_private.participants
    where user_id = participant_id and consented_at is not null and withdrawn_at is null
    for update;
  if not found then
    raise exception using errcode = '42501', message = 'Experiment survey access denied';
  end if;
  return participant_id;
end;
$$;

create function experiment_private.log_survey_event(p_kind text, p_id uuid, p_data jsonb) returns void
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
  elsif p_kind = 'error' then
    select * into visit from experiment_private.survey_visits
      where user_id = participant_id and id = (p_data->>'visit_id')::uuid;
    if not found or not coalesce(
      (visit.node_id = 'html-021' and p_data->>'error_code' = 'E_HTML_INVALID_NESTING')
      or (visit.node_id = 'css-011' and p_data->>'error_code' = 'E_CSS_SYNTAX_MISSING_SEMICOLON'), false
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

create function experiment_private.survey_payload(p_participant_id uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'id', s.id, 'version', s.version, 'answers', s.answers, 'scale', v.scale,
    'questions', (select jsonb_agg(q.value || jsonb_build_object('available', s.eligibility->(q.value->>'id')) order by q.ordinality)
      from jsonb_array_elements(v.questions) with ordinality as q)
  )
  from experiment_private.post_learning_surveys s
  join experiment_private.survey_versions v using (version)
  where s.user_id = p_participant_id;
$$;

create function experiment_private.read_post_learning_survey() returns jsonb
language sql security definer set search_path = '' as $$
  select experiment_private.survey_payload(experiment_private.require_active_participant());
$$;

create function experiment_private.finish_survey_learning() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  participant_id uuid := experiment_private.lock_survey_participant();
  candidate experiment_private.survey_candidates%rowtype;
  visit experiment_private.survey_visits%rowtype;
  practice_error experiment_private.survey_errors%rowtype;
  form experiment_private.survey_versions%rowtype;
begin
  if not exists (select 1 from experiment_private.post_learning_surveys where user_id = participant_id) then
    select * into strict form from experiment_private.survey_versions where active;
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
    insert into experiment_private.post_learning_surveys
      (user_id, version, display_id, node_id, visit_id, error_id, eligibility)
    select participant_id, form.version, candidate.display_id, candidate.node_id, visit.id, practice_error.id,
      jsonb_object_agg(q->>'id', case q->>'target'
        when 'recommendation' then candidate.display_id is not null
        when 'reason' then coalesce(cardinality(candidate.reasons) > 0, false)
        when 'completed_recommendation' then visit.completed_at is not null
        when 'explanation' then coalesce(practice_error.explanation_shown, false)
        when 'review' then coalesce(practice_error.review_shown, false)
        end)
    from jsonb_array_elements(form.questions) q;
  end if;
  return experiment_private.survey_payload(participant_id);
end;
$$;

create function experiment_private.submit_post_learning_survey(p_id uuid, p_answers jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  participant_id uuid := experiment_private.lock_survey_participant();
  survey experiment_private.post_learning_surveys%rowtype;
  scale jsonb;
begin
  select * into survey from experiment_private.post_learning_surveys where user_id = participant_id and id = p_id;
  if not found then
    raise exception using errcode = '42501', message = 'Survey access denied';
  end if;
  if survey.submitted_at is null then
    select v.scale into scale from experiment_private.survey_versions v where version = survey.version;
    if jsonb_typeof(p_answers) is distinct from 'object' or exists (
      select 1 from jsonb_each(p_answers) a
      where survey.eligibility->a.key is distinct from 'true'::jsonb
        or (a.value not in ('"unseen"'::jsonb, '"unanswered"'::jsonb)
          and not exists (select 1 from jsonb_array_elements(scale) s where s->'value' = a.value))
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

revoke all on function experiment_private.lock_survey_participant(),
  experiment_private.survey_payload(uuid), experiment_private.log_survey_event(text, uuid, jsonb),
  experiment_private.read_post_learning_survey(), experiment_private.finish_survey_learning(),
  experiment_private.submit_post_learning_survey(uuid, jsonb) from public, anon, authenticated, service_role;
grant execute on function experiment_private.log_survey_event(text, uuid, jsonb),
  experiment_private.read_post_learning_survey(), experiment_private.finish_survey_learning(),
  experiment_private.submit_post_learning_survey(uuid, jsonb) to authenticated;

create function public.log_experiment_survey_event(p_kind text, p_id uuid, p_data jsonb) returns void
language sql security invoker set search_path = '' as $$
  select experiment_private.log_survey_event(p_kind, p_id, p_data);
$$;
create function public.get_experiment_survey() returns jsonb
language sql security invoker set search_path = '' as $$
  select experiment_private.read_post_learning_survey();
$$;
create function public.finish_experiment_learning() returns jsonb
language sql security invoker set search_path = '' as $$
  select experiment_private.finish_survey_learning();
$$;
create function public.submit_experiment_survey(p_id uuid, p_answers jsonb) returns jsonb
language sql security invoker set search_path = '' as $$
  select experiment_private.submit_post_learning_survey(p_id, p_answers);
$$;

revoke all on function public.log_experiment_survey_event(text, uuid, jsonb), public.get_experiment_survey(),
  public.finish_experiment_learning(), public.submit_experiment_survey(uuid, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.log_experiment_survey_event(text, uuid, jsonb), public.get_experiment_survey(),
  public.finish_experiment_learning(), public.submit_experiment_survey(uuid, jsonb) to authenticated;
