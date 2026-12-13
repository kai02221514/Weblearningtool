begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

select ok(exists(select from experiment_private.survey_versions v
  join experiment_private.survey_versions old on old.version='follow-up/3'
  where v.version='follow-up/4' and v.required_consent_version='follow-up-consent/5'
    and v.questions=old.questions and v.scale=old.scale and jsonb_array_length(v.questions)=17),
  'all items and scales unchanged');

create function pg_temp.enroll(n int, consent text) returns void language sql as $$
  insert into auth.users(id,email,encrypted_password,raw_app_meta_data,raw_user_meta_data)
  values (('d6100000-0000-4000-8000-00000000000'||n)::uuid,'support-'||n||'@example.invalid',
    'synthetic','{"provider":"email"}',jsonb_build_object('display_name','Synthetic','signup_research_consent',
      jsonb_build_object('version',consent,'reflections',false)));
$$;
update experiment_private.survey_versions set active=false where active;
update experiment_private.survey_versions set active=true where version='follow-up/3';
select pg_temp.enroll(1,'follow-up-consent/4');
select throws_ok($$select pg_temp.enroll(2,'follow-up-consent/5')$$,'55000',null,
  'v5 cannot enroll before activation');

update experiment_private.survey_versions set active=false where active;
update experiment_private.survey_versions set active=true where version='follow-up/4';
select throws_ok($$select pg_temp.enroll(2,'follow-up-consent/4')$$,'55000',null,
  'stale registration cannot switch a user to v5');
select pg_temp.enroll(n,'follow-up-consent/5') from generate_series(2,7) n;
select ok(not exists(select from experiment_private.participants where reflection_consented_at is not null
  and user_id::text like 'd6100000-%'), 'no implied reflection consent');

create function pg_temp.learn(n int, origins text[], review boolean default true)
returns jsonb language plpgsql as $$
declare
  visit uuid := gen_random_uuid();
  kind text;
  unit text;
  i int := 0;
begin
  perform set_config('request.jwt.claims',jsonb_build_object('role','authenticated',
    'sub','d6100000-0000-4000-8000-00000000000'||n)::text,true);
  perform public.answer_initial_assessment((public.get_experiment_progress()->>'metrics_scope')::uuid,
    'yes','partial','roles_correct');
  foreach unit in array array['html-810','html-840','html-880','css-811','js-810','js-820','js-830'] loop
    perform public.complete_experiment_unit(unit);
  end loop;
  perform public.log_experiment_survey_event('start',visit,'{"node_id":"js-820","entry":"list"}');
  foreach kind in array origins loop
    i := i+1;
    perform public.log_experiment_survey_event('error',gen_random_uuid(),jsonb_build_object(
      'visit_id',visit,'origin',kind,
      'error_code',case when i=2 then 'E_EXP_JS_PREVENT_DEFAULT' else 'E_EXP_JS_EVENT_BINDING' end,
      'explanation_shown',true,'review_shown',review));
  end loop;
  perform public.log_experiment_survey_event('complete',visit,'{}');
  return public.finish_experiment_learning();
end;
$$;
create function pg_temp.items() returns text[] language sql as $$
  select coalesce(array_agg(q->>'id' order by q->>'id'),array[]::text[])
  from jsonb_array_elements(public.get_experiment_survey()->'questions') q
  where q->>'target' in ('explanation','review') and (q->>'available')::boolean;
$$;

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"d6100000-0000-4000-8000-000000000002","role":"authenticated"}';
select throws_ok('select public.finish_experiment_learning()','PT409',null,'new edition still requires completion');
select is(pg_temp.learn(1,array['seeded'])->>'version','follow-up/3','legacy participant keeps v3');
select is(pg_temp.items(),array[]::text[],'no seeded reference in legacy ticket');
select is(pg_temp.learn(2,array['seeded','seeded','unknown'])->>'version','follow-up/4','v5 gets v4');
select is(public.get_experiment_survey()->>'error_code','E_EXP_JS_PREVENT_DEFAULT','most recent seeded');
select is(public.get_experiment_survey()->>'error_node_id','js-820','reference includes unit');
select is(public.get_experiment_survey()->>'error_origin','seeded','origin preserved on reload');
select is(pg_temp.items(),array['error_explanation','review_guidance'],'both visible');
select is(public.finish_experiment_learning(),public.get_experiment_survey(),'reissue uses immutable selection');
select is(pg_temp.learn(3,array['natural','natural','seeded'])->>'error_code','E_EXP_JS_PREVENT_DEFAULT',
  'latest natural wins even if seeded later');
select is(public.get_experiment_survey()->>'error_origin','natural','correct origin');
select is(pg_temp.learn(4,array['seeded'],false)->>'error_origin','seeded','explanation-only seeded');
select is(pg_temp.items(),array['error_explanation'],'review is not asked');
select is(pg_temp.learn(5,array['unknown'])->>'error_code',null,'unknown excluded');
select is(pg_temp.items(),array[]::text[],'no question for unknown');
select is(pg_temp.learn(6,array[]::text[])->>'error_code',null,'no display');
select is(pg_temp.items(),array[]::text[],'no display means no applicable questions');

reset role;
update experiment_private.participants set withdrawn_at=clock_timestamp()
  where user_id='d6100000-0000-4000-8000-000000000006';
set local role authenticated;
select throws_ok('select public.get_experiment_survey()','42501',null,'withdrawal blocks retrieval');
-- Rolling the active definition back must not reassign v5 participants.
reset role;
update experiment_private.survey_versions set active=false where active;
update experiment_private.survey_versions set active=true where version='follow-up/3';
select is(experiment_private.survey_version_for('d6100000-0000-4000-8000-000000000007'),null,
  'an unissued v5 participant cannot receive the legacy questionnaire');
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"d6100000-0000-4000-8000-000000000002","role":"authenticated"}';
select is(public.get_experiment_survey()->>'error_origin','seeded','issued references survive rollback');
select is(public.get_experiment_survey()->>'version','follow-up/4','issued v4 is never rewritten');
select * from finish();
rollback;
