begin;

create extension if not exists pgtap with schema extensions;
select plan(25);

insert into auth.users (id, email, raw_user_meta_data) values
  ('b5000000-0000-4000-8000-000000000001', 'survey-a@example.invalid', '{"display_name":"Survey A"}'),
  ('b5000000-0000-4000-8000-000000000002', 'survey-b@example.invalid', '{"display_name":"Survey B"}');
insert into experiment_private.participants (user_id, consent_version, consented_at) values
  ('b5000000-0000-4000-8000-000000000001', 'synthetic', now()),
  ('b5000000-0000-4000-8000-000000000002', 'synthetic', now());

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"b5000000-0000-4000-8000-000000000001","role":"authenticated"}';
select public.save_experiment_diagnosis('no', 'none', 'unknown');
select is(public.get_experiment_survey(), null::jsonb, 'there is no survey before ending');
select public.log_experiment_survey_event('display', 'b5000000-0000-4000-8001-000000000001',
  '{"route_version":"route-spec/1.1","catalog_version":"1.0.0","data_version":"1.0.0","candidates":[
    {"node_id":"html-021","position":1,"startable":true,"reasons":["NEXT_UNLOCKED"]}
  ]}');
select public.log_experiment_survey_event('start', 'b5000000-0000-4000-8002-000000000001',
  '{"node_id":"html-021","entry":"recommendation","display_id":"b5000000-0000-4000-8001-000000000001"}');
select public.log_experiment_survey_event('complete', 'b5000000-0000-4000-8002-000000000001', '{}');
select public.log_experiment_survey_event('start', 'b5000000-0000-4000-8002-000000000002',
  '{"node_id":"html-020","entry":"list"}');
select public.log_experiment_survey_event('display', 'b5000000-0000-4000-8001-000000000002',
  '{"route_version":"route-spec/1.1","catalog_version":"1.0.0","data_version":"1.0.0","candidates":[
    {"node_id":"html-020","position":1,"startable":true,"reasons":["IN_PROGRESS"]}
  ]}');
select public.log_experiment_survey_event('error', 'b5000000-0000-4000-8003-000000000001',
  '{"visit_id":"b5000000-0000-4000-8002-000000000001","error_code":"E_HTML_INVALID_NESTING","origin":"natural",
    "explanation_shown":true,"review_shown":false}');
select public.log_experiment_survey_event('error', 'b5000000-0000-4000-8003-000000000002',
  '{"visit_id":"b5000000-0000-4000-8002-000000000001","error_code":"E_HTML_INVALID_NESTING","origin":"seeded",
    "explanation_shown":true,"review_shown":true}');

