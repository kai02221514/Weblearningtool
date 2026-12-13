begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a6100000-0000-4000-8000-000000000001','guard-learner-a@example.invalid','{"display_name":"Synthetic learner A"}'),
  ('a6100000-0000-4000-8000-000000000002','guard-learner-b@example.invalid','{"display_name":"Synthetic learner B"}'),
  ('a6100000-0000-4000-8000-000000000003','guard-operator@example.invalid','{"display_name":"Synthetic operator"}');
insert into auth.sessions (id, user_id, created_at) values
  ('a6100000-0000-4000-9000-000000000003','a6100000-0000-4000-8000-000000000003', now());
insert into experiment_private.research_operators values ('a6100000-0000-4000-8000-000000000003');

select throws_ok($$insert into experiment_private.participants (user_id, consent_version, consented_at) values
  ('a6100000-0000-4000-8000-000000000001','study/1',clock_timestamp()+interval '1 day')$$,
  '23514', null, 'a future base consent timestamp is rejected on insert');
select throws_ok($$insert into experiment_private.participants
  (user_id, consent_version, consented_at, reflection_consent_version, reflection_consented_at) values
  ('a6100000-0000-4000-8000-000000000001','study/1',clock_timestamp(),'metacognition-consent/1',clock_timestamp()+interval '1 day')$$,
  '23514', null, 'a future supplemental consent timestamp is rejected on insert');
select lives_ok($$insert into experiment_private.participants (user_id, consent_version, consented_at) values
  ('a6100000-0000-4000-8000-000000000001','study/1',clock_timestamp())$$,
  'base consent acknowledged during the statement is accepted');
select lives_ok($$insert into experiment_private.participants (user_id) values
  ('a6100000-0000-4000-8000-000000000002')$$,
  'a pre-registered learner may still have no consent');
select throws_ok($$update experiment_private.participants set consent_version='scale-fixture-consent/1',
  consented_at=clock_timestamp()+interval '1 day' where user_id='a6100000-0000-4000-8000-000000000002'$$,
  '23514', null, 'updating pre-registration does not activate a future consent');
select lives_ok($$update experiment_private.participants set consent_version='scale-fixture-consent/1',
  consented_at=clock_timestamp() where user_id='a6100000-0000-4000-8000-000000000002'$$,
  'pre-registration can be activated with effective base consent');
select throws_ok($$update experiment_private.participants set reflection_consent_version='metacognition-consent/1',
  reflection_consented_at=clock_timestamp()+interval '1 day' where user_id='a6100000-0000-4000-8000-000000000002'$$,
  '23514', null, 'a future supplemental consent is rejected on update');
select lives_ok($$update experiment_private.participants set reflection_consent_version='metacognition-consent/1',
  reflection_consented_at=clock_timestamp() where user_id='a6100000-0000-4000-8000-000000000002'$$,
  'effective supplemental consent still saves');
select lives_ok($$update experiment_private.participants set reflection_consent_version=null, reflection_consented_at=null
  where user_id='a6100000-0000-4000-8000-000000000002'$$,
  'supplemental consent may still be cleared');

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"a6100000-0000-4000-8000-000000000001","role":"authenticated"}';
select public.save_experiment_diagnosis('no','none','unknown');
select set_config('test.guards_original_ticket', public.finish_experiment_learning()::text, true);
select is(current_setting('test.guards_original_ticket')::jsonb->>'version', 'follow-up/1', 'current v1 definition can issue a ticket');

reset role;
select throws_ok($$update experiment_private.survey_versions set questions='[]' where version='follow-up/1'$$,
  '55000', null, 'registered questions cannot change after issue');
select throws_ok($$update experiment_private.survey_versions set scale='[]' where version='follow-up/1'$$,
  '55000', null, 'registered scale cannot change after issue');
select throws_ok($$update experiment_private.survey_versions set required_consent_version='other-consent/1'
  where version='follow-up/2'$$, '55000', null, 'registered consent applicability is immutable even before first issue');
select throws_ok($$update experiment_private.survey_versions set version='follow-up/renamed' where version='follow-up/2'$$,
  '55000', null, 'registered version identities cannot be renamed');
select throws_ok($$delete from experiment_private.survey_versions where version='follow-up/2'$$,
  '55000', null, 'an inactive unused definition is append-only too');
select lives_ok($$insert into experiment_private.survey_versions (version, questions, scale, required_consent_version)
  values ('follow-up/scale-fixture',
    '[{"id":"regular","target":"learning_started","text":"既定尺度の設問","scale":null},
      {"id":"restricted","target":"learning_started","text":"個別尺度の設問","scale":[{"value":3,"label":"中央"}]}]',
    '[{"value":2,"label":"低"},{"value":3,"label":"中央"}]', 'scale-fixture-consent/1')$$,
  'a different definition can be registered as a new version');
select lives_ok($$update experiment_private.survey_versions set active=false where active$$,
  'an authorized maintainer can retire the old version');
select lives_ok($$update experiment_private.survey_versions set active=true where version='follow-up/scale-fixture'$$,
  'an authorized maintainer can activate the new version');

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"a6100000-0000-4000-8000-000000000001","role":"authenticated"}';
select is(public.get_experiment_survey(), current_setting('test.guards_original_ticket')::jsonb,
  'issued v1 question labels, scales and eligibility survive a new activation unchanged');

set local "request.jwt.claims" = '{"sub":"a6100000-0000-4000-8000-000000000002","role":"authenticated"}';
select public.save_experiment_diagnosis('no','none','unknown');
select public.log_experiment_survey_event('start','a6100000-0000-4000-8002-000000000002',
  '{"node_id":"html-010","entry":"list"}');
select set_config('test.guards_new_ticket', public.finish_experiment_learning()::text, true);
select is(current_setting('test.guards_new_ticket')::jsonb->>'version','follow-up/scale-fixture',
  'new eligible ticket uses the separately registered active version');
select throws_ok($$select public.submit_experiment_survey(
  (current_setting('test.guards_new_ticket')::jsonb->>'id')::uuid,'{"regular":2,"restricted":2}')$$,
  '22023', null, 'a numeric score outside the restricted question scale is rejected');
select is(public.submit_experiment_survey((current_setting('test.guards_new_ticket')::jsonb->>'id')::uuid,
  '{"regular":2,"restricted":3}')->'answers', '{"regular":2,"restricted":3}'::jsonb,
  'the null optional scale uses the default while the restricted item uses its immutable definition');

reset role;
select set_config('test.guards_subject', participant_id::text, true) from experiment_private.research_participant_ids
  where user_id='a6100000-0000-4000-8000-000000000002';
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"a6100000-0000-4000-8000-000000000003","session_id":"a6100000-0000-4000-9000-000000000003","role":"authenticated"}';
select lives_ok($$select public.withdraw_experiment_participant(current_setting('test.guards_subject')::uuid)$$,
  'operator can still withdraw a participant without changing consent dates');
set local "request.jwt.claims" = '{"sub":"a6100000-0000-4000-8000-000000000002","role":"authenticated"}';
select throws_ok($$select public.get_experiment_survey()$$, '42501', null, 'withdrawal still blocks research access');
select is(public.complete_unit_with_metacognition('html-010','metacognition/1','{doctype}','個人の合成メモ')->>'note',
  '個人の合成メモ', 'withdrawal still allows the account to save a personal reflection');

select * from finish();
rollback;
