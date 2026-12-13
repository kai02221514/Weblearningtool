begin;
create extension if not exists pgtap with schema extensions;
select plan(35);
insert into auth.users(id,email,raw_user_meta_data)
select ('a5800000-0000-4000-8000-00000000000'||i)::uuid, 'survey-check-'||i||'@example.invalid',
  '{"display_name":"Synthetic"}' from generate_series(1,9) i;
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
-- D-059: activate the revision while old tickets are still present.
set local "request.jwt.claims" = '{"sub":"a5800000-0000-4000-8000-000000000004","role":"authenticated"}';
select set_config('test.pending', public.get_experiment_survey()::text,true);
reset role;
insert into experiment_private.participants(user_id,consent_version,consented_at)
select ('a5800000-0000-4000-8000-00000000000'||i)::uuid,
  'follow-up-consent/'||case i when 8 then 3 when 9 then 2 else 4 end, now()
from generate_series(6,9) i;
select is(experiment_private.survey_version_for('a5800000-0000-4000-8000-000000000006'),null,
  'no legacy ticket for consent 4 before activation');
update experiment_private.survey_versions set active=false where active;
update experiment_private.survey_versions set active=true where version='follow-up/3';
set local role authenticated;
select is(public.finish_experiment_learning(),current_setting('test.pending')::jsonb,'unsubmitted ticket unchanged');
set local "request.jwt.claims" = '{"sub":"a5800000-0000-4000-8000-000000000002","role":"authenticated"}';
select is(public.get_experiment_survey()->'answers',current_setting('test.answers')::jsonb,'submitted v2 unchanged');
set local "request.jwt.claims" = '{"sub":"a5800000-0000-4000-8000-000000000008","role":"authenticated"}';
select is(pg_temp.run_course(false)->>'version','follow-up/2','consent 3 retains v2');
select is(public.get_experiment_survey()->>'feedback_enabled','true','consent 3 retains optional feedback');
set local "request.jwt.claims" = '{"sub":"a5800000-0000-4000-8000-000000000009","role":"authenticated"}';
select public.save_experiment_diagnosis('no','none','roles_unknown');
select is(public.finish_experiment_learning()->>'version','follow-up/2','consent 2 retains v2');
select ok(not (public.get_experiment_survey() ? 'feedback_enabled'),'consent 2 still excludes comments');

set local "request.jwt.claims" = '{"sub":"a5800000-0000-4000-8000-000000000006","role":"authenticated"}';
select public.record_learning_metric((public.get_experiment_progress()->>'metrics_scope')::uuid,
  gen_random_uuid(),null,'timer','{"action":"start"}');
select set_config('test.revised',pg_temp.run_course(true)::text,true);
select is(public.get_experiment_survey()->>'version','follow-up/3','consent 4 gets the revised form');
create function pg_temp.ratings() returns jsonb language sql as $$
  select jsonb_object_agg(q->>'id',4) from jsonb_array_elements(public.get_experiment_survey()->'questions') q
    where (q->>'available')::boolean
$$;
select is((select count(*)::int from jsonb_object_keys(pg_temp.ratings())),17,'all 17 items eligible');
select ok(pg_temp.ratings() ?& array['reason_acceptance','timing_fit','reflection_future_practice',
  'learning_continuation_intent','recommendation_acceptance','continuation_intent']
  and not pg_temp.ratings() ?| array['order_fit','reflection_next_action'],'distinct item IDs for the four changes');
select throws_ok($$select public.submit_experiment_survey((current_setting('test.revised')::jsonb->>'id')::uuid,
  (pg_temp.ratings() - 'reason_acceptance') || '{"_feedback":"test"}')$$,
  '22023',null,'a new item is required even with a comment');
select is(public.submit_experiment_survey((current_setting('test.revised')::jsonb->>'id')::uuid,
  pg_temp.ratings() || '{"_feedback":"改訂版記入例"}')->>'feedback','改訂版記入例','feedback saved with revised form');
select is(public.get_experiment_survey()->'answers',pg_temp.ratings(),'17 ratings restored');

set local "request.jwt.claims" = '{"sub":"a5800000-0000-4000-8000-000000000007","role":"authenticated"}';
select set_config('test.reduced',pg_temp.run_course(false)::text,true);
select is((select count(*)::int from jsonb_object_keys(pg_temp.ratings())),10,'10 items without recommendations or errors');
select ok(pg_temp.ratings() ?& array['reflection_future_practice','learning_continuation_intent']
  and not pg_temp.ratings() ?| array['reason_acceptance','timing_fit'],'only relevant items available');
select is(public.submit_experiment_survey((current_setting('test.reduced')::jsonb->>'id')::uuid,
  pg_temp.ratings())->>'feedback',null,'feedback remains optional');

set local "request.jwt.claims" = '{"sub":"a5800000-0000-4000-8000-000000000005","role":"authenticated","session_id":"a5800000-0000-4000-9000-000000000005"}';
select set_config('test.export',public.export_experiment_analysis()::text,true);
select is((select count(*)::int from jsonb_array_elements(current_setting('test.export')::jsonb->'answers') a
  where a->>'state'='answered' and a->>'survey_version'='follow-up/3'),27,'17 + 10 v3 ratings exported');
select is((select count(*)::int from jsonb_array_elements(current_setting('test.export')::jsonb->'answers') a
  where a->>'question_id'='reflection_future_practice' and a->>'reference_visit_id' is not null),2,
  'both revised reflection items reference the visit');
select is((select count(*)::int from jsonb_array_elements(current_setting('test.export')::jsonb->'questions') q
  where q->>'survey_version'='follow-up/3' and q->>'question_text' <> ''),17,'all revised labels exported');
select is((select count(*)::int from jsonb_array_elements(public.export_learning_metrics()->'comments') c
  where c->>'feedback'='改訂版記入例' and c->>'survey_id'=current_setting('test.revised')::jsonb->>'id'),1,
  'feedback links to revised ticket');
select * from finish();
rollback;
