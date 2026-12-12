begin;
create extension if not exists pgtap with schema extensions;
select plan(46);

insert into auth.users (id, email, raw_user_meta_data) values
  ('0a700000-0000-4000-8000-000000000001','reflection-owner@example.invalid','{"display_name":"Test owner"}'),
  ('0a700000-0000-4000-8000-000000000002','reflection-other@example.invalid','{"display_name":"Test other"}'),
  ('0a700000-0000-4000-8000-000000000003','reflection-researcher@example.invalid','{"display_name":"Test researcher"}');
insert into auth.sessions (id,user_id,created_at) values
  ('0a700000-0000-4000-9000-000000000003','0a700000-0000-4000-8000-000000000003',now()),
  ('0a700000-0000-4000-9000-000000000004','0a700000-0000-4000-8000-000000000003',now()-interval '6 minutes');
insert into experiment_private.research_operators values ('0a700000-0000-4000-8000-000000000003');

set local role anon;
select throws_ok($$select * from public.unit_metacognition$$,'42501',null,'anonymous reads are denied');
select throws_ok($$select public.complete_unit_with_metacognition('html-000','metacognition/1','{}','')$$,
  '42501',null,'anonymous completion is denied');
select throws_ok($$select public.export_experiment_reflections()$$,'42501',null,'anonymous research export is denied');

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"0a700000-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok($$select public.complete_unit_with_metacognition('unsupported','metacognition/1','{}','')$$,
  '22023',null,'node whitelist is enforced');
select throws_ok($$select public.complete_unit_with_metacognition('html-010','metacognition/2','{}','')$$,
  '22023',null,'version whitelist is enforced');
select throws_ok($$select public.complete_unit_with_metacognition('html-010','metacognition/1','{html-structure}','')$$,
  '22023',null,'concept IDs must belong to the unit');
select throws_ok($$select public.complete_unit_with_metacognition('html-010','metacognition/1','{doctype,doctype}','')$$,
  '22023',null,'duplicate choices are denied');
select throws_ok($$select public.complete_unit_with_metacognition('html-010','metacognition/1','{none,doctype}','')$$,
  '22023',null,'none cannot coexist with a concept choice');
select throws_ok($$select public.complete_unit_with_metacognition('html-010','metacognition/1',array[null]::text[],'')$$,
  '22023',null,'null concept members are denied');
select throws_ok($$select public.complete_unit_with_metacognition('html-010','metacognition/1','{}',repeat('字',501))$$,
  '22023',null,'note limit counts characters');
select is((select count(*) from public.user_learning_completions),0::bigint,'invalid reflection writes no completion');
select is(public.complete_unit_with_metacognition('html-010','metacognition/1','{}',E' \n '),
  null::jsonb,'blank input returns null without a reflection');
select is((select count(*) from public.user_learning_completions),1::bigint,'blank reflection still completes the unit');

select set_config('test.first_reflection',public.complete_unit_with_metacognition(
  'html-010','metacognition/1','{html-root,doctype}','前の私的メモ')::text,true);
select is(current_setting('test.first_reflection')::jsonb - 'updated_at',
  '{"node_id":"html-010","version":"metacognition/1","concept_ids":["doctype","html-root"],"note":"前の私的メモ"}'::jsonb,
  'normal learning account saves one personal record with only the response fields');
select is(public.complete_unit_with_metacognition('html-010','metacognition/1','{doctype,html-root}','前の私的メモ'),
  current_setting('test.first_reflection')::jsonb,'same choices reordered preserve the original row and timestamp');
select is(public.complete_unit_with_metacognition('html-010','metacognition/1','{}',''),
  current_setting('test.first_reflection')::jsonb,'skipping preserves the saved personal reflection');
select is(public.complete_unit_with_metacognition('html-020','metacognition/1','{none}','')->'concept_ids',
  '["none"]'::jsonb,'an explicit none is recorded separately from skipping');
select throws_ok($$update public.unit_metacognition set note = 'direct'$$,
  '42501',null,'personal reflection updates require the atomic RPC');
select throws_ok($$select * from experiment_private.research_reflections$$,
  '42501',null,'learners cannot read the research table');
select throws_ok($$select public.export_experiment_reflections()$$,
  '42501',null,'learners cannot export reflections');

set local "request.jwt.claims" = '{"sub":"0a700000-0000-4000-8000-000000000002","role":"authenticated"}';
select is((select count(*) from public.unit_metacognition),0::bigint,'another learner cannot read these records');

reset role;
insert into experiment_private.participants (user_id,consent_version,consented_at) values
  ('0a700000-0000-4000-8000-000000000001','study',now());
select set_config('test.reflection_subject',participant_id::text,true)
  from experiment_private.research_participant_ids where user_id='0a700000-0000-4000-8000-000000000001';
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"0a700000-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok($$select public.complete_unit_with_metacognition('html-020','metacognition/1','{none}','通常同意のみ')$$,
  'general study consent allows saving another personal note');

reset role;
select is((select count(*) from experiment_private.research_reflections),0::bigint,
  'general study consent alone never copies the note');
update experiment_private.participants set reflection_consent_version='metacognition-consent/1',
  reflection_consented_at=clock_timestamp() where user_id='0a700000-0000-4000-8000-000000000001';

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"0a700000-0000-4000-8000-000000000001","role":"authenticated"}';
select is(public.complete_unit_with_metacognition('html-010','metacognition/1','{html-root,doctype}','前の私的メモ'),
  current_setting('test.first_reflection')::jsonb,'post-consent exact replay still retains the original personal timestamp');
