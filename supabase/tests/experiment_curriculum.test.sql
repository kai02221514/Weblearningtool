begin;

create extension if not exists pgtap with schema extensions;
select plan(22);

insert into auth.users (id, email, raw_user_meta_data) values
  ('c8100000-0000-4000-8000-000000000001', 'curriculum-a@example.invalid', '{"display_name":"Synthetic A"}'),
  ('c8100000-0000-4000-8000-000000000002', 'curriculum-b@example.invalid', '{"display_name":"Synthetic B"}');
insert into experiment_private.participants (user_id, consent_version, consented_at) values
  ('c8100000-0000-4000-8000-000000000001', 'synthetic', now());

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"c8100000-0000-4000-8000-000000000001","role":"authenticated"}';

select lives_ok(
  $$select public.complete_unit_with_metacognition('html-010','metacognition/1','{doctype}','旧版')$$,
  'legacy unit and reflection stay writable');
select lives_ok(
  $$select public.complete_unit_with_metacognition('html-810','metacognition/experiment-v1','{doctype}','実験版')$$,
  'experiment unit and reflection can be written independently');
select results_eq(
  $$select node_id, version, note from public.unit_metacognition order by node_id$$,
  $$values ('html-010','metacognition/1','旧版'),('html-810','metacognition/experiment-v1','実験版')$$,
  'both versions of personal reflection remain readable');
select throws_ok(
  $$select public.complete_unit_with_metacognition('html-810','metacognition/1','{doctype}','')$$,
  '22023', null, 'a legacy reflection version cannot be used on a new node');
select throws_ok(
  $$select public.complete_unit_with_metacognition('html-010','metacognition/experiment-v1','{doctype}','')$$,
  '22023', null, 'a new reflection version cannot be used on a legacy node');
select throws_ok(
  $$select public.complete_unit_with_metacognition('html-880','metacognition/experiment-v1','{form-data}','')$$,
  '22023', null, 'an experiment reflection rejects concepts from other units');
select lives_ok(
  $$select public.save_practice_review('js-830', array['E_EXP_JS_FORMDATA_KEY', 'E_EXP_JS_HTML_OUTPUT'])$$,
  'practice review can save the new error IDs without code or input text');
select throws_ok(
  $$select public.save_practice_review('js-830', array['E_EXP_UNKNOWN'])$$,
  '23514', null, 'practice review still rejects an unknown error ID');

select public.save_experiment_diagnosis('no','none','unknown');
select lives_ok($$select public.log_experiment_survey_event('display','c8100000-0000-4000-8001-000000000001',
  '{"route_version":"route-spec/1.1","catalog_version":"experiment/v1","data_version":"experiment/v1","candidates":[
    {"node_id":"js-830","position":1,"startable":true,"reasons":["NEXT_UNLOCKED"]}
  ]}')$$, 'versioned recommendation may reference an experiment node');
select throws_ok($$select public.log_experiment_survey_event('display','c8100000-0000-4000-8001-000000000002',
  '{"route_version":"route-spec/1.1","catalog_version":"experiment/v1","data_version":"experiment/v1","candidates":[
    {"node_id":"js-999","position":1,"startable":true,"reasons":["NEXT_UNLOCKED"]}
  ]}')$$, '23514', null, 'unregistered course nodes remain invalid in recommendations');
select lives_ok($$select public.log_experiment_survey_event('start','c8100000-0000-4000-8002-000000000001',
  '{"node_id":"js-830","entry":"recommendation","display_id":"c8100000-0000-4000-8001-000000000001"}')$$,
  'experiment recommendation can be joined with a visit');
select throws_ok($$select public.log_experiment_survey_event('error','c8100000-0000-4000-8003-000000000001',
  '{"visit_id":"c8100000-0000-4000-8002-000000000001","error_code":"E_EXP_JS_EVENT_BINDING","origin":"natural",
    "explanation_shown":true,"review_shown":true}')$$,
  '22023', null, 'a registered error cannot be linked to an unrelated visit unit');
select lives_ok($$select public.log_experiment_survey_event('error','c8100000-0000-4000-8003-000000000001',
  '{"visit_id":"c8100000-0000-4000-8002-000000000001","error_code":"E_EXP_JS_FORMDATA_KEY","origin":"natural",
    "explanation_shown":true,"review_shown":true}')$$,
  'new natural practice error can be logged in its assigned unit');
select lives_ok($$select public.log_experiment_survey_event('error','c8100000-0000-4000-8003-000000000001',
  '{"visit_id":"c8100000-0000-4000-8002-000000000001","error_code":"E_EXP_JS_FORMDATA_KEY","origin":"natural",
    "explanation_shown":true,"review_shown":true}')$$,
  'retrying that error is safe');
select lives_ok($$select public.log_experiment_survey_event('complete','c8100000-0000-4000-8002-000000000001','{}')$$,
  'completing the visit records experiment progress');
select is(public.get_experiment_progress()->'completed_node_ids','["js-830"]'::jsonb,
  'saved experiment progress includes the selected curriculum node');
select is(public.finish_experiment_learning()->>'recommendation_node_id','js-830',
  'the issued survey references that recommendation');
select is(public.get_experiment_survey()->>'error_code','E_EXP_JS_FORMDATA_KEY',
  'the issued survey references the new natural error');

reset role;
select is((select count(*) from experiment_private.survey_errors),1::bigint,
  'one logical error has one row after retry');
select is((select count(*) from experiment_private.research_reflections),0::bigint,
  'research consent alone does not collect either personal reflection');

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"c8100000-0000-4000-8000-000000000002","role":"authenticated"}';
select is((select count(*) from public.unit_metacognition),0::bigint,
  'a second user cannot read either personal reflection');
select throws_ok($$select public.complete_experiment_unit('js-830')$$,
  '42501', null, 'the new units do not bypass consent');

select * from finish();
rollback;
