begin;

create extension if not exists pgtap with schema extensions;
select plan(24);

insert into auth.users (id, email, raw_user_meta_data) values
  ('b4000000-0000-4000-8000-000000000001', 'experiment-a@example.invalid', '{"display_name":"Synthetic A"}'),
  ('b4000000-0000-4000-8000-000000000002', 'experiment-b@example.invalid', '{"display_name":"Synthetic B"}'),
  ('b4000000-0000-4000-8000-000000000003', 'experiment-c@example.invalid', '{"display_name":"Synthetic C"}'),
  ('b4000000-0000-4000-8000-000000000004', 'experiment-d@example.invalid', '{"display_name":"Synthetic D"}');

insert into experiment_private.participants (user_id, consent_version, consented_at) values
  ('b4000000-0000-4000-8000-000000000001', 'synthetic', now()),
  ('b4000000-0000-4000-8000-000000000002', 'synthetic', now()),
  ('b4000000-0000-4000-8000-000000000003', null, null);

set local role authenticated;

set local "request.jwt.claims" = '{"sub":"b4000000-0000-4000-8000-000000000004","role":"authenticated"}';
select throws_ok($$select public.get_experiment_progress()$$, '42501', null, 'unregistered user cannot read');

set local "request.jwt.claims" = '{"sub":"b4000000-0000-4000-8000-000000000003","role":"authenticated"}';
select throws_ok($$select public.get_experiment_progress()$$, '42501', null, 'user without consent cannot read');
select throws_ok(
  $$select public.save_experiment_diagnosis('yes', 'confident', 'structure_style')$$,
  '42501', null, 'user without consent cannot save a diagnosis'
);
select throws_ok($$select public.complete_experiment_unit('html-010')$$, '42501', null, 'user without consent cannot complete a unit');

set local "request.jwt.claims" = '{"sub":"b4000000-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok($$select public.complete_experiment_unit('html-000')$$, '23503', null, 'completion requires a saved diagnosis');
select lives_ok(
  $$select public.save_experiment_diagnosis('no', 'none', 'unknown')$$,
  'consenting user can save a diagnosis'
);
select lives_ok($$select public.complete_experiment_unit('html-000')$$, 'consenting user can complete a unit');
select lives_ok($$select public.complete_experiment_unit('html-000')$$, 'retry of a completion succeeds');
select is(
  public.get_experiment_progress(),
  '{"diagnosis":{"programming_experience":"no","rule_confidence":"none","knowledge_concept":"unknown"},
    "completed_node_ids":["html-000"],"survey_stage_tracking":false,"survey_issued":false}'::jsonb,
  'progress distinguishes a pending survey from disabled stage tracking'
);
select throws_ok($$select public.complete_experiment_unit('html-999')$$, '23514', null, 'unknown units are rejected');

select lives_ok(
  $$select public.save_experiment_diagnosis('yes', 'partial', 'structure_style')$$,
  'the research diagnosis can still be repaired before issuance'
);
insert into public.user_diagnoses
  (user_id, programming_experience, rule_confidence, knowledge_concept, diagnosis_version)
  values (auth.uid(), 'yes', 'partial', 'structure_style', 'diagnosis-k/v1');
select public.log_experiment_survey_event('display', 'b4000000-0000-4000-8001-000000000001',
  '{"route_version":"route-spec/1.2","catalog_version":"1.0.0","data_version":"1.0.0","candidates":[
    {"node_id":"html-010","position":1,"startable":true,"reasons":["NEXT_UNLOCKED"]}
  ]}');
select public.finish_experiment_learning();
select is(public.get_experiment_progress()->'survey_issued', 'true'::jsonb,
  'progress reports issuance even before submission');
select throws_ok(
  $$select public.save_experiment_diagnosis('no', 'none', 'unknown')$$,
  'PT409', null, 'issuance prevents a stale session from updating the research diagnosis'
);
update public.user_diagnoses set programming_experience = 'no' where user_id = auth.uid();
select is((select programming_experience from public.user_diagnoses where user_id = auth.uid()),
  'no', 'a participant can still edit their personal diagnosis');
select public.submit_experiment_survey((public.get_experiment_survey()->>'id')::uuid,
  '{"next_clarity":4,"reason_understanding":3,"recommendation_acceptance":5}');
select throws_ok(
  $$select public.save_experiment_diagnosis('no', 'none', 'unknown')$$,
  'PT409', null, 'a later sign-in cannot resync the personal diagnosis after submission'
);
select is(
  public.get_experiment_progress()->'diagnosis',
  '{"programming_experience":"yes","rule_confidence":"partial","knowledge_concept":"structure_style"}'::jsonb,
  'all three answers remain as they were when the survey was issued'
);

set local "request.jwt.claims" = '{"sub":"b4000000-0000-4000-8000-000000000002","role":"authenticated"}';
select is(
  public.get_experiment_progress(), '{"diagnosis":null,"completed_node_ids":[],"survey_stage_tracking":false,"survey_issued":false}'::jsonb,
  'another consenting user cannot see the first user progress'
);
select lives_ok(
  $$select public.save_experiment_diagnosis('no', 'none', 'unknown')$$,
  'issuing a survey for one participant does not block another participant'
);
select throws_ok($$select * from experiment_private.completions$$, '42501', null, 'direct table read is denied');
select throws_ok(
  $$insert into experiment_private.completions (user_id, node_id)
    values ('b4000000-0000-4000-8000-000000000001', 'html-010')$$,
  '42501', null, 'another user cannot write directly under a supplied user ID'
);

reset role;
update experiment_private.participants set withdrawn_at = now()
  where user_id = 'b4000000-0000-4000-8000-000000000001';

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"b4000000-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok($$select public.get_experiment_progress()$$, '42501', null, 'withdrawn user cannot restore');
select throws_ok(
  $$select public.save_experiment_diagnosis('yes', 'confident', 'structure_style')$$,
  '42501', null, 'withdrawn user cannot change a diagnosis'
);
select throws_ok($$select public.complete_experiment_unit('html-000')$$, '42501', null, 'withdrawal blocks retries of old writes');

reset role;
set local role anon;
set local "request.jwt.claims" = '{"role":"anon"}';
select throws_ok($$select public.get_experiment_progress()$$, '42501', null, 'anonymous request cannot read progress');

select * from finish();
rollback;
