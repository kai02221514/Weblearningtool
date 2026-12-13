begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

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
select pg_temp.enroll(2,'follow-up-consent/5');
select throws_ok($$select pg_temp.enroll(3,'follow-up-consent/6')$$,'55000',null,'/6 gated');
update experiment_private.survey_versions set active=false where active;
update experiment_private.survey_versions set active=true where version='follow-up/5';
select throws_ok($$select pg_temp.enroll(3,'follow-up-consent/5')$$,'55000',null,'reject stale form');
select pg_temp.enroll(6,'follow-up-consent/6');
select pg_temp.enroll(n,'follow-up-consent/6') from generate_series(3,4) n;
select is(experiment_private.survey_version_for('d6100000-0000-4000-8000-000000000001'),'follow-up/3','keep /3');
select is(experiment_private.survey_version_for('d6100000-0000-4000-8000-000000000002'),'follow-up/4','keep /4');
select ok(exists(select from experiment_private.survey_versions n
  join experiment_private.survey_versions o on o.version='follow-up/4'
  where n.version='follow-up/5' and (n.questions - 18 - 17)=o.questions and n.scale=o.scale),'17 unchanged');
insert into auth.users(id,email,raw_user_meta_data) values
 ('d6100000-0000-4000-8000-000000000005','operator@example.invalid','{"display_name":"Researcher"}');
insert into experiment_private.research_operators values ('d6100000-0000-4000-8000-000000000005');
insert into auth.sessions(id,user_id,created_at) values
 ('d6100000-0000-4000-9000-000000000005','d6100000-0000-4000-8000-000000000005',now());
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"d6100000-0000-4000-8000-000000000003","role":"authenticated"}';
select throws_ok('select public.finish_experiment_learning()','PT409',null,'completion required');
create function pg_temp.run_course(with_support boolean) returns jsonb language plpgsql as $$
declare
  unit text;
  visit uuid;
  card uuid := gen_random_uuid();
  scope uuid := (public.get_experiment_progress()->>'metrics_scope')::uuid;
begin
  perform public.answer_initial_assessment(scope,'no','none','roles_unknown');
  perform public.log_experiment_survey_event('display',gen_random_uuid(),
    '{"route_version":"r","catalog_version":"c","data_version":"v",
    "candidates":[{"node_id":"html-880","position":1,"startable":false,"reasons":[]}]}');
  perform public.log_experiment_survey_event('display',gen_random_uuid(),
    '{"route_version":"r","catalog_version":"c","data_version":"v","candidates":[
      {"node_id":"html-880","position":1,"startable":false,"reasons":[]},
      {"node_id":"html-810","position":2,"startable":true,"reasons":["DIAGNOSIS_START"]},
      {"node_id":"html-840","position":3,"startable":true,"reasons":["NEXT_UNLOCKED"]}]}');
  perform public.answer_initial_assessment(scope,'yes','partial','roles_correct');
  foreach unit in array array['html-800','html-810','html-840','html-880','css-811','js-810','js-820','js-830'] loop
    if not with_support and unit='html-800' then continue; end if;
    if with_support and unit='js-810' then
      perform public.log_experiment_survey_event('start',gen_random_uuid(),'{"node_id":"css-811","entry":"support"}');
    end if;
    visit := gen_random_uuid();
    if unit='css-811' then
      perform public.log_experiment_survey_event('display',card,
        '{"route_version":"route-spec/1.2","catalog_version":"experiment-todo/v2","data_version":"experiment-errors/v1",
          "candidates":[{"node_id":"css-811","position":1,"startable":true,"reasons":["NEXT_UNLOCKED"]}]}');
      perform public.log_experiment_survey_event('start',visit,
        jsonb_build_object('node_id',unit,'entry','recommendation','display_id',card));
    else
      perform public.log_experiment_survey_event('start',visit,jsonb_build_object('node_id',unit,'entry','list'));
    end if;
    perform public.log_experiment_survey_event('stage',visit,'{"stage":"quiz"}');
    if unit <> 'html-800' then
      perform public.log_experiment_survey_event('stage',visit,'{"stage":"practice"}');
    end if;
    if with_support and unit='css-811' then
      perform public.log_experiment_survey_event('error',gen_random_uuid(),jsonb_build_object(
        'visit_id',visit,'origin','seeded','error_code','E_EXP_CSS_DECLARATION_SEPARATOR',
        'explanation_shown',true,'review_shown',true));
    end if;
    perform public.log_experiment_survey_event('stage',visit,'{"stage":"reflection"}');
    perform public.log_experiment_survey_event('complete',visit,'{}');
  end loop;
  return public.finish_experiment_learning();
end;
$$;
create function pg_temp.ratings() returns jsonb language sql as $$
  select jsonb_object_agg(q->>'id',4) from jsonb_array_elements(public.get_experiment_survey()->'questions') q
    where (q->>'available')::boolean
