begin;

create extension if not exists pgtap with schema extensions;
select plan(58);

select is((select active from experiment_private.survey_versions where version = 'follow-up/2'),
  false, 'v2 requires operational activation');
select is((select required_consent_version from experiment_private.survey_versions where version = 'follow-up/2'),
  'follow-up-consent/2', 'v2 requires consent specific to the extended form and data');

insert into auth.users (id, email, raw_user_meta_data) values
  ('b5200000-0000-4000-8000-000000000001', 'follow-up-old@example.invalid', '{"display_name":"V1 issued"}'),
  ('b5200000-0000-4000-8000-000000000002', 'follow-up-new@example.invalid', '{"display_name":"V2 learning"}'),
  ('b5200000-0000-4000-8000-000000000003', 'follow-up-fallback@example.invalid', '{"display_name":"V1 fallback"}'),
  ('b5200000-0000-4000-8000-000000000004', 'follow-up-empty@example.invalid', '{"display_name":"V2 no visit"}'),
  ('b5200000-0000-4000-8000-000000000005', 'follow-up-unconsented@example.invalid', '{"display_name":"No consent"}');
insert into experiment_private.participants (user_id, consent_version, consented_at) values
  ('b5200000-0000-4000-8000-000000000001', 'synthetic', now()),
  ('b5200000-0000-4000-8000-000000000002', 'follow-up-consent/2', now()),
  ('b5200000-0000-4000-8000-000000000003', 'synthetic', now()),
  ('b5200000-0000-4000-8000-000000000004', 'follow-up-consent/2', now()),
  ('b5200000-0000-4000-8000-000000000005', null, null);

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"b5200000-0000-4000-8000-000000000001","role":"authenticated"}';
select public.save_experiment_diagnosis('no', 'none', 'unknown');
select is(public.finish_experiment_learning()->>'version', 'follow-up/1', 'issuer continues to issue v1 by default');
select set_config('test.v1_payload', public.get_experiment_survey()::text, true);

set local "request.jwt.claims" = '{"sub":"b5200000-0000-4000-8000-000000000002","role":"authenticated"}';
select public.save_experiment_diagnosis('no', 'none', 'unknown');
select is(public.get_experiment_progress()->'survey_stage_tracking', 'false'::jsonb,
  'v2 consent does not start recording before activation');
select public.log_experiment_survey_event('start','b5200000-0000-4000-8002-000000000001',
  '{"node_id":"html-800","entry":"list"}');
select throws_ok($$select public.log_experiment_survey_event('stage','b5200000-0000-4000-8002-000000000001','{"stage":"practice"}')$$,
  '42501', null, 'inactive v2 rejects stage writes');

reset role;
update experiment_private.survey_versions set active = false where active;
set local role authenticated;
select is(public.get_experiment_progress()->'survey_stage_tracking', 'false'::jsonb,
  'zero active versions advertises no stage collection');
select throws_ok($$select public.log_experiment_survey_event('stage','b5200000-0000-4000-8002-000000000001','{"stage":"practice"}')$$,
  '42501', null, 'zero active versions does not accept stage writes');
select throws_ok($$select public.finish_experiment_learning()$$,
  'P0002', null, 'zero active versions stops new questionnaire issuance');
set local "request.jwt.claims" = '{"sub":"b5200000-0000-4000-8000-000000000001","role":"authenticated"}';
select is(public.get_experiment_survey(), current_setting('test.v1_payload')::jsonb,
  'issued questionnaires can still be restored while no new versions are issued');
reset role;
update experiment_private.survey_versions set active = true where version = 'follow-up/2';

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"b5200000-0000-4000-8000-000000000001","role":"authenticated"}';
select is(public.get_experiment_survey(), current_setting('test.v1_payload')::jsonb,
  'even an unsubmitted issued v1 retains the same payload after activation');

set local "request.jwt.claims" = '{"sub":"b5200000-0000-4000-8000-000000000003","role":"authenticated"}';
select public.save_experiment_diagnosis('no', 'none', 'unknown');
select is(public.get_experiment_progress()->'survey_stage_tracking', 'false'::jsonb,
  'legacy consent keeps the v1 data scope');
select public.log_experiment_survey_event('start','b5200000-0000-4000-8002-000000000003',
  '{"node_id":"js-810","entry":"list"}');
select throws_ok($$select public.log_experiment_survey_event('stage','b5200000-0000-4000-8002-000000000003','{"stage":"practice"}')$$,
  '42501', null, 'confirmed legacy consent cannot write the new stage');
select is(public.finish_experiment_learning()->>'version', 'follow-up/1',
  'legacy consent on a new survey receives the previous form');