select is(public.finish_experiment_learning() #>> '{questions,3,available}', 'true', 'completing the recommended visit enables the order item');
select is(public.finish_experiment_learning() #>> '{questions,5,available}', 'false', 'a later seeded error does not supply review eligibility');
select is(public.finish_experiment_learning()->>'recommendation_node_id', 'html-021',
  'the participant sees the actual recommendation visit, not the later list visit or display');
select is(public.get_experiment_survey()->>'error_code', 'E_HTML_INVALID_NESTING',
  'the read payload includes the frozen natural error category');
select is(public.finish_experiment_learning(), public.get_experiment_survey(), 'retry returns the same issued survey');
select set_config('test.v1_complete', '{"next_clarity":4,"reason_understanding":3,"recommendation_acceptance":5,
  "order_fit":2,"error_explanation":1}', true);
select throws_ok($$select public.submit_experiment_survey((public.get_experiment_survey()->>'id')::uuid,
  current_setting('test.v1_complete')::jsonb || '{"review_guidance":4}')$$,
  '22023', null, 'an ineligible score is rejected');
select throws_ok($$select public.submit_experiment_survey((public.get_experiment_survey()->>'id')::uuid,
  current_setting('test.v1_complete')::jsonb || '{"next_clarity":6}')$$,
  '22023', null, 'the version scale is enforced');
select throws_ok($$select public.submit_experiment_survey((public.get_experiment_survey()->>'id')::uuid,
  current_setting('test.v1_complete')::jsonb - 'error_explanation')$$,
  '22023', null, 'v1 refuses a missing eligible score');
select is(public.get_experiment_survey()->'answers', 'null'::jsonb, 'invalid attempts leave the survey unsubmitted');
select is(public.submit_experiment_survey((public.get_experiment_survey()->>'id')::uuid,
  current_setting('test.v1_complete')::jsonb)->'answers',
  current_setting('test.v1_complete')::jsonb || '{"review_guidance":"not_applicable"}',
  'only eligible scores are required and the server marks ineligible items');
select is(public.submit_experiment_survey((public.get_experiment_survey()->>'id')::uuid, '{"next_clarity":2}') #>> '{answers,next_clarity}',
  '4', 'a later submit cannot change the original answer');
select throws_ok($$select public.log_experiment_survey_event('start','b5000000-0000-4000-8002-000000000003','{"node_id":"html-020","entry":"list"}')$$,
  'PT409', null, 'ending fixes the captured learning history');

reset role;
select results_eq(
  $$select s.node_id::text, v.entry, e.origin
    from experiment_private.post_learning_surveys s
    join experiment_private.survey_visits v on (v.user_id, v.id) = (s.user_id, s.visit_id)
    join experiment_private.survey_errors e on (e.user_id, e.id) = (s.user_id, s.error_id)
    where s.user_id = 'b5000000-0000-4000-8000-000000000001'$$,
  $$values ('html-021', 'recommendation', 'natural')$$,
  'snapshot joins the actual recommendation visit and natural error, even after display and study moved on');
update experiment_private.survey_versions set active = false where active;
insert into experiment_private.survey_versions
  select 'follow-up/test-revision', true, jsonb_set(questions, '{0,text}', '"Test revision"'), scale
  from experiment_private.survey_versions where version = 'follow-up/1';

set local role authenticated;
select is(public.get_experiment_survey()->>'version', 'follow-up/1', 'existing survey keeps its definition version');
select set_config('test.survey_id', public.get_experiment_survey()->>'id', true);
set local "request.jwt.claims" = '{"sub":"b5000000-0000-4000-8000-000000000002","role":"authenticated"}';
select is(public.get_experiment_survey(), null::jsonb, 'another participant cannot see the first survey');
select throws_ok($$select public.submit_experiment_survey(current_setting('test.survey_id')::uuid,'{}')$$,
  '42501', null, 'another participant cannot submit to a foreign survey');
select throws_ok($$select experiment_private.survey_payload('b5000000-0000-4000-8000-000000000001')$$,
  '42501', null, 'the private payload cannot be called with another participant ID');
select public.save_experiment_diagnosis('no', 'none', 'unknown');
select public.log_experiment_survey_event('display', 'b5000000-0000-4000-8001-000000000001',
  '{"route_version":"route-spec/1.1","catalog_version":"1.0.0","data_version":"1.0.0","candidates":[
    {"node_id":"html-010","position":1,"startable":false,"reasons":[]},
    {"node_id":"html-020","position":2,"startable":true,"reasons":["NEXT_UNLOCKED"]},
    {"node_id":"html-000","position":3,"startable":true,"reasons":["DIAGNOSIS_START"]}
  ]}');
select is(public.finish_experiment_learning() #>> '{questions,0,text}', 'Test revision', 'new surveys use updated definition data');
select is(public.get_experiment_survey()->>'recommendation_node_id', 'html-020',
  'without a recommendation visit the highest startable candidate is shown');
select is(public.get_experiment_survey()->'error_code', 'null'::jsonb, 'a participant without a natural error has no error context');
select throws_ok($$select * from experiment_private.survey_errors$$, '42501', null, 'direct log access is denied');

reset role;
-- Simulate a historical submission made when missingness codes were permitted.
update experiment_private.post_learning_surveys set submitted_at = now(),
  answers = '{"next_clarity":4,"reason_understanding":"unseen","recommendation_acceptance":"unanswered",
    "order_fit":"not_applicable","error_explanation":"not_applicable","review_guidance":"not_applicable"}'
  where user_id = 'b5000000-0000-4000-8000-000000000002';
set local role authenticated;
select set_config('test.legacy_survey', public.get_experiment_survey()::text, true);
select is(public.submit_experiment_survey((current_setting('test.legacy_survey')::jsonb->>'id')::uuid, '{}'),
  current_setting('test.legacy_survey')::jsonb, 'retry preserves an earlier submission including both missingness codes');
reset role;
update experiment_private.participants set withdrawn_at = now()
  where user_id = 'b5000000-0000-4000-8000-000000000001';
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"b5000000-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok($$select public.get_experiment_survey()$$, '42501', null, 'withdrawal denies reading survey context');
select throws_ok($$select public.submit_experiment_survey(current_setting('test.survey_id')::uuid,'{}')$$,
  '42501', null, 'withdrawal is checked before returning an idempotent submit');

select * from finish();
rollback;
