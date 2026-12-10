create table experiment_private.research_operators (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create unique index research_one_operator on experiment_private.research_operators ((true));

create table experiment_private.research_participant_ids (
  user_id uuid primary key references experiment_private.participants (user_id) on delete cascade,
  participant_id uuid unique not null default gen_random_uuid()
);

create table experiment_private.research_operations (
  id bigint generated always as identity primary key,
  operator_id uuid references auth.users (id) on delete set null,
  action text not null check (action in ('export', 'withdraw')),
  participant_id uuid,
  performed_at timestamptz not null default statement_timestamp(),
  check ((action = 'withdraw') = (participant_id is not null))
);

alter table experiment_private.research_operators enable row level security;
alter table experiment_private.research_participant_ids enable row level security;
alter table experiment_private.research_operations enable row level security;
revoke all on experiment_private.research_operators, experiment_private.research_participant_ids,
  experiment_private.research_operations from public, anon, authenticated, service_role;

-- Install the trigger before backfill so enrollment also works on an existing DB.
create function experiment_private.assign_research_participant_id() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into experiment_private.research_participant_ids (user_id) values (new.user_id);
  return new;
end;
$$;
revoke all on function experiment_private.assign_research_participant_id() from public, anon, authenticated, service_role;

create trigger assign_research_participant_id after insert on experiment_private.participants
for each row execute function experiment_private.assign_research_participant_id();

insert into experiment_private.research_participant_ids (user_id)
  select user_id from experiment_private.participants on conflict (user_id) do nothing;

create function experiment_private.require_research_operator() returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  operator_id uuid := auth.uid();
begin
  perform 1 from experiment_private.research_operators o
    join auth.sessions s on s.user_id = o.user_id
    where o.user_id = operator_id
      and s.id::text = auth.jwt()->>'session_id'
      and s.created_at >= statement_timestamp() - interval '5 minutes'
      and (s.not_after is null or s.not_after > statement_timestamp())
      and not exists (select 1 from experiment_private.participants p where p.user_id = o.user_id)
    for share of o;
  if not found then
    raise exception using errcode = '42501', message = 'Research operator access denied';
  end if;
  return operator_id;
end;
$$;

create function experiment_private.export_analysis() returns jsonb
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
    'manifest', jsonb_build_array(jsonb_build_object('schema_version', 'analysis/1', 'exported_at', statement_timestamp())),
    'participants', coalesce((
      select jsonb_agg(jsonb_build_object('participant_id', participant_id) order by participant_id) from active
    ), '[]'::jsonb),
    'displays', coalesce((
      select jsonb_agg(jsonb_build_object('participant_id', a.participant_id, 'display_id', d.id,
        'route_version', d.route_version, 'catalog_version', d.catalog_version, 'data_version', d.data_version)
        order by a.participant_id, d.display_order)
      from active a join experiment_private.survey_displays d using (user_id)
    ), '[]'::jsonb),
    'candidates', coalesce((
      select jsonb_agg(jsonb_build_object('participant_id', a.participant_id, 'display_id', c.display_id,
        'node_id', c.node_id, 'position', c.position, 'startable', c.startable, 'reason_codes', c.reasons)
        order by a.participant_id, d.display_order, c.position)
      from active a join experiment_private.survey_displays d using (user_id)
      join experiment_private.survey_candidates c on (c.user_id, c.display_id) = (d.user_id, d.id)
    ), '[]'::jsonb),
    'visits', coalesce((
      select jsonb_agg(jsonb_build_object('participant_id', a.participant_id, 'visit_id', v.id, 'node_id', v.node_id,
        'entry', v.entry, 'display_id', v.display_id, 'completed', v.completed_at is not null)
        order by a.participant_id, v.visit_order)
      from active a join experiment_private.survey_visits v using (user_id)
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
        'position', q.ordinality, 'question_text', q.value->>'text', 'target', q.value->>'target', 'scale', v.scale)
        order by v.version, q.ordinality)
      from experiment_private.survey_versions v
      cross join lateral jsonb_array_elements(v.questions) with ordinality q
      where exists (select 1 from surveys s where s.survey_version = v.version)
    ), '[]'::jsonb),
    'answers', coalesce((
      select jsonb_agg(jsonb_build_object('participant_id', s.participant_id, 'survey_id', s.survey_id,
        'survey_version', s.survey_version, 'question_id', q.value->>'id',
        'state', case when s.eligibility->(q.value->>'id') is distinct from 'true'::jsonb then 'not_applicable'
          when not s.submitted then 'unsubmitted'
          when jsonb_typeof(s.answers->(q.value->>'id')) = 'number' then 'answered'
          else s.answers->>(q.value->>'id') end,
        'score', case when jsonb_typeof(s.answers->(q.value->>'id')) = 'number'
          then s.answers->(q.value->>'id') end)
        order by s.participant_id, q.ordinality)
      from surveys s join experiment_private.survey_versions v on v.version = s.survey_version
      cross join lateral jsonb_array_elements(v.questions) with ordinality q
    ), '[]'::jsonb)
  ) into analysis;

  insert into experiment_private.research_operations (operator_id, action)
    values (operator_id, 'export');
  return analysis;
end;
$$;

create function experiment_private.withdraw_participant(p_participant_id uuid) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  operator_id uuid := experiment_private.require_research_operator();
  participant experiment_private.participants%rowtype;
  stopped_at timestamptz;
begin
  select p.* into participant from experiment_private.participants p
    join experiment_private.research_participant_ids ids using (user_id)
    where ids.participant_id = p_participant_id and p.consented_at is not null
    for update of p;
  if not found then
    raise exception using errcode = '22023', message = 'Consenting research participant is unavailable';
  end if;
  if participant.withdrawn_at is not null then
    return participant.withdrawn_at;
  end if;

  update experiment_private.participants set withdrawn_at = clock_timestamp()
    where user_id = participant.user_id returning withdrawn_at into stopped_at;
  insert into experiment_private.research_operations (operator_id, action, participant_id)
    values (operator_id, 'withdraw', p_participant_id);
  return stopped_at;
end;
$$;

revoke all on function experiment_private.require_research_operator(),
  experiment_private.export_analysis(), experiment_private.withdraw_participant(uuid)
  from public, anon, authenticated, service_role;
grant execute on function experiment_private.export_analysis(), experiment_private.withdraw_participant(uuid)
  to authenticated;

create function public.export_experiment_analysis() returns jsonb
language sql security invoker set search_path = '' as $$
  select experiment_private.export_analysis();
$$;

create function public.withdraw_experiment_participant(p_participant_id uuid) returns timestamptz
language sql security invoker set search_path = '' as $$
  select experiment_private.withdraw_participant(p_participant_id);
$$;

revoke all on function public.export_experiment_analysis(), public.withdraw_experiment_participant(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.export_experiment_analysis(), public.withdraw_experiment_participant(uuid)
  to authenticated;
