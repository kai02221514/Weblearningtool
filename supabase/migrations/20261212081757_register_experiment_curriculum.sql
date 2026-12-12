-- Keep historical node identities admissible while registering the opt-in study curriculum.
-- The new node IDs prevent completion and reflection state from crossing curriculum versions.

alter table public.user_learning_completions
  drop constraint user_learning_completions_node_id_check,
  add constraint user_learning_completions_node_id_check check (node_id in (
    'html-000', 'html-010', 'html-020', 'html-021', 'html-022', 'html-031',
    'html-040', 'css-000', 'css-010', 'css-011', 'css-020', 'css-060',
    'html-800', 'html-810', 'html-840', 'html-880', 'css-811', 'js-810', 'js-820', 'js-830'
  ));

alter table public.user_practice_reviews
  drop constraint user_practice_reviews_node_id_check,
  add constraint user_practice_reviews_node_id_check check (node_id in (
    'html-000', 'html-010', 'html-020', 'html-021', 'html-022', 'html-031',
    'html-040', 'css-000', 'css-010', 'css-011', 'css-020', 'css-060',
    'html-800', 'html-810', 'html-840', 'html-880', 'css-811', 'js-810', 'js-820', 'js-830'
  ));

alter table experiment_private.completions
  drop constraint completions_node_id_check,
  add constraint completions_node_id_check check (node_id in (
    'html-000', 'html-010', 'html-020', 'html-021', 'html-022', 'html-031',
    'html-040', 'css-000', 'css-010', 'css-011', 'css-020', 'css-060',
    'html-800', 'html-810', 'html-840', 'html-880', 'css-811', 'js-810', 'js-820', 'js-830'
  ));

alter domain experiment_private.survey_node_id drop constraint survey_node_id_check;
alter domain experiment_private.survey_node_id
  add constraint survey_node_id_check check (value in (
    'html-000', 'html-010', 'html-020', 'html-021', 'html-022', 'html-031',
    'html-040', 'css-000', 'css-010', 'css-011', 'css-020', 'css-060',
    'html-800', 'html-810', 'html-840', 'html-880', 'css-811', 'js-810', 'js-820', 'js-830'
  ));

alter table public.user_practice_reviews
  drop constraint user_practice_reviews_error_ids_check,
  add constraint user_practice_reviews_error_ids_check check (
    array_position(error_ids, null) is null
    and cardinality(error_ids) <= 6
    and error_ids <@ array[
      'E_HTML_MISSING_CLOSING_TAG', 'E_HTML_INVALID_NESTING',
      'E_HTML_MISSING_REQUIRED_ATTR', 'E_HTML_HEADING_STRUCTURE',
      'E_CSS_SYNTAX_MISSING_SEMICOLON', 'E_HTML_CSS_ROLE_CONFUSION',
      'E_EXP_FORM_INPUT_NAME', 'E_EXP_CSS_DECLARATION_SEPARATOR', 'E_EXP_JS_DOM_SELECTOR',
      'E_EXP_JS_EVENT_BINDING', 'E_EXP_JS_PREVENT_DEFAULT', 'E_EXP_JS_FORMDATA_KEY', 'E_EXP_JS_HTML_OUTPUT'
    ]
  );

alter table experiment_private.survey_errors
  drop constraint survey_errors_error_code_check,
  add constraint survey_errors_error_code_check check (error_code in (
      'E_HTML_INVALID_NESTING', 'E_CSS_SYNTAX_MISSING_SEMICOLON',
      'E_EXP_FORM_INPUT_NAME', 'E_EXP_CSS_DECLARATION_SEPARATOR', 'E_EXP_JS_DOM_SELECTOR',
      'E_EXP_JS_EVENT_BINDING', 'E_EXP_JS_PREVENT_DEFAULT', 'E_EXP_JS_FORMDATA_KEY', 'E_EXP_JS_HTML_OUTPUT'
  ));

-- Preserve visit ownership, active consent, frozen snapshots, and idempotent event writes.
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

-- Keep prior concept definitions queryable without allowing them on new curriculum nodes.
create or replace function experiment_private.valid_unit_metacognition(
  p_node_id text, p_version text, p_concept_ids text[]
) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce((
    select p_version = options.version
      and coalesce(array_ndims(p_concept_ids), 1) = 1
      and cardinality(p_concept_ids) = (select count(distinct choice) from unnest(p_concept_ids) as c(choice))
      and (p_concept_ids = array['none'] or p_concept_ids <@ options.concept_ids)
    from (
      select 'metacognition/1' as version, legacy.node_id, legacy.concept_ids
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
      ) as legacy(node_id, concept_ids)
      union all
      select 'metacognition/experiment-v1', curriculum.node_id, curriculum.concept_ids
      from (values
        ('html-800', array['html-structure', 'css-appearance', 'js-interaction']),
        ('html-810', array['doctype', 'html-root', 'head-body']),
        ('html-840', array['ordered-list', 'unordered-list', 'list-item']),
        ('html-880', array['label-link', 'field-name', 'submit-button']),
        ('css-811', array['rule-set', 'property-value', 'declaration-separator']),
        ('js-810', array['select-by-id', 'current-value', 'missing-element']),
        ('js-820', array['event-kind', 'callback', 'default-action']),
        ('js-830', array['form-data', 'validate-text', 'append-text'])
      ) as curriculum(node_id, concept_ids)
    ) as options
    where options.node_id = p_node_id
  ), false);
$$;
