create function experiment_private.valid_unit_metacognition(
  p_node_id text, p_version text, p_concept_ids text[]
) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce((
    select p_version = 'metacognition/1'
      and coalesce(array_ndims(p_concept_ids), 1) = 1
      and cardinality(p_concept_ids) = (select count(distinct choice) from unnest(p_concept_ids) as c(choice))
      and (p_concept_ids = array['none'] or p_concept_ids <@ options.concept_ids)
    from (values
      ('html-000', array['html-structure', 'css-appearance', 'js-interaction']),
      ('html-010', array['doctype', 'html-root', 'head-body']),
      ('html-020', array['opening-closing-tags', 'element-content', 'void-elements']),
      ('html-021', array['parent-child', 'inner-first', 'indentation']),
      ('html-022', array['attribute-name-value', 'href-fragment', 'unique-id']),
      ('html-031', array['heading-hierarchy', 'heading-level', 'visual-style']),
      ('html-040', array['ordered-list', 'unordered-list', 'list-item']),
      ('css-000', array['structure-vs-style', 'color-property', 'same-html']),
      ('css-010', array['external-css', 'internal-css', 'inline-css', 'stylesheet-path']),
      ('css-011', array['rule-set', 'property-value', 'declaration-separator']),
      ('css-020', array['type-selector', 'class-selector', 'id-selector']),
      ('css-060', array['content', 'padding', 'border', 'margin'])
    ) as options(node_id, concept_ids)
    where options.node_id = p_node_id
  ), false);
$$;

revoke all on function experiment_private.valid_unit_metacognition(text, text, text[])
  from public, anon, authenticated, service_role;

create table public.unit_metacognition (
  user_id uuid not null,
  node_id text not null,
  version text not null,
  concept_ids text[] not null,
  note text not null check (char_length(note) <= 500),
  updated_at timestamptz not null,
  primary key (user_id, node_id),
  foreign key (user_id, node_id) references public.user_learning_completions (user_id, node_id) on delete cascade,
  check (experiment_private.valid_unit_metacognition(node_id, version, concept_ids)),
  check (cardinality(concept_ids) > 0 or note <> '')
);

alter table public.unit_metacognition enable row level security;
revoke all on public.unit_metacognition from public, anon, authenticated, service_role;
grant select on public.unit_metacognition to authenticated;
create policy read_own_metacognition on public.unit_metacognition
  for select to authenticated using ((select auth.uid()) = user_id);

-- Supplemental consent is granted separately by the database administrator.
-- A null scope on existing participants must never authorize a reflection copy.
alter table experiment_private.participants
  add column reflection_consent_version text,
  add column reflection_consented_at timestamptz,
  add constraint participants_reflection_consent_check check (
    (reflection_consent_version is null and reflection_consented_at is null)
    or (reflection_consent_version is not null and reflection_consent_version = 'metacognition-consent/1'
      and consented_at is not null and reflection_consented_at is not null
      and reflection_consented_at >= consented_at)
  );

create table experiment_private.research_reflections (
  user_id uuid not null references experiment_private.participants (user_id) on delete cascade,
  node_id text not null,
  version text not null,
  concept_ids text[] not null,
  note text not null check (char_length(note) <= 500),
  captured_at timestamptz not null,
  primary key (user_id, node_id),
  check (experiment_private.valid_unit_metacognition(node_id, version, concept_ids)),
  check (cardinality(concept_ids) > 0 or note <> '')
);

alter table experiment_private.research_reflections enable row level security;
revoke all on experiment_private.research_reflections from public, anon, authenticated, service_role;