set local "request.jwt.claims" = '{"sub":"b5200000-0000-4000-8000-000000000002","role":"authenticated"}';
select is(public.get_experiment_progress()->'survey_stage_tracking', 'true'::jsonb,
  'eligible v2 advertises tracking before issuance');
select throws_ok($$select public.log_experiment_survey_event('stage','b5200000-0000-4000-8002-000000000003','{"stage":"quiz"}')$$,
  '22023', null, 'a foreign visit cannot receive any stage');
select throws_ok($$select public.log_experiment_survey_event('stage','b5200000-0000-4000-8002-000000000001','{"stage":"quiz","score":1}')$$,
  '22023', null, 'extra client data such as a score is not accepted by the stage event');
select throws_ok($$select public.log_experiment_survey_event('stage','b5200000-0000-4000-8002-000000000001','{"stage":"other"}')$$,
  '22023', null, 'unknown stages are rejected');
select lives_ok($$select public.log_experiment_survey_event('stage','b5200000-0000-4000-8002-000000000001','{"stage":"quiz"}')$$,
  'the participant can register that the visit reached the quiz');
select lives_ok($$select public.log_experiment_survey_event('stage','b5200000-0000-4000-8002-000000000001','{"stage":"practice"}')$$,
  'reaching practice can be recorded before completing that unit');
select lives_ok($$select public.log_experiment_survey_event('stage','b5200000-0000-4000-8002-000000000001','{"stage":"practice"}')$$,
  'repeated notification of a stage succeeds without a second row');
select public.log_experiment_survey_event('start','b5200000-0000-4000-8002-000000000002',
  '{"node_id":"html-810","entry":"list"}');
select public.log_experiment_survey_event('stage','b5200000-0000-4000-8002-000000000002','{"stage":"reflection"}');
select public.log_experiment_survey_event('start','b5200000-0000-4000-8002-000000000004',
  '{"node_id":"css-811","entry":"list"}');
select public.log_experiment_survey_event('stage','b5200000-0000-4000-8002-000000000004','{"stage":"quiz"}');

select is(public.finish_experiment_learning()->>'version', 'follow-up/2',
  'qualified participant is issued the new version');
select set_config('test.v2_id', public.get_experiment_survey()->>'id', true);
select is(public.get_experiment_progress()->'survey_stage_tracking', 'false'::jsonb,
  'stage writes are no longer offered after issuance');
select is(jsonb_array_length(public.get_experiment_survey()->'questions'),15,
  'v2 keeps the original six questions and adds nine');
select is((select q->>'reference_node_id' from jsonb_array_elements(public.get_experiment_survey()->'questions') q
  where q->>'id' = 'material_difficulty_html'), 'html-810', 'material difficulty references the most recent HTML visit');
select is((select q->>'reference_node_id' from jsonb_array_elements(public.get_experiment_survey()->'questions') q
  where q->>'id' = 'practice_difficulty_html'), 'html-800', 'practice difficulty references actual earlier practice, not the last HTML visit');
select is((select q->'available' from jsonb_array_elements(public.get_experiment_survey()->'questions') q
  where q->>'id' = 'practice_difficulty_css'), 'false'::jsonb, 'quiz exposure cannot enable the CSS practice item');
select is((select q->'available' from jsonb_array_elements(public.get_experiment_survey()->'questions') q
  where q->>'id' = 'material_difficulty_js'), 'false'::jsonb, 'another learner’s JS visit does not enable these questions');
select is((select q->>'reference_node_id' from jsonb_array_elements(public.get_experiment_survey()->'questions') q
  where q->>'id' = 'reflection_next_action'), 'html-810', 'reflection screen supplies a reference without reflection collection consent or text');
select is((select q->'available' from jsonb_array_elements(public.get_experiment_survey()->'questions') q
  where q->>'id' = 'continuation_intent'), 'true'::jsonb, 'continuation intention is available after opening a unit');
select ok(not (select q ? 'reference_node_id' from jsonb_array_elements(public.get_experiment_survey()->'questions') q
  where q->>'id' = 'continuation_intent'), 'continuation intention has no arbitrary unit reference');
select is((select q #>> '{scale,2,label}' from jsonb_array_elements(public.get_experiment_survey()->'questions') q
  where q->>'id' = 'material_difficulty_html'), 'ちょうどよかった', 'difficulty uses a directional item scale');
select set_config('test.v2_complete', '{
  "material_difficulty_html":3,"material_difficulty_css":2,"practice_difficulty_html":5,
  "reflection_understanding":4,"reflection_next_action":1,"continuation_intent":4
}', true);
with valid as (select current_setting('test.v2_complete')::jsonb as scores)
select throws_ok(format('select public.submit_experiment_survey(%L::uuid, %L::jsonb)',
    current_setting('test.v2_id'), invalid.payload), '22023', null, invalid.reason)