select is(public.complete_unit_with_metacognition('html-010','metacognition/1','{}',''),
  current_setting('test.first_reflection')::jsonb,'post-consent skip does not resubmit old content');
reset role;
select is((select count(*) from experiment_private.research_reflections),0::bigint,
  'no historical private note is backfilled or copied by an unchanged replay');

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"0a700000-0000-4000-8000-000000000001","role":"authenticated"}';
select is(public.complete_unit_with_metacognition('html-010','metacognition/1','{doctype}','前の私的メモ')->>'note',
  '前の私的メモ','editing only the choices preserves the unchanged note on the personal account');
reset role;
select is((select note from experiment_private.research_reflections where node_id='html-010'),
  '','a choices-only edit does not copy the unchanged historical note into the research record');

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"0a700000-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok($$select public.complete_unit_with_metacognition('html-010','metacognition/1','{}','前の私的メモ')$$,
  'clearing shared choices while keeping the historical private note is a valid edit');
select is(public.complete_unit_with_metacognition('html-020','metacognition/1','{none}','追加同意後の新しいメモ')->'concept_ids',
  '["none"]'::jsonb,'editing only the note preserves unchanged choices on the personal account');
reset role;
select is((select count(*) from experiment_private.research_reflections where node_id='html-010'),
  0::bigint,'clearing the only shared field removes the current research record');
select is((select concept_ids from experiment_private.research_reflections where node_id='html-020'),
  '{}'::text[],'a note-only edit does not copy the unchanged historical choices');

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"0a700000-0000-4000-8000-000000000001","role":"authenticated"}';
select is(public.complete_unit_with_metacognition('html-010','metacognition/1','{doctype}',repeat('字',500))->>'note',
  repeat('字',500),'an actively revised 500-character reflection saves after supplemental consent');

set local "request.jwt.claims" = '{"sub":"0a700000-0000-4000-8000-000000000003","session_id":"0a700000-0000-4000-9000-000000000004","role":"authenticated"}';
select throws_ok($$select public.export_experiment_reflections()$$,'42501',null,'operator authentication must be recent');
set local "request.jwt.claims" = '{"sub":"0a700000-0000-4000-8000-000000000003","session_id":"0a700000-0000-4000-9000-000000000003","role":"authenticated"}';
select set_config('test.reflections_export',public.export_experiment_reflections()::text,true);
select is(current_setting('test.reflections_export')::jsonb #>> '{manifest,0,schema_version}',
  'reflections/1','reflection export has a separate manifest version');
select is(current_setting('test.reflections_export')::jsonb->'reflections',
  jsonb_build_array(
    jsonb_build_object('participant_id',current_setting('test.reflection_subject'),
      'node_id','html-010','version','metacognition/1','concept_ids',array['doctype'],'note',repeat('字',500)),
    jsonb_build_object('participant_id',current_setting('test.reflection_subject'),
      'node_id','html-020','version','metacognition/1','concept_ids',array[]::text[],'note','追加同意後の新しいメモ')),
  'the authorized export includes only the pseudonym and reflected fields after additional consent');
select ok(not (public.export_experiment_analysis() ? 'reflections'),'analysis export keeps optional-contribution reflections separate');

reset role;
update experiment_private.participants set reflection_consent_version=null,reflection_consented_at=null
  where user_id='0a700000-0000-4000-8000-000000000001';
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"0a700000-0000-4000-8000-000000000003","session_id":"0a700000-0000-4000-9000-000000000003","role":"authenticated"}';
select is(public.export_experiment_reflections()->'reflections','[]'::jsonb,'removing supplemental consent excludes an old copy');

reset role;
update experiment_private.participants set reflection_consent_version='metacognition-consent/1',
  reflection_consented_at=clock_timestamp() where user_id='0a700000-0000-4000-8000-000000000001';
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"0a700000-0000-4000-8000-000000000003","session_id":"0a700000-0000-4000-9000-000000000003","role":"authenticated"}';
select is(public.export_experiment_reflections()->'reflections','[]'::jsonb,'renewed supplemental consent does not resurface a prior copy');
set local "request.jwt.claims" = '{"sub":"0a700000-0000-4000-8000-000000000001","role":"authenticated"}';
select lives_ok($$select public.complete_unit_with_metacognition('html-020','metacognition/1','{none}','再同意後のメモ')$$,
  'a new reflection can be shared after supplemental consent is renewed');
set local "request.jwt.claims" = '{"sub":"0a700000-0000-4000-8000-000000000003","session_id":"0a700000-0000-4000-9000-000000000003","role":"authenticated"}';
select is(jsonb_array_length(public.export_experiment_reflections()->'reflections'),1,
  'the export contains a newly shared note before general withdrawal');
select lives_ok($$select public.withdraw_experiment_participant(current_setting('test.reflection_subject')::uuid)$$,
  'researcher can withdraw the participant through the existing operation');
select is(public.export_experiment_reflections()->'reflections','[]'::jsonb,
  'general withdrawal excludes the previously visible copy');
set local "request.jwt.claims" = '{"sub":"0a700000-0000-4000-8000-000000000001","role":"authenticated"}';
select is(public.complete_unit_with_metacognition('html-010','metacognition/1','{doctype}','撤回後の私的メモ')->>'note',
  '撤回後の私的メモ','withdrawn participant can continue learning privately');

reset role;
select is((select note from experiment_private.research_reflections where node_id='html-010'),
  repeat('字',500),'the recording after withdrawal never updates the research copy');
select ok(exists (select 1 from experiment_private.research_operations where action='export_reflections'),
  'research reflection exports are audited independently');

select * from finish();
rollback;
