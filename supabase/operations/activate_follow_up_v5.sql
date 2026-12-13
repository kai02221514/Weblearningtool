-- Run once on the designated experiment DB, before enrollment. This is an
-- explicit operator action, never an automatic part of migrations or login.
do $activate$
declare
  current_version text;
  form experiment_private.survey_versions%rowtype;
  expected_ids constant text[] := array[
    'next_clarity','reason_understanding','recommendation_acceptance','reason_acceptance','timing_fit',
    'error_explanation','review_guidance',
    'material_difficulty_html','material_difficulty_css','material_difficulty_js',
    'practice_difficulty_html','practice_difficulty_css','practice_difficulty_js',
    'reflection_understanding','reflection_future_practice','continuation_intent',
    'learning_continuation_intent','initial_recommendation_fit','learning_sequence_fit'
  ];
begin
  lock table experiment_private.survey_versions in share row exclusive mode;
  select version into strict current_version from experiment_private.survey_versions where active;
  if current_version not in ('follow-up/1','follow-up/2','follow-up/3','follow-up/4','follow-up/5') then
    raise exception 'Unexpected active questionnaire. Refusing to replace it.';
  end if;
  select * into strict form from experiment_private.survey_versions where version='follow-up/5';
  if form.required_consent_version is distinct from 'follow-up-consent/6'
    or not exists (select from experiment_private.survey_versions old where old.version='follow-up/4'
      and old.questions=(form.questions - 18 - 17) and old.scale=form.scale)
    or not exists (select from pg_trigger where tgrelid='experiment_private.post_learning_surveys'::regclass
      and tgname='require_route_survey_completion' and tgenabled in ('O','A'))
    or array(select q->>'id' from jsonb_array_elements(form.questions) q) is distinct from expected_ids
    or exists (select from jsonb_array_elements(form.questions) q
      where jsonb_array_length(coalesce(q->'scale', form.scale)) <> 5)
    or to_regprocedure('experiment_private.survey_tracks_stages(uuid)') is null
    or to_regprocedure('public.export_learning_metrics()') is null
    or not exists (select from pg_trigger where tgrelid='experiment_private.post_learning_surveys'::regclass
      and tgname='stamp_survey_scope' and tgenabled in ('O','A'))
    or not exists (select from pg_trigger where tgrelid='experiment_private.participants'::regclass
      and tgname='set_metrics_scope' and tgenabled in ('O','A')) then
    raise exception 'Check the 19-item definition and extended learning data migration before activation.';
  end if;
  if current_version <> 'follow-up/5' then
    update experiment_private.survey_versions set active=false where version=current_version;
    update experiment_private.survey_versions set active=true where version='follow-up/5';
  end if;
end;
$activate$;

select version, jsonb_array_length(questions) as question_count
from experiment_private.survey_versions where active;
