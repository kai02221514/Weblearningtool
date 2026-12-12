begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a2000000-0000-4000-8000-000000000001','operator-export@example.invalid','{"display_name":"Synthetic Operator"}'),
  ('a2000000-0000-4000-8000-000000000002','learner-v1@example.invalid','{"display_name":"Synthetic V1"}'),
  ('a2000000-0000-4000-8000-000000000003','learner-v2@example.invalid','{"display_name":"Synthetic V2"}');
insert into auth.sessions (id,user_id,created_at) values
  ('a2000000-0000-4000-9000-000000000001','a2000000-0000-4000-8000-000000000001', now());
insert into experiment_private.research_operators values ('a2000000-0000-4000-8000-000000000001');
insert into experiment_private.participants (user_id, consent_version, consented_at) values
  ('a2000000-0000-4000-8000-000000000002', 'synthetic-v1', now()),
  ('a2000000-0000-4000-8000-000000000003', 'follow-up-consent/2', now());

select set_config('test.analysis_v2_subject', participant_id::text, true)
  from experiment_private.research_participant_ids where user_id='a2000000-0000-4000-8000-000000000003';

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"a2000000-0000-4000-8000-000000000002","role":"authenticated"}';
select public.save_experiment_diagnosis('no','none','unknown');
select public.log_experiment_survey_event('display','a2000000-0000-4000-8002-000000000002',
  '{"route_version":"route-spec/1.2","catalog_version":"1.0.0","data_version":"1.0.0","candidates":[
    {"node_id":"html-010","position":1,"startable":true,"reasons":["NEXT_UNLOCKED"]}
  ]}');
select public.log_experiment_survey_event('start','a2000000-0000-4000-8001-000000000002',
  '{"node_id":"html-010","entry":"list"}');
select public.finish_experiment_learning() ->> 'version';

reset role;
update experiment_private.survey_versions set active=false where active;
update experiment_private.survey_versions set active=true where version='follow-up/2';
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"a2000000-0000-4000-8000-000000000003","role":"authenticated"}';
select public.save_experiment_diagnosis('no','none','unknown');
select public.log_experiment_survey_event('display','a2000000-0000-4000-8002-000000000004',
  '{"route_version":"route-spec/1.2","catalog_version":"experiment-todo/v1","data_version":"experiment-errors/v1","candidates":[
    {"node_id":"js-820","position":1,"startable":true,"reasons":["NEXT_UNLOCKED"]}
  ]}');
select public.log_experiment_survey_event('display','a2000000-0000-4000-8002-000000000003',
  '{"route_version":"route-spec/1.2","catalog_version":"experiment-todo/v1","data_version":"experiment-errors/v1","candidates":[
    {"node_id":"js-830","position":1,"startable":true,"reasons":["NEXT_UNLOCKED"]}
  ]}');
select throws_ok($$select public.log_experiment_survey_event('start','a2000000-0000-4000-8001-000000000005',
  '{"node_id":"js-820","entry":"list","material_version":{"note":"not an asset version"}}')$$,
  '22023', null, 'version columns accept strings, not participant-supplied objects');
select throws_ok($$select public.log_experiment_survey_event('start','a2000000-0000-4000-8001-000000000005',
  '{"node_id":"js-820","entry":"list","question_set_version":"private free text"}')$$,
  '23514', null, 'version columns refuse values outside the constrained asset token format');
select public.log_experiment_survey_event('start','a2000000-0000-4000-8001-000000000003',
  '{"node_id":"js-820","entry":"list","material_version":"experiment-lessons/v1","question_set_version":"quiz-js-820/v1.0"}');
select public.log_experiment_survey_event('start','a2000000-0000-4000-8001-000000000003',
  '{"node_id":"js-820","entry":"list","material_version":"experiment-lessons/v2","question_set_version":"quiz-js-820/v1.1"}');
select public.log_experiment_survey_event('stage','a2000000-0000-4000-8001-000000000003','{"stage":"quiz"}');
select public.log_experiment_survey_event('stage','a2000000-0000-4000-8001-000000000003','{"stage":"practice"}');
select public.log_experiment_survey_event('stage','a2000000-0000-4000-8001-000000000003','{"stage":"practice"}');
select public.log_experiment_survey_event('stage','a2000000-0000-4000-8001-000000000003','{"stage":"reflection"}');
select public.log_experiment_survey_event('start','a2000000-0000-4000-8001-000000000004',
  '{"node_id":"js-830","entry":"support","material_version":"experiment-lessons/v2","question_set_version":"quiz-js-830/v1.0"}');
select set_config('test.analysis_v2_survey', public.finish_experiment_learning() ->> 'id', true);
select public.submit_experiment_survey(current_setting('test.analysis_v2_survey')::uuid,
  '{"next_clarity":4,"reason_understanding":4,"recommendation_acceptance":3,
    "practice_difficulty_js":4,"material_difficulty_js":3,"reflection_next_action":2,
    "reflection_understanding":4,"continuation_intent":5}') ->> 'version';
select throws_ok($$select public.export_experiment_analysis()$$,'42501',null,'participant cannot use the updated export');
select throws_ok($$select * from experiment_private.survey_question_visits$$,'42501',null,'raw reference table remains private');
select throws_ok($$select * from experiment_private.survey_visit_stages$$,'42501',null,'raw stage table remains private');

set local "request.jwt.claims" = '{"sub":"a2000000-0000-4000-8000-000000000001","session_id":"a2000000-0000-4000-9000-000000000001","role":"authenticated"}';
select set_config('test.analysis_v2_snapshot',public.export_experiment_analysis()::text,true);

select is(current_setting('test.analysis_v2_snapshot')::jsonb #>> '{manifest,0,schema_version}',
  'analysis/3', 'the latest authorized export has an analysis/3 manifest');
