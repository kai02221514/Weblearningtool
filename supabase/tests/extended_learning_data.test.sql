begin;
create extension if not exists pgtap with schema extensions;
select plan(24);
insert into auth.users(id,email,raw_user_meta_data) values
('d5800000-0000-4000-8000-000000000001','metrics@example.invalid','{"display_name":"Metrics"}'),
('d5800000-0000-4000-8000-000000000002','operator@example.invalid','{"display_name":"Operator"}');
insert into auth.sessions(id,user_id,created_at) values
('d5800000-0000-4000-9000-000000000002','d5800000-0000-4000-8000-000000000002',now());
insert into experiment_private.research_operators values ('d5800000-0000-4000-8000-000000000002');
insert into experiment_private.participants(user_id,consent_version,consented_at)
 values('d5800000-0000-4000-8000-000000000001','follow-up-consent/2',now());
update experiment_private.survey_versions set active=false where active;
update experiment_private.survey_versions set active=true where version='follow-up/2';
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"d5800000-0000-4000-8000-000000000001","role":"authenticated"}';
select public.save_experiment_diagnosis('yes','partial','roles_correct');
select throws_ok($$select public.record_learning_metric(null,gen_random_uuid(),null,'timer','{"action":"start"}')$$,
  '42501',null,'legacy consent cannot send metrics');
reset role;
update experiment_private.participants set consent_version='follow-up-consent/3', consented_at=clock_timestamp()
 where user_id='d5800000-0000-4000-8000-000000000001';
set local role authenticated;
select is(public.get_experiment_progress()->>'needs_initial_assessment','true','no retrospective diagnosis');
select set_config('test.scope',public.get_experiment_progress()->>'metrics_scope',true);
select public.answer_initial_assessment(current_setting('test.scope')::uuid,'no','none','roles_unknown');
select public.answer_initial_assessment(current_setting('test.scope')::uuid,'yes','partial','roles_correct');
select is(public.get_experiment_progress()->>'needs_initial_assessment','false','first response captured');
select public.log_experiment_survey_event('start','d5800000-0000-4000-9000-000000000003','{"node_id":"css-811","entry":"list"}');
create function pg_temp.metric(k text,d jsonb,i uuid default gen_random_uuid()) returns void language sql as $$
 select public.record_learning_metric(current_setting('test.scope')::uuid,i,'d5800000-0000-4000-9000-000000000003',k,d);
$$;
select throws_ok($$select pg_temp.metric('quiz','{"score":3,"passed":false,"max_score":3,"pass_score":2}')$$,
  '22023',null,'inconsistent quiz result rejected');
select throws_ok($$select pg_temp.metric('practice','{"code":"private"}')$$,'22023',null,'no arbitrary text');
select throws_ok($$select pg_temp.metric('active','{"session_id":"d5800000-0000-4000-9000-000000000009","ms":180001}')$$,
  '22023',null,'oversize checkpoint denied');
select pg_temp.metric('quiz','{"score":3,"passed":true,"max_score":3,"pass_score":2}','d5800000-0000-4000-9000-000000000004') from generate_series(1,2);
select pg_temp.metric('practice','{"E_EXP_CSS_DECLARATION_SEPARATOR":"detected"}');
select pg_temp.metric('practice','{"E_EXP_CSS_DECLARATION_SEPARATOR":"corrected"}');
select pg_temp.metric('hint','{}');
select pg_temp.metric('lease','{"session_id":"d5800000-0000-4000-9000-000000000009"}');
select pg_temp.metric('active','{"session_id":"d5800000-0000-4000-9000-000000000008","ms":30000}');
select public.record_learning_metric(current_setting('test.scope')::uuid,gen_random_uuid(),null,'timer','{"action":"start"}');
select throws_ok($$select public.export_learning_metrics()$$,'42501',null,'learner cannot export');
select public.log_experiment_survey_event('start','d5800000-0000-4000-9000-000000000005','{"node_id":"html-880","entry":"list"}');
select public.record_learning_metric(current_setting('test.scope')::uuid,gen_random_uuid(),'d5800000-0000-4000-9000-000000000005',
  'preference','{"action":"select","target":"js-810"}');
select throws_ok($$select public.record_learning_metric(current_setting('test.scope')::uuid,
  gen_random_uuid(),gen_random_uuid(),'hint','{}')$$,'22023',null,'unowned visit rejected');
