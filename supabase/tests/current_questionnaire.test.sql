begin;
create extension if not exists pgtap with schema extensions;
select plan(15);
insert into auth.users(id,email,raw_user_meta_data)
select ('a5800000-0000-4000-8000-00000000000'||i)::uuid, 'survey-check-'||i||'@example.invalid',
  '{"display_name":"Synthetic"}' from generate_series(1,5) i;
insert into experiment_private.participants(user_id,consent_version,consented_at)
select ('a5800000-0000-4000-8000-00000000000'||i)::uuid,
  case when i=1 or i=4 then 'follow-up-consent/2' else 'follow-up-consent/3' end, now()
from generate_series(1,4) i;
insert into experiment_private.research_operators values ('a5800000-0000-4000-8000-000000000005');
insert into auth.sessions(id,user_id,created_at) values
  ('a5800000-0000-4000-9000-000000000005','a5800000-0000-4000-8000-000000000005',now());

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"a5800000-0000-4000-8000-000000000001","role":"authenticated"}';
select public.save_experiment_diagnosis('no','none','roles_unknown');
select set_config('test.prior', public.finish_experiment_learning()::text,true);
reset role;
update experiment_private.survey_versions set active=false where active;
update experiment_private.survey_versions set active=true where version='follow-up/2';
select is((select version from experiment_private.survey_versions where active),'follow-up/2','current numeric form is active');
set local role authenticated;
select is(public.get_experiment_survey(), current_setting('test.prior')::jsonb, 'existing form is unchanged');
set local "request.jwt.claims" = '{"sub":"a5800000-0000-4000-8000-000000000004","role":"authenticated"}';
select public.save_experiment_diagnosis('no','none','roles_unknown');
select is(public.finish_experiment_learning()->>'version','follow-up/2','version 2 consent receives the numeric form');
select ok(not (public.get_experiment_survey() ? 'feedback_enabled'),'version 2 consent has no comment');

-- Exercise both a complete run with recommendation and natural error support,
-- and an all-list run without any eligible error.
create function pg_temp.run_course(with_support boolean) returns jsonb language plpgsql as $$
declare
  unit text;
  visit uuid;
  card uuid := gen_random_uuid();
  scope uuid := (public.get_experiment_progress()->>'metrics_scope')::uuid;
begin
  perform public.answer_initial_assessment(scope,'no','none','roles_unknown');
  foreach unit in array array['html-800','html-810','html-840','html-880','css-811','js-810','js-820','js-830'] loop
    visit := gen_random_uuid();
    if with_support and unit='css-811' then
      perform public.log_experiment_survey_event('display',card,
        '{"route_version":"route-spec/1.2","catalog_version":"experiment-todo/v2","data_version":"experiment-errors/v1",
          "candidates":[{"node_id":"css-811","position":1,"startable":true,"reasons":["NEXT_UNLOCKED"]}]}');
      perform public.log_experiment_survey_event('start',visit,
        jsonb_build_object('node_id',unit,'entry','recommendation','display_id',card));
    else
      perform public.log_experiment_survey_event('start',visit,jsonb_build_object('node_id',unit,'entry','list'));
    end if;
    perform public.log_experiment_survey_event('stage',visit,'{"stage":"quiz"}');
    if unit <> 'html-800' then
      perform public.log_experiment_survey_event('stage',visit,'{"stage":"practice"}');
    end if;
    if with_support and unit='css-811' then
      perform public.log_experiment_survey_event('error',gen_random_uuid(),jsonb_build_object(
        'visit_id',visit,'origin','natural','error_code','E_EXP_CSS_DECLARATION_SEPARATOR',
        'explanation_shown',true,'review_shown',true));
    end if;
    perform public.log_experiment_survey_event('stage',visit,'{"stage":"reflection"}');
    perform public.log_experiment_survey_event('complete',visit,'{}');
  end loop;
  return public.finish_experiment_learning();
end;
$$;
set local "request.jwt.claims" = '{"sub":"a5800000-0000-4000-8000-000000000002","role":"authenticated"}';
select is(public.get_experiment_progress()->>'survey_stage_tracking','true','stages are recorded from the beginning');
select set_config('test.form',pg_temp.run_course(true)::text,true);
select is(public.get_experiment_survey()->>'version','follow-up/2','current questionnaire selected');
select is(public.get_experiment_survey()->>'feedback_enabled','true','comment enabled for new consent');
select set_config('test.answers',(select jsonb_object_agg(q->>'id',3)::text
  from jsonb_array_elements(public.get_experiment_survey()->'questions') q where (q->>'available')::boolean),true);
select is((select count(*)::int from jsonb_object_keys(current_setting('test.answers')::jsonb)),15,'all 15 items eligible');
select throws_ok($$select public.submit_experiment_survey((current_setting('test.form')::jsonb->>'id')::uuid,
  (current_setting('test.answers')::jsonb - 'next_clarity') || '{"_feedback":"test"}')$$,
  '22023',null,'a comment does not replace the missing rating');
select is(public.submit_experiment_survey((current_setting('test.form')::jsonb->>'id')::uuid,
  current_setting('test.answers')::jsonb || '{"_feedback":"記入例"}')->>'feedback','記入例','comment and 15 ratings submitted');
select is(public.get_experiment_survey()->'answers',current_setting('test.answers')::jsonb,'all ratings restored');

set local "request.jwt.claims" = '{"sub":"a5800000-0000-4000-8000-000000000003","role":"authenticated"}';
select set_config('test.partial',pg_temp.run_course(false)::text,true);
select set_config('test.ratings',(select jsonb_object_agg(q->>'id',3)::text
  from jsonb_array_elements(public.get_experiment_survey()->'questions') q where (q->>'available')::boolean),true);
select is((select count(*)::int from jsonb_object_keys(current_setting('test.ratings')::jsonb)),9,'no recommendation display or natural error in this fixture');
select is(public.submit_experiment_survey((current_setting('test.partial')::jsonb->>'id')::uuid,
  current_setting('test.ratings')::jsonb)->>'feedback',null,'no comment required');
set local "request.jwt.claims" = '{"sub":"a5800000-0000-4000-8000-000000000005","role":"authenticated","session_id":"a5800000-0000-4000-9000-000000000005"}';
select is((select count(*)::int from jsonb_array_elements(public.export_experiment_analysis()->'answers') a
  where a->>'state'='answered' and a->>'survey_version'='follow-up/2'),24,'numeric responses in researcher export');
select is((select count(*)::int from jsonb_array_elements(public.export_learning_metrics()->'comments') c
  where c->>'feedback'='記入例'),1,'one written comment in supplemental export');
select * from finish();
rollback;