select results_eq(
  $$select display->>'display_id', (display->>'display_sequence')::bigint
    from jsonb_array_elements(current_setting('test.analysis_v2_snapshot')::jsonb->'displays') display order by 1$$,
  $$values ('a2000000-0000-4000-8002-000000000002', 1::bigint),
           ('a2000000-0000-4000-8002-000000000003', 2::bigint),
           ('a2000000-0000-4000-8002-000000000004', 1::bigint)$$,
  'display sequences follow event order and restart for each participant');
select results_eq(
  $$select visit->>'visit_id', (visit->>'visit_sequence')::bigint
    from jsonb_array_elements(current_setting('test.analysis_v2_snapshot')::jsonb->'visits') visit order by 1$$,
  $$values ('a2000000-0000-4000-8001-000000000002', 1::bigint),
           ('a2000000-0000-4000-8001-000000000003', 1::bigint),
           ('a2000000-0000-4000-8001-000000000004', 2::bigint)$$,
  'visit sequences restart for each participant independently of displays');

select results_eq(
  $$select visit->>'visit_id', visit->>'entry', visit->>'material_version', visit->>'question_set_version'
    from jsonb_array_elements(current_setting('test.analysis_v2_snapshot')::jsonb->'visits') visit order by 1$$,
  $$values ('a2000000-0000-4000-8001-000000000002', 'list', null::text, null::text),
           ('a2000000-0000-4000-8001-000000000003', 'list', 'experiment-lessons/v1', 'quiz-js-820/v1.0'),
           ('a2000000-0000-4000-8001-000000000004', 'support', 'experiment-lessons/v2', 'quiz-js-830/v1.0')$$,
  'actual list and support visits include offered editions, replay cannot rewrite them, and legacy editions remain unknown');
select ok(not exists (
  select 1 from jsonb_array_elements(current_setting('test.analysis_v2_snapshot')::jsonb->'visit_stages') stage
  where stage->>'visit_id'='a2000000-0000-4000-8001-000000000004' and stage->>'stage'='quiz'
), 'an offered question set is independent of reaching its quiz screen');

select results_eq(
  $$select stage->>'stage' from jsonb_array_elements(current_setting('test.analysis_v2_snapshot')::jsonb->'visit_stages') stage
    where stage->>'participant_id'=current_setting('test.analysis_v2_subject')
      and stage->>'visit_id'='a2000000-0000-4000-8001-000000000003' order by 1$$,
  $$values ('practice'), ('quiz'), ('reflection')$$,
  'all reached stages are joinable by visit and duplicate stage sends stay deduplicated');
select results_eq(
  $$select answer->>'question_id', answer->>'reference_visit_id', answer->>'state', answer->>'score'
    from jsonb_array_elements(current_setting('test.analysis_v2_snapshot')::jsonb->'answers') answer
    where answer->>'participant_id'=current_setting('test.analysis_v2_subject')
      and answer->>'question_id' in ('material_difficulty_js','practice_difficulty_js','reflection_next_action') order by 1$$,
  $$values ('material_difficulty_js','a2000000-0000-4000-8001-000000000004','answered','3'),
           ('practice_difficulty_js','a2000000-0000-4000-8001-000000000003','answered','4'),
           ('reflection_next_action','a2000000-0000-4000-8001-000000000003','answered','2')$$,
  'questions retain separate frozen visit anchors and scores');
select results_eq(
  $$select question->>'section', question #>> '{scale,2,label}'
    from jsonb_array_elements(current_setting('test.analysis_v2_snapshot')::jsonb->'questions') question
    where question->>'survey_version'='follow-up/2' and question->>'question_id'='practice_difficulty_js'$$,
  $$values ('教材・実践課題の難しさ','ちょうどよかった')$$,
  'the difficulty question exports its own effective scale and section');
select results_eq(
  $$select question->>'section', question #>> '{scale,2,label}'
    from jsonb_array_elements(current_setting('test.analysis_v2_snapshot')::jsonb->'questions') question
    where question->>'survey_version'='follow-up/1' and question->>'question_id'='next_clarity'$$,
  $$values (null::text,'どちらともいえない')$$,
  'old survey questions retain their original fallback scale');
select ok(not exists (
  select 1 from jsonb_array_elements(current_setting('test.analysis_v2_snapshot')::jsonb->'answers') answer
  where answer->>'survey_version'='follow-up/1' and answer->>'reference_visit_id' is not null
), 'legacy answers do not gain newly inferred visit anchors');
select ok(current_setting('test.analysis_v2_snapshot') !~ '"(user_id|email|display_name|note|code|consent_version|display_order|visit_order|displayed_at|started_at)"'
  and current_setting('test.analysis_v2_snapshot') not like '%a2000000-0000-4000-8000-%'
  and not (current_setting('test.analysis_v2_snapshot')::jsonb ? 'reflections'),
  'raw identity, consent, optional notes and code remain outside the analysis bundle');

select public.withdraw_experiment_participant(current_setting('test.analysis_v2_subject')::uuid);
select set_config('test.analysis_v2_withdrawn',public.export_experiment_analysis()::text,true);
select is(current_setting('test.analysis_v2_withdrawn')::jsonb->'visit_stages','[]'::jsonb,
  'a new export after withdrawal excludes the stages');
select ok(current_setting('test.analysis_v2_withdrawn') not like '%' || current_setting('test.analysis_v2_subject') || '%',
  'a new export after withdrawal excludes the participant and all answer references');
select ok(not exists (
  select 1 from jsonb_array_elements(current_setting('test.analysis_v2_withdrawn')::jsonb->'questions') question
  where question->>'survey_version'='follow-up/2'
), 'question definitions are only exported for versions present in the bundle');

select * from finish();
rollback;
