create schema experiment_private;
revoke all on schema experiment_private from public, anon, authenticated, service_role;
grant usage on schema experiment_private to authenticated;

create table experiment_private.participants (
  user_id uuid primary key references auth.users (id) on delete cascade,
  consent_version text check (length(btrim(consent_version)) > 0),
  consented_at timestamptz,
  withdrawn_at timestamptz,
  check ((consent_version is null) = (consented_at is null))
);

create table experiment_private.diagnoses (
  user_id uuid primary key references experiment_private.participants (user_id) on delete cascade,
  programming_experience text not null check (programming_experience in ('yes', 'no')),
  rule_confidence text not null check (rule_confidence in ('none', 'low', 'partial', 'confident')),
  knowledge_concept text not null
    check (knowledge_concept in ('visual_only', 'unknown', 'somewhat', 'structure_style'))
);

create table experiment_private.completions (
  user_id uuid not null references experiment_private.diagnoses (user_id) on delete cascade,
  node_id text not null check (node_id in (
    'html-000', 'html-010', 'html-020', 'html-021', 'html-022', 'html-031',
    'html-040', 'css-000', 'css-010', 'css-011', 'css-020', 'css-060'
  )),
  primary key (user_id, node_id)
);

alter table experiment_private.participants enable row level security;
alter table experiment_private.diagnoses enable row level security;
alter table experiment_private.completions enable row level security;
revoke all on all tables in schema experiment_private from public, anon, authenticated, service_role;

create function experiment_private.require_active_participant()
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  participant_id uuid := auth.uid();
begin
  -- Keep the eligibility decision and the progress operation in one transaction.
  perform 1 from experiment_private.participants
    where user_id = participant_id and consented_at is not null and withdrawn_at is null
    for share;
  if not found then
    raise exception using errcode = '42501', message = 'Experiment progress access denied';
  end if;
  return participant_id;
end;
$$;

create function experiment_private.read_progress()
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
    'completed_node_ids', coalesce((select jsonb_agg(node_id order by node_id)
      from experiment_private.completions where user_id = participant_id), '[]'::jsonb)
  );
end;
$$;

create function experiment_private.save_diagnosis(
  p_programming_experience text, p_rule_confidence text, p_knowledge_concept text
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into experiment_private.diagnoses (
    user_id, programming_experience, rule_confidence, knowledge_concept
  ) values (
    experiment_private.require_active_participant(),
    p_programming_experience, p_rule_confidence, p_knowledge_concept
  )
  on conflict (user_id) do update set
    programming_experience = excluded.programming_experience,
    rule_confidence = excluded.rule_confidence,
    knowledge_concept = excluded.knowledge_concept;
$$;

create function experiment_private.complete_unit(p_node_id text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into experiment_private.completions (user_id, node_id)
    values (experiment_private.require_active_participant(), p_node_id)
    on conflict (user_id, node_id) do nothing;
$$;

revoke all on all functions in schema experiment_private from public, anon, authenticated, service_role;
grant execute on function experiment_private.read_progress(),
  experiment_private.save_diagnosis(text, text, text), experiment_private.complete_unit(text) to authenticated;

create function public.get_experiment_progress()
returns jsonb
language sql
security invoker
set search_path = ''
as $$ select experiment_private.read_progress(); $$;

create function public.save_experiment_diagnosis(
  p_programming_experience text, p_rule_confidence text, p_knowledge_concept text
)
returns void
language sql
security invoker
set search_path = ''
as $$ select experiment_private.save_diagnosis(
  p_programming_experience, p_rule_confidence, p_knowledge_concept
); $$;

create function public.complete_experiment_unit(p_node_id text)
returns void
language sql
security invoker
set search_path = ''
as $$ select experiment_private.complete_unit(p_node_id); $$;

revoke all on function public.get_experiment_progress(),
  public.save_experiment_diagnosis(text, text, text), public.complete_experiment_unit(text)
  from public, anon, authenticated, service_role;
grant execute on function public.get_experiment_progress(),
  public.save_experiment_diagnosis(text, text, text), public.complete_experiment_unit(text)
  to authenticated;