create function experiment_private.complete_unit_with_metacognition(
  p_node_id text, p_version text, p_concept_ids text[], p_note text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  learner_id uuid := auth.uid();
  concept_ids text[] := coalesce(p_concept_ids, '{}');
  clean_note text := regexp_replace(coalesce(p_note, ''), '^[[:space:]]+|[[:space:]]+$', '', 'g');
  reflection public.unit_metacognition%rowtype;
  previous_reflection public.unit_metacognition%rowtype;
  shared_reflection experiment_private.research_reflections%rowtype;
  research_consented_at timestamptz;
  research_concepts text[];
  research_note text;
begin
  if learner_id is null then
    raise exception using errcode = '42501', message = 'Learning account required';
  end if;
  if not experiment_private.valid_unit_metacognition(p_node_id, p_version, concept_ids)
    or char_length(clean_note) > 500 then
    raise exception using errcode = '22023', message = 'Invalid unit reflection';
  end if;

  insert into public.user_learning_completions (user_id, node_id) values (learner_id, p_node_id)
    on conflict (user_id, node_id) do nothing;

  if cardinality(concept_ids) > 0 or clean_note <> '' then
    -- Lock the completion even if it already existed so edits to this unit are serialized.
    perform 1 from public.user_learning_completions c
      where c.user_id = learner_id and c.node_id = p_node_id for update of c;

    -- Serialize research capture with both consent changes and withdrawal.
    select p.reflection_consented_at into research_consented_at from experiment_private.participants p
      where p.user_id = learner_id and p.consented_at is not null and p.withdrawn_at is null
        and p.reflection_consent_version = 'metacognition-consent/1'
        and p.reflection_consented_at <= clock_timestamp()
      for share of p;

    if research_consented_at is not null then
      select r.* into previous_reflection from public.unit_metacognition r
        where r.user_id = learner_id and r.node_id = p_node_id;
    end if;

    insert into public.unit_metacognition as saved (user_id, node_id, version, concept_ids, note, updated_at)
      values (learner_id, p_node_id, p_version,
        array(select c.choice from unnest(concept_ids) as c(choice) order by c.choice collate "C"),
        clean_note, clock_timestamp())
      on conflict (user_id, node_id) do update set
        version = excluded.version, concept_ids = excluded.concept_ids, note = excluded.note,
        updated_at = excluded.updated_at
      where (saved.version, saved.concept_ids, saved.note)
        is distinct from (excluded.version, excluded.concept_ids, excluded.note)
      returning saved.* into reflection;

    if found and research_consented_at is not null then
      -- Include changed fields and fields already shared during this consent period.
      select r.* into shared_reflection from experiment_private.research_reflections r
        where r.user_id = learner_id and r.node_id = p_node_id and r.captured_at >= research_consented_at;
      research_concepts := case
        when reflection.concept_ids is distinct from previous_reflection.concept_ids then reflection.concept_ids
        when reflection.concept_ids = shared_reflection.concept_ids then shared_reflection.concept_ids
        else '{}'::text[]
      end;
      research_note := case
        when reflection.note is distinct from previous_reflection.note then reflection.note
        when reflection.note = shared_reflection.note then shared_reflection.note
        else ''
      end;

      if cardinality(research_concepts) > 0 or research_note <> '' then
        insert into experiment_private.research_reflections (user_id, node_id, version, concept_ids, note, captured_at)
          values (learner_id, p_node_id, reflection.version, research_concepts, research_note, reflection.updated_at)
          on conflict (user_id, node_id) do update set
            version = excluded.version, concept_ids = excluded.concept_ids, note = excluded.note,
            captured_at = excluded.captured_at;
      elsif shared_reflection.user_id is not null then
        delete from experiment_private.research_reflections r
          where r.user_id = learner_id and r.node_id = p_node_id;
      end if;
    end if;
  end if;

  if reflection.user_id is null then
    select r.* into reflection from public.unit_metacognition r
      where r.user_id = learner_id and r.node_id = p_node_id;
  end if;
  if reflection.user_id is null then
    return null;
  end if;
  return to_jsonb(reflection) - 'user_id';
end;
$$;

create function public.complete_unit_with_metacognition(
  p_node_id text, p_version text, p_concept_ids text[], p_note text
) returns jsonb
language sql security invoker set search_path = '' as $$
  select experiment_private.complete_unit_with_metacognition(p_node_id, p_version, p_concept_ids, p_note);
$$;

revoke all on function experiment_private.complete_unit_with_metacognition(text, text, text[], text),
  public.complete_unit_with_metacognition(text, text, text[], text) from public, anon, authenticated, service_role;
grant execute on function experiment_private.complete_unit_with_metacognition(text, text, text[], text),
  public.complete_unit_with_metacognition(text, text, text[], text) to authenticated;

alter table experiment_private.research_operations
  drop constraint research_operations_action_check,
  add constraint research_operations_action_check check (action in ('export', 'withdraw', 'export_reflections'));

create function experiment_private.export_reflections() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  operator_id uuid := experiment_private.require_research_operator();
  snapshot jsonb;
begin
  with active as materialized (
    select p.user_id, ids.participant_id, p.reflection_consented_at
    from experiment_private.participants p
    join experiment_private.research_participant_ids ids using (user_id)
    where p.consented_at is not null and p.withdrawn_at is null
      and p.reflection_consent_version = 'metacognition-consent/1'
      and p.reflection_consented_at <= statement_timestamp()
    order by p.user_id
    for share of p
  )
  select jsonb_build_object(
    'manifest', jsonb_build_array(jsonb_build_object('schema_version', 'reflections/1', 'exported_at', statement_timestamp())),
    'reflections', coalesce(jsonb_agg(jsonb_build_object(
      'participant_id', a.participant_id, 'node_id', r.node_id, 'version', r.version,
      'concept_ids', r.concept_ids, 'note', r.note
    ) order by a.participant_id, r.node_id), '[]'::jsonb)
  ) into snapshot from active a join experiment_private.research_reflections r using (user_id)
    where r.captured_at >= a.reflection_consented_at;

  insert into experiment_private.research_operations (operator_id, action) values (operator_id, 'export_reflections');
  return snapshot;
end;
$$;

create function public.export_experiment_reflections() returns jsonb
language sql security invoker set search_path = '' as $$
  select experiment_private.export_reflections();
$$;

revoke all on function experiment_private.export_reflections(), public.export_experiment_reflections()
  from public, anon, authenticated, service_role;
grant execute on function experiment_private.export_reflections(), public.export_experiment_reflections() to authenticated;
