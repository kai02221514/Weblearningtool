begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

select ok(not has_function_privilege(r, 'experiment_private.capture_signup_consent()', 'execute')
      and not has_function_privilege(r, 'experiment_private.strip_signup_consent()', 'execute'),
    r || ' cannot invoke consent triggers')
  from unnest(array['public','anon','authenticated','service_role']) r;

create function pg_temp.signup(opt_in jsonb, source text default 'email') returns void
language sql as $$
  insert into auth.users(id,email,encrypted_password,invited_at,is_anonymous,raw_app_meta_data,raw_user_meta_data)
  values ('60ac0000-0000-4000-8000-000000000001','signup-check@example.invalid','synthetic',
    case when source = 'invite' then clock_timestamp() end, source = 'anonymous',
    jsonb_build_object('provider', case when source = 'oauth' then 'google' else 'email' end),
    jsonb_build_object('display_name','Test','signup_research_consent',opt_in));
$$;

update experiment_private.survey_versions set active=false where active;
update experiment_private.survey_versions set active=true where version='follow-up/2';
select throws_ok($$select pg_temp.signup('{"version":"follow-up-consent/4","reflections":false}')$$,
  '55000', null, 'inactive revised questionnaire blocks opted-in account creation');
select ok(not exists(select from auth.users where id='60ac0000-0000-4000-8000-000000000001'),
  'a consent failure leaves no account');

insert into auth.users(id,email,raw_user_meta_data) values
  ('60ac0000-0000-4000-8000-000000000002','personal@example.invalid','{"display_name":"Personal"}');
select ok(exists(select from public.profiles where id='60ac0000-0000-4000-8000-000000000002')
  and not exists(select from experiment_private.participants where user_id='60ac0000-0000-4000-8000-000000000002'),
  'unmarked personal signup always works without enrolling');

update experiment_private.survey_versions set active=false where active;
update experiment_private.survey_versions set active=true where version='follow-up/3';
select throws_ok(format('select pg_temp.signup(%L)', marker), '22023', null, 'reject invalid consent ' || marker)
from unnest(array[
  'null', 'true', '{}', '{"version":"follow-up-consent/3","reflections":true}',
  '{"version":"follow-up-consent/4","reflections":"true"}',
  '{"version":"follow-up-consent/4","reflections":true,"role":"researcher"}',
  '{"version":"follow-up-consent/4","reflections":false,"user_id":"60ac0000-0000-4000-8000-000000000002"}'
]) marker;
select throws_ok(format('select pg_temp.signup(''{"version":"follow-up-consent/4","reflections":false}'',%L)', source),
  '22023', null, 'refuse enrollment for ' || source)
from unnest(array['invite','anonymous','oauth']) source;

select pg_temp.signup('{"version":"follow-up-consent/4","reflections":false}');
insert into auth.users(id,email,encrypted_password,raw_app_meta_data,raw_user_meta_data) values
  ('60ac0000-0000-4000-8000-000000000003','additional@example.invalid','synthetic','{"provider":"email"}',
   '{"display_name":"Shared","signup_research_consent":{"version":"follow-up-consent/4","reflections":true}}');
select ok(exists(
  select from experiment_private.participants p join experiment_private.research_participant_ids i using(user_id)
  where p.user_id='60ac0000-0000-4000-8000-000000000001' and i.participant_id <> p.user_id
    and p.consent_version='follow-up-consent/4' and p.consented_at <= clock_timestamp()
    and p.withdrawn_at is null and p.metrics_scope is not null
    and p.reflection_consent_version is null and p.reflection_consented_at is null),
  'signup establishes current consent, scope and pseudonym without sharing reflections');
select ok(exists(select from experiment_private.participants
  where user_id='60ac0000-0000-4000-8000-000000000003' and consent_version='follow-up-consent/4'
    and reflection_consent_version='metacognition-consent/1' and reflection_consented_at=consented_at),
  'explicit supplementary consent is recorded at the same timestamp');
select is((select raw_user_meta_data from auth.users where id='60ac0000-0000-4000-8000-000000000001'),
  '{}'::jsonb, 'bootstrap fields do not remain in Auth metadata');

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"60ac0000-0000-4000-8000-000000000002","role":"authenticated"}';
select throws_ok('select public.get_experiment_progress()', '42501', null, 'non-participant has no research access');
set local "request.jwt.claims" = '{"sub":"60ac0000-0000-4000-8000-000000000001","role":"authenticated"}';
select is(public.get_experiment_progress()->>'needs_initial_assessment','true',
  'first login requires the initial assessment before any prior progress');
select public.answer_initial_assessment((public.get_experiment_progress()->>'metrics_scope')::uuid,
  'no','none','roles_unknown');
select is(public.get_experiment_progress()->>'needs_initial_assessment','false','initial response saved');
select throws_ok('select public.export_learning_metrics()', '42501', null, 'participant cannot export');
select throws_ok('select * from experiment_private.participants', '42501', null, 'no participant table access');
select public.complete_unit_with_metacognition('html-800','metacognition/experiment-v1','{none}','private');
set local "request.jwt.claims" = '{"sub":"60ac0000-0000-4000-8000-000000000003","role":"authenticated"}';
select public.complete_unit_with_metacognition('html-800','metacognition/experiment-v1','{none}','shared');
reset role;
select ok(exists(select from experiment_private.initial_assessments a
  join experiment_private.participants p on p.user_id=a.user_id and p.metrics_scope=a.scope
  where a.user_id='60ac0000-0000-4000-8000-000000000001' and a.experience='no'
    and a.confidence='none' and a.concept='roles_unknown'), 'first assessment saved in the correct scope');
select ok(not exists(select from experiment_private.research_reflections
    where user_id='60ac0000-0000-4000-8000-000000000001')
  and exists(select from experiment_private.research_reflections
    where user_id='60ac0000-0000-4000-8000-000000000003' and note='shared'),
  'research notes require the separate checkbox');

update experiment_private.participants set withdrawn_at=clock_timestamp()
  where user_id='60ac0000-0000-4000-8000-000000000001';
update auth.users set raw_user_meta_data='{"signup_research_consent":{"version":"follow-up-consent/4","reflections":true}}'
  where id in ('60ac0000-0000-4000-8000-000000000001','60ac0000-0000-4000-8000-000000000002');
select ok(not exists(select from experiment_private.participants
  where user_id='60ac0000-0000-4000-8000-000000000002'), 'metadata changes cannot enroll existing users');
select ok(exists(select from experiment_private.participants
  where user_id='60ac0000-0000-4000-8000-000000000001' and withdrawn_at is not null
    and metrics_scope is null and reflection_consented_at is null), 'metadata edits cannot undo withdrawal');
select is((select raw_user_meta_data from auth.users where id='60ac0000-0000-4000-8000-000000000002'),
  '{}'::jsonb,'metadata edits cannot persist a consent claim');
select * from finish();
rollback;