select set_config('test.ticket',public.finish_experiment_learning()->>'id',true);
select is(public.get_experiment_survey()->>'feedback_enabled','true','feedback offered with v3 consent');
select throws_ok($$select pg_temp.metric('hint','{}')$$,'PT409',null,'no metrics after issuance');
select throws_ok($$select public.submit_experiment_survey(current_setting('test.ticket')::uuid,'{"_feedback":"comment"}')$$,
  '22023',null,'feedback cannot replace ratings');
select set_config('test.answers',(select jsonb_object_agg(q->>'id',3)::text
  from jsonb_array_elements(public.get_experiment_survey()->'questions') q where (q->>'available')::boolean),true);
select throws_ok($$select public.submit_experiment_survey(current_setting('test.ticket')::uuid,
  current_setting('test.answers')::jsonb || jsonb_build_object('_feedback',repeat('a',1001)))$$,
  '22023',null,'feedback size checked by server');
select is(public.submit_experiment_survey(current_setting('test.ticket')::uuid,
 current_setting('test.answers')::jsonb || '{"_feedback":" 感想 "}') ->>'feedback','感想','submitted together');
select is(public.submit_experiment_survey(current_setting('test.ticket')::uuid,'{}')->>'feedback','感想','immutable retry');
set local "request.jwt.claims" = '{"sub":"d5800000-0000-4000-8000-000000000002","role":"authenticated","session_id":"d5800000-0000-4000-9000-000000000002"}';
select set_config('test.dataset',public.export_learning_metrics()::text,true);
select is(current_setting('test.dataset')::jsonb #>> '{diagnoses,0,programming_experience}','no','first answer preserved');
select is(jsonb_array_length(current_setting('test.dataset')::jsonb->'events'),6,'one row per action, no retry duplicate');
select is(current_setting('test.dataset')::jsonb #>> '{events,2,occurrence}','2','practice count');
select is((current_setting('test.dataset')::jsonb #>> '{activity,0,seconds}')::numeric,0::numeric,'foreign lease not credited');
select is(current_setting('test.dataset')::jsonb #>> '{comments,0,feedback}','感想','feedback in dedicated export');
select public.withdraw_experiment_participant((current_setting('test.dataset')::jsonb #>> '{events,0,participant_id}')::uuid);
select is(public.export_learning_metrics()-'manifest','{"diagnoses":[],"events":[],"activity":[],"comments":[]}'::jsonb,'withdrawal excludes all');
reset role;
insert into auth.users(id,email,raw_user_meta_data) values
 ('d5800000-0000-4000-8000-000000000003','empty@example.invalid','{"display_name":"No comment"}'),
 ('d5800000-0000-4000-8000-000000000004','old@example.invalid','{"display_name":"Old"}');
insert into experiment_private.participants(user_id,consent_version,consented_at) values
 ('d5800000-0000-4000-8000-000000000003','follow-up-consent/3',now()),
 ('d5800000-0000-4000-8000-000000000004','follow-up-consent/2',now());
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"d5800000-0000-4000-8000-000000000003","role":"authenticated"}';
select public.answer_initial_assessment((public.get_experiment_progress()->>'metrics_scope')::uuid,'no','none','roles_unknown');
select public.log_experiment_survey_event('start',gen_random_uuid(),'{"node_id":"html-800","entry":"list"}');
select set_config('test.empty',public.finish_experiment_learning()->>'id',true);
select set_config('test.ratings',(select jsonb_object_agg(q->>'id',3)::text
  from jsonb_array_elements(public.get_experiment_survey()->'questions') q where (q->>'available')::boolean),true);
select lives_ok($$select public.submit_experiment_survey(current_setting('test.empty')::uuid,
  current_setting('test.ratings')::jsonb)$$,'no comment required');
select ok(public.get_experiment_survey()->>'feedback' is null,'blank feedback remains null');
set local "request.jwt.claims" = '{"sub":"d5800000-0000-4000-8000-000000000004","role":"authenticated"}';
select public.save_experiment_diagnosis('no','none','roles_unknown');
select public.log_experiment_survey_event('start',gen_random_uuid(),'{"node_id":"html-800","entry":"list"}');
select ok(not (public.finish_experiment_learning() ? 'feedback_enabled'),'no feedback field on old ticket');
select throws_ok($$select public.submit_experiment_survey((public.get_experiment_survey()->>'id')::uuid,
  current_setting('test.ratings')::jsonb || '{"_feedback":"not consented"}')$$,'22023',null,'legacy feedback rejected');
select * from finish();
rollback;