from valid, lateral (values
  (scores || '{"practice_difficulty_css":4}', 'ineligible answers cannot be fabricated'),
  (scores || '{"material_difficulty_html":6}', 'a score outside the question scale is refused'),
  (scores || '{"unknown":3}', 'unrecognized questions are rejected'),
  ('{}'::jsonb, 'all scores missing'),
  (null::jsonb, 'null payload'),
  ('[]'::jsonb, 'non-object payload'),
  (scores - 'continuation_intent', 'a single missing item blocks submission'),
  (scores || '{"continuation_intent":null}', 'JSON null is not an answer'),
  (scores || '{"continuation_intent":"unseen"}', 'unseen is no longer accepted'),
  (scores || '{"continuation_intent":"unanswered"}', 'unanswered is no longer accepted'),
  (scores || '{"continuation_intent":"4"}', 'a numeric string is not a score'),
  (scores || '{"continuation_intent":""}', 'an empty string is not a score')
) as invalid(payload, reason);
select is(public.get_experiment_survey()->'answers', 'null'::jsonb,
  'the same v2 survey remains unsubmitted after invalid attempts');
select lives_ok($$select public.submit_experiment_survey(current_setting('test.v2_id')::uuid,
  current_setting('test.v2_complete')::jsonb)$$,
  'a complete v2 submission succeeds after correcting the answers');
select ok(public.get_experiment_survey()->'answers' @> (current_setting('test.v2_complete')::jsonb ||
  '{"practice_difficulty_css":"not_applicable"}'), 'scores and ineligible items are restored after reload');
select is(public.submit_experiment_survey(current_setting('test.v2_id')::uuid,'{"material_difficulty_html":2}')
    #>> '{answers,material_difficulty_html}', '3', 'submitting again does not rewrite saved answers');
select throws_ok($$select public.log_experiment_survey_event('stage','b5200000-0000-4000-8002-000000000001','{"stage":"reflection"}')$$,
  'PT409', null, 'issuing the form freezes stage evidence too');

set local "request.jwt.claims" = '{"sub":"b5200000-0000-4000-8000-000000000004","role":"authenticated"}';
select throws_ok($$select public.submit_experiment_survey(current_setting('test.v2_id')::uuid,'{}')$$,
  '42501', null, 'another v2 learner cannot post to the first learner’s form');
select throws_ok($$select * from experiment_private.survey_question_visits$$,
  '42501', null, 'question anchors are not directly readable by participants');
select public.save_experiment_diagnosis('no', 'none', 'unknown');
select is((select q->'available' from jsonb_array_elements(public.finish_experiment_learning()->'questions') q
  where q->>'id' = 'continuation_intent'), 'false'::jsonb, 'finishing without opening a unit does not force subjective answers');
select throws_ok($$select public.submit_experiment_survey((public.get_experiment_survey()->>'id')::uuid, '{}')$$,
  '22023', null, 'a form with no applicable questions cannot be submitted empty');
select is(public.get_experiment_survey()->'answers', 'null'::jsonb, 'a zero-item form is never marked submitted');

reset role;
select is((select count(*) from experiment_private.survey_visit_stages
  where user_id = 'b5200000-0000-4000-8000-000000000002'), 4::bigint, 'each owned visit has at most one row per stage');
select is((select visit_id::text from experiment_private.survey_question_visits
  where user_id = 'b5200000-0000-4000-8000-000000000002' and question_id = 'practice_difficulty_html'),
  'b5200000-0000-4000-8002-000000000001', 'inspection can corroborate the saved question-to-visit reference');

update experiment_private.participants set withdrawn_at = now()
  where user_id = 'b5200000-0000-4000-8000-000000000002';
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"b5200000-0000-4000-8000-000000000002","role":"authenticated"}';
select throws_ok($$select public.get_experiment_survey()$$, '42501', null, 'withdrawal immediately denies restoring v2');
select throws_ok($$select public.log_experiment_survey_event('stage','b5200000-0000-4000-8002-000000000001','{"stage":"practice"}')$$,
  '42501', null, 'withdrawal denies even a repeated stage notification');
set local "request.jwt.claims" = '{"sub":"b5200000-0000-4000-8000-000000000005","role":"authenticated"}';
select throws_ok($$select public.log_experiment_survey_event('stage','b5200000-0000-4000-8002-000000000001','{"stage":"practice"}')$$,
  '42501', null, 'an account without consent cannot log stages');

select * from finish();
rollback;
