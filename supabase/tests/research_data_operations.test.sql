begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email, raw_user_meta_data) values
  ('b6000000-0000-4000-8000-000000000001','researcher-b6@example.invalid','{"display_name":"Test researcher"}'),
  ('b6000000-0000-4000-8000-000000000002','learner-b6@example.invalid','{"display_name":"Test learner"}');
insert into auth.sessions (id,user_id,created_at) values
  ('b6000000-0000-4000-9000-000000000001','b6000000-0000-4000-8000-000000000001',now()),
  ('b6000000-0000-4000-9000-000000000002','b6000000-0000-4000-8000-000000000001',now()-interval '6 minutes'),
  ('b6000000-0000-4000-9000-000000000003','b6000000-0000-4000-8000-000000000002',now());
insert into experiment_private.research_operators values ('b6000000-0000-4000-8000-000000000001');
insert into experiment_private.participants (user_id,consent_version,consented_at) values
  ('b6000000-0000-4000-8000-000000000002','synthetic',now());
select set_config('test.b6_subject',participant_id::text,true)
  from experiment_private.research_participant_ids where user_id='b6000000-0000-4000-8000-000000000002';
select isnt(current_setting('test.b6_subject'), 'b6000000-0000-4000-8000-000000000002', 'pseudonym is separate from auth ID');
select throws_ok(
  $$insert into experiment_private.research_operators values ('b6000000-0000-4000-8000-000000000002')$$,
  '23505', null, 'only one research operator can be enrolled'
);

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"b6000000-0000-4000-8000-000000000002","session_id":"b6000000-0000-4000-9000-000000000003","role":"authenticated"}';
select throws_ok($$select public.export_experiment_analysis()$$,'42501',null,'participant cannot export');
select throws_ok($$select public.withdraw_experiment_participant(current_setting('test.b6_subject')::uuid)$$,
  '42501',null,'participant cannot perform administrative withdrawal');
select throws_ok($$select * from experiment_private.research_participant_ids$$,'42501',null,'participant cannot read the lookup table');
select public.save_experiment_diagnosis('no','none','unknown');

set local "request.jwt.claims" = '{"sub":"b6000000-0000-4000-8000-000000000001","session_id":"b6000000-0000-4000-9000-000000000002","role":"authenticated"}';
select throws_ok($$select public.export_experiment_analysis()$$,'42501',null,'operator must reauthenticate');

set local "request.jwt.claims" = '{"sub":"b6000000-0000-4000-8000-000000000001","session_id":"b6000000-0000-4000-9000-000000000001","role":"authenticated"}';
select throws_ok($$select public.get_experiment_progress()$$,'42501',null,'operator account does not have participant access');
select is(public.export_experiment_analysis() #>> '{manifest,0,schema_version}', 'analysis/1', 'research export carries its schema version');
select ok(public.export_experiment_analysis()->'participants' @>
  jsonb_build_array(jsonb_build_object('participant_id',current_setting('test.b6_subject'))),'active subject appears in the export');
select set_config('test.b6_stopped',public.withdraw_experiment_participant(current_setting('test.b6_subject')::uuid)::text,true);
select is(public.withdraw_experiment_participant(current_setting('test.b6_subject')::uuid)::text,
  current_setting('test.b6_stopped'),'repeated withdrawal returns original timestamp');
select ok(not (public.export_experiment_analysis()->'participants' @>
  jsonb_build_array(jsonb_build_object('participant_id',current_setting('test.b6_subject')))),'withdrawn subject is excluded');

set local "request.jwt.claims" = '{"sub":"b6000000-0000-4000-8000-000000000002","session_id":"b6000000-0000-4000-9000-000000000003","role":"authenticated"}';
select throws_ok($$select public.get_experiment_survey()$$,'42501',null,'withdrawal blocks existing token reads');
select throws_ok($$select public.complete_experiment_unit('html-000')$$,'42501',null,'withdrawal blocks delayed progress write');

reset role;
select is((select count(*) from experiment_private.research_operations where action='withdraw'
  and participant_id=current_setting('test.b6_subject')::uuid),1::bigint,'withdrawal audit has one entry');

select * from finish();
rollback;
