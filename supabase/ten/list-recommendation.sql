-- TEN-09. Apply once after TEN-06 and TEN-08, before TEN-10 (app-survey.sql).
begin;
set local lock_timeout = '3s';

do $guard$
begin
  if public.experiment_catalog_version('experiment-lessons/ten-v2') is distinct from 'experiment-ten/v1'
    or (select required_consent_version from experiment_private.survey_versions
        where active and version = 'follow-up/5') is distinct from 'follow-up-consent/6'
    or to_regprocedure('experiment_private.require_ten_signup_notice()') is null then
    raise exception using errcode = '55000', message = 'Expected the ten-chapter participation database';
  end if;
end;
$guard$;

-- Keep display_id exclusive to actual recommendation clicks. Existing visits
-- have neither field, even when their unit happened to appear in a display.
alter table experiment_private.survey_visits
  add column list_display_id uuid,
  add column recommendation_influence text,
  add constraint ten_list_answer check (
    (list_display_id is null and recommendation_influence is null)
    or (entry = 'list' and list_display_id is not null and recommendation_influence is not null
        and recommendation_influence in ('yes','no'))
  ),
  add foreign key (user_id, list_display_id, node_id)
    references experiment_private.survey_candidates(user_id, display_id, node_id);

-- Only the new /7 notice includes the list question. Keep it disabled for
-- existing /6 learners, also during the interval before TEN-10 is applied.
create function experiment_private.has_list_recommendation_consent() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from experiment_private.participants
    where user_id = auth.uid() and consent_version = 'follow-up-consent/7'
      and consented_at is not null and withdrawn_at is null and metrics_scope is not null
  );
$$;
revoke all on function experiment_private.has_list_recommendation_consent()
  from public, anon, authenticated, service_role;
grant execute on function experiment_private.has_list_recommendation_consent() to authenticated;

create or replace function public.get_experiment_progress() returns jsonb
language sql security invoker set search_path = '' as $$
  select progress || jsonb_build_object('list_recommendation_question',
    progress ? 'metrics_scope' and progress->'survey_stage_tracking' = 'true'::jsonb
    and experiment_private.has_list_recommendation_consent())
  from experiment_private.read_progress() progress;
$$;

-- Reuse the existing handler for ordinary starts, displays, stages and completions.
alter function experiment_private.log_survey_event(text, uuid, jsonb) rename to log_standard_survey_event;
revoke all on function experiment_private.log_standard_survey_event(text, uuid, jsonb)
  from public, anon, authenticated, service_role;

create function experiment_private.log_survey_event(p_kind text, p_id uuid, p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  learner uuid;
  shown uuid;
  answer text;
begin
  if not coalesce(p_data ?| array['list_display_id','recommendation_influence'], false) then
    perform experiment_private.log_standard_survey_event(p_kind, p_id, p_data);
    return;
  end if;

  learner := experiment_private.lock_survey_participant();
  if exists (select from experiment_private.post_learning_surveys where user_id = learner) then
    raise exception using errcode = 'PT409', message = 'Learning has ended';
  end if;
  if not experiment_private.has_list_recommendation_consent() then
    raise exception using errcode = '42501', message = 'List recommendation consent required';
  end if;

  shown := (p_data->>'list_display_id')::uuid;
  answer := p_data->>'recommendation_influence';
  if p_kind is distinct from 'start' or p_data->>'entry' is distinct from 'list'
    or p_data->>'display_id' is not null or shown is null
    or answer is null or answer not in ('yes','no')
    or jsonb_typeof(p_data->'material_version') is distinct from 'string'
    or jsonb_typeof(p_data->'question_set_version') is distinct from 'string'
    or not exists (
      -- Use the exact display in the learner's tab and current assessment
      -- scope. Another tab may have recorded a different display meanwhile.
      select from experiment_private.survey_candidates c
      join experiment_private.survey_displays d on (d.user_id,d.id) = (c.user_id,c.display_id)
      join experiment_private.participants p on (p.user_id,p.metrics_scope) = (d.user_id,d.assessment_scope)
      where c.user_id = learner and c.display_id = shown
        and c.node_id = p_data->>'node_id' and c.startable
    ) then
    raise exception using errcode = '22023', message = 'Invalid list recommendation answer';
  end if;

  insert into experiment_private.survey_visits
    (user_id, id, node_id, entry, list_display_id, recommendation_influence, material_version, question_set_version)
    values (learner, p_id, p_data->>'node_id', 'list', shown, answer,
      p_data->>'material_version', p_data->>'question_set_version')
    on conflict (user_id, id) do nothing;
  if not found and not exists (
    select from experiment_private.survey_visits
    where user_id = learner and id = p_id and node_id = p_data->>'node_id'
      and list_display_id = shown and recommendation_influence = answer
      and material_version = p_data->>'material_version' and question_set_version = p_data->>'question_set_version'
  ) then
    raise exception using errcode = '22023', message = 'Conflicting learning visit';
  end if;
end;
$$;
revoke all on function experiment_private.log_survey_event(text, uuid, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function experiment_private.log_survey_event(text, uuid, jsonb) to authenticated;

-- The existing exporter checks the operator, locks active participants and
-- writes one audit entry. Add only immutable fields of those exact visits.
alter function experiment_private.export_analysis() rename to export_analysis_v4;
revoke all on function experiment_private.export_analysis_v4() from public, anon, authenticated, service_role;
create function experiment_private.export_analysis() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  snapshot jsonb := experiment_private.export_analysis_v4();
  visits jsonb;
begin
  select coalesce(jsonb_agg(row_data || jsonb_build_object(
      'list_display_id', v.list_display_id, 'recommendation_influence', v.recommendation_influence
    ) order by seq), '[]'::jsonb)
  into visits
  from jsonb_array_elements(snapshot->'visits') with ordinality as items(row_data, seq)
  join experiment_private.research_participant_ids ids on ids.participant_id = (row_data->>'participant_id')::uuid
  join experiment_private.survey_visits v on v.user_id = ids.user_id and v.id = (row_data->>'visit_id')::uuid;

  return jsonb_set(snapshot, '{manifest,0,schema_version}', '"analysis/5"') ||
    jsonb_build_object('visits', visits, 'route_references', coalesce(snapshot->'route_references', '[]'::jsonb));
end;
$$;
revoke all on function experiment_private.export_analysis() from public, anon, authenticated, service_role;
grant execute on function experiment_private.export_analysis() to authenticated;
commit;