$$;
select is(pg_temp.run_course(true)->>'version','follow-up/5','new form');
select is(public.get_experiment_survey()->>'initial_node_id','html-810','first eligible candidate');
select is(public.get_experiment_survey()->>'recommendation_node_id','css-811','latest recommendation retained');
select is(public.get_experiment_survey()->>'error_origin','seeded','v4 fallback kept');
select is(public.get_experiment_survey()->'sequence_node_ids',
  '["html-800","html-810","html-840","html-880","css-811","js-810","js-820","js-830"]'::jsonb,'list and card, no repeat');
select is(public.finish_experiment_learning(),public.get_experiment_survey(),'repeat finish is stable');
select is((select count(*)::int from jsonb_object_keys(pg_temp.ratings())),19,'19 applicable');
select throws_ok($$select public.submit_experiment_survey((public.get_experiment_survey()->>'id')::uuid,
  pg_temp.ratings()-'learning_sequence_fit')$$,'22023',null,'all applicable required');
select is(public.submit_experiment_survey((public.get_experiment_survey()->>'id')::uuid,pg_temp.ratings())->'answers',
 pg_temp.ratings(),'all responses saved');
select throws_ok('select public.export_experiment_analysis()','42501',null,'private');
reset role;
update experiment_private.survey_versions set active=false where active;
update experiment_private.survey_versions set active=true where version='follow-up/4';
select is(experiment_private.survey_version_for('d6100000-0000-4000-8000-000000000004'),'follow-up/5','unissued after rollback');
set local role authenticated;
select is(public.get_experiment_survey()->>'initial_node_id','html-810','issued after rollback');
set local "request.jwt.claims" = '{"sub":"d6100000-0000-4000-8000-000000000005","role":"authenticated","session_id":"d6100000-0000-4000-9000-000000000005"}';
select set_config('test.snapshot',public.export_experiment_analysis()::text,true);
select is(current_setting('test.snapshot')::jsonb #>> '{manifest,0,schema_version}','analysis/4','new export');
select is(jsonb_array_length(current_setting('test.snapshot')::jsonb->'route_references'),9,'one initial, eight first visits');
reset role;
update experiment_private.participants set withdrawn_at=clock_timestamp() where user_id='d6100000-0000-4000-8000-000000000003';
set local role authenticated;
select ok(not public.export_experiment_analysis() ? 'route_references','withdrawn data omitted');
-- Identical seven-unit run with the intro skipped and no error support.
set local "request.jwt.claims" = '{"sub":"d6100000-0000-4000-8000-000000000004","role":"authenticated"}';
select is(pg_temp.run_course(false)->>'version','follow-up/5','unissued keeps new edition after rollback');
select is(jsonb_array_length(public.get_experiment_survey()->'sequence_node_ids'),7,'skipped unit omitted');
select is((select count(*)::int from jsonb_object_keys(pg_temp.ratings())),17,'without support, 17 of 19');
set local "request.jwt.claims" = '{"sub":"d6100000-0000-4000-8000-000000000002","role":"authenticated"}';
select is(pg_temp.run_course(false)->>'version','follow-up/4','legacy no-support run');
select is((select count(*)::int from jsonb_object_keys(pg_temp.ratings())),15,'without support, 15 of 17');
select ok(not public.get_experiment_survey() ? 'sequence_node_ids','no new context in legacy ticket');
-- A diagnosis saved by the old endpoint does not establish the /6 assessment boundary.
set local "request.jwt.claims" = '{"sub":"d6100000-0000-4000-8000-000000000006","role":"authenticated"}';
select public.save_experiment_diagnosis('yes','confident','roles_correct');
select public.log_experiment_survey_event('display',gen_random_uuid(),
  '{"route_version":"r","catalog_version":"c","data_version":"v","candidates":[
    {"node_id":"html-810","position":1,"startable":true,"reasons":["DIAGNOSIS_START"]}]}');
select public.answer_initial_assessment((public.get_experiment_progress()->>'metrics_scope')::uuid,
  'yes','confident','roles_correct');
select public.complete_experiment_unit(unit) from unnest(array[
  'html-810','html-840','html-880','css-811','js-810','js-820'
]) as units(unit);
select throws_ok('select public.finish_experiment_learning()','PT409',null,'six of seven is incomplete');
select public.complete_experiment_unit('js-830');
select public.log_experiment_survey_event('start',gen_random_uuid(),'{"node_id":"css-811","entry":"list"}');
select public.log_experiment_survey_event('start',gen_random_uuid(),'{"node_id":"css-811","entry":"support"}');
select is(public.finish_experiment_learning()->>'initial_node_id',null,'ignore pre-assessment card');
select is(public.get_experiment_survey()->'sequence_node_ids','[]'::jsonb,'one distinct visit is insufficient');
select ok(not (pg_temp.ratings() ?| array['initial_recommendation_fit','learning_sequence_fit']),
 'neither question is required without a valid anchor');
select * from finish();
rollback;
