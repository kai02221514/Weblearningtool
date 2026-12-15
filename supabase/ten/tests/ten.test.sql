-- Empty local ten-chapter stack: provision, code-practice, participant-signup,
-- list-recommendation, app-survey, then initial-diagnosis.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

set local role anon;
select is(public.experiment_catalog_version(), 'experiment-ten/v1', 'anonymous edition check');
select is(public.experiment_catalog_version('experiment-lessons/ten-v2'), 'experiment-ten/v1', 'editor edition supported');
select is(public.experiment_catalog_version('unknown'), null, 'refuse unsupported editor edition');
select throws_ok('select public.get_experiment_progress()', '42501', null, 'no anonymous progress');
reset role;

create function pg_temp.enroll(n int, choice jsonb) returns void language sql as $$
  insert into auth.users(id,email,encrypted_password,raw_app_meta_data,raw_user_meta_data)
  values (('da100000-0000-4000-8000-00000000000'||n)::uuid,'ten-'||n||'@example.invalid',
    'synthetic','{"provider":"email"}',jsonb_build_object('display_name','Synthetic','signup_research_consent',choice));
$$;
select throws_ok($$select pg_temp.enroll(1,'{"version":"follow-up-consent/5","reflections":true}')$$,
  '22023',null,'reject legacy /5');
select throws_ok($$select pg_temp.enroll(1,'{"version":"follow-up-consent/6","reflections":false}')$$,
  '22023',null,'reject /6 from an open eight-unit tab');
select throws_ok($$select pg_temp.enroll(1,
  '{"version":"follow-up-consent/6","reflections":true,"catalog":"experiment-todo/v2"}')$$,
  '22023',null,'reject a different catalog');
select throws_ok($$select pg_temp.enroll(1,
  '{"version":"follow-up-consent/6","reflections":"false","catalog":"experiment-ten/v1"}')$$,
  '22023',null,'require a boolean reflection choice');
select throws_ok($$select pg_temp.enroll(1,
  '{"version":"follow-up-consent/6","reflections":true,"catalog":"experiment-ten/v1","extra":true}')$$,
  '22023',null,'reject additional fields');
set constraints auth.require_ten_invitation immediate;
select throws_ok($$insert into auth.users(id,email,raw_user_meta_data)
  values (gen_random_uuid(),'personal@example.invalid','{"display_name":"Personal"}')$$,
  '22023',null,'no personal self-registration on the participant-only stack');
select throws_ok($$select pg_temp.enroll(1,
  '{"version":"follow-up-consent/6","reflections":true,"catalog":"experiment-ten/v1"}')$$,
  '22023',null,'reject the previous checkbox screen even with both choices');
select throws_ok($$select pg_temp.enroll(1,
  '{"version":"follow-up-consent/6","reflections":true,"catalog":"experiment-ten/v1","notice":"ten-prior/v1"}')$$,
  '22023',null,'reject the previous ten-chapter screen');
select throws_ok($$select pg_temp.enroll(1,
  '{"version":"follow-up-consent/7","reflections":false,"catalog":"experiment-ten/v1","notice":"ten-prior/v2"}')$$,
  '22023',null,'never infer reflection consent');
select throws_ok($$select pg_temp.enroll(1,
  '{"version":"follow-up-consent/7","reflections":true,"catalog":"experiment-ten/v1","notice":"ten-prior/v1"}')$$,
  '22023',null,'reject stale notice');
select throws_ok($$select pg_temp.enroll(1,
  '{"version":"follow-up-consent/7","reflections":true,"catalog":"experiment-ten/v1","notice":"ten-prior/v2","extra":true}')$$,
  '22023',null,'reject unknown notice fields');
select pg_temp.enroll(6,
  '{"version":"follow-up-consent/7","reflections":true,"catalog":"experiment-ten/v1","notice":"ten-prior/v2"}');
select pg_temp.enroll(7,
  '{"version":"follow-up-consent/7","reflections":true,"catalog":"experiment-ten/v1","notice":"ten-prior/v2"}');
select is((select count(*) from experiment_private.participants p join auth.users u on u.id = p.user_id
  where u.id = 'da100000-0000-4000-8000-000000000006' and p.consent_version = 'follow-up-consent/7'
    and p.reflection_consent_version = 'metacognition-consent/1' and p.consented_at = p.reflection_consented_at
    and not (u.raw_user_meta_data ? 'signup_research_consent')), 1::bigint, 'record both consents and remove metadata');

-- Model /6 participants who have not yet received a form, with and without reflection consent.
insert into auth.users(id,email,invited_at,raw_user_meta_data) values
  ('da100000-0000-4000-8000-000000000001','ten-1@example.invalid',now(),'{"display_name":"Synthetic"}'),
  ('da100000-0000-4000-8000-000000000002','ten-2@example.invalid',now(),'{"display_name":"Synthetic"}'),
  ('da100000-0000-4000-8000-000000000003','ten-3@example.invalid',now(),'{"display_name":"Synthetic"}'),
  ('da100000-0000-4000-8000-000000000004','private@example.invalid',now(),'{"display_name":"Private"}'),
  ('da100000-0000-4000-8000-000000000005','operator@example.invalid',now(),'{"display_name":"Researcher"}');
insert into experiment_private.participants(user_id,consent_version,consented_at) values
  ('da100000-0000-4000-8000-000000000002','follow-up-consent/6',clock_timestamp()),
  ('da100000-0000-4000-8000-000000000003','follow-up-consent/6',clock_timestamp());
insert into experiment_private.participants(user_id,consent_version,consented_at,reflection_consent_version,reflection_consented_at)
  values ('da100000-0000-4000-8000-000000000001','follow-up-consent/6',statement_timestamp(),
    'metacognition-consent/1',statement_timestamp());
-- D-073. This learner changed answers before the release. Keep their
-- original research snapshot and their different current diagnosis.
insert into experiment_private.initial_assessments(user_id,scope,experience,confidence,concept)
  select user_id,metrics_scope,'yes','confident','roles_unknown' from experiment_private.participants
  where user_id = 'da100000-0000-4000-8000-000000000003';
insert into experiment_private.diagnoses(user_id,programming_experience,rule_confidence,knowledge_concept)
  values ('da100000-0000-4000-8000-000000000003','yes','confident','roles_correct');
insert into experiment_private.research_operators values ('da100000-0000-4000-8000-000000000005');
insert into auth.sessions(id,user_id,created_at) values
  ('da100000-0000-4000-9000-000000000005','da100000-0000-4000-8000-000000000005',now());
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"da100000-0000-4000-8000-000000000004","role":"authenticated"}';
select is(public.experiment_catalog_version(), 'experiment-ten/v1', 'edition visible to personal users');
select throws_ok('select public.get_experiment_progress()','42501',null,'no implicit research consent');
select lives_ok($$select public.complete_unit_with_metacognition('js-940','metacognition/experiment-ten-v1',
  array['none'],'')$$,'personal progress without consent');

-- Use the same upsert and returned row as the personal diagnosis endpoint.
create function pg_temp.personal(experience text,confidence text,concept text,version text default 'diagnosis-k/v2')
returns jsonb language sql as $$
  insert into public.user_diagnoses as d
    (user_id,programming_experience,rule_confidence,knowledge_concept,diagnosis_version)
  values (auth.uid(),experience,confidence,concept,version)
  on conflict (user_id) do update set programming_experience=excluded.programming_experience,
    rule_confidence=excluded.rule_confidence,knowledge_concept=excluded.knowledge_concept,
    diagnosis_version=excluded.diagnosis_version
  returning to_jsonb(d);
$$;
select pg_temp.personal('yes','partial','structure_style','diagnosis-k/v1');
select is(pg_temp.personal('no','low','roles_unknown')->>'diagnosis_version','diagnosis-k/v2',
  'replace an incompatible personal diagnosis once');
select set_config('test.personal',(select to_jsonb(d)::text from public.user_diagnoses d),true);
select is(pg_temp.personal('no','low','roles_unknown'),current_setting('test.personal')::jsonb,
  'resending the same personal answer returns the unchanged record and timestamps');
select throws_ok($$select pg_temp.personal('yes','low','roles_unknown')$$,'PT409','Diagnosis is already fixed',
  'the personal upsert cannot change an answer');
select throws_ok($$update public.user_diagnoses set rule_confidence='confident'$$,'PT409','Diagnosis is already fixed',
  'a direct personal update cannot change an answer');
select throws_ok($$select pg_temp.personal('yes','partial','structure_style','diagnosis-k/v1')$$,
  'PT409','Diagnosis is already fixed','a downgrade cannot unlock the personal diagnosis');
select is((select to_jsonb(d) from public.user_diagnoses d),current_setting('test.personal')::jsonb,
  'rejected writes leave the original answers and dates intact');

set local "request.jwt.claims" = '{"sub":"da100000-0000-4000-8000-000000000001","role":"authenticated"}';
select public.save_experiment_diagnosis('no','low','unknown');
select public.answer_initial_assessment((public.get_experiment_progress()->>'metrics_scope')::uuid,
  'no','none','roles_unknown');
select is(public.get_experiment_progress() #>> '{diagnosis,knowledge_concept}','roles_unknown',
  'the first valid research diagnosis replaces an incompatible legacy value');
select throws_ok($$select public.save_experiment_diagnosis('no','low','roles_unknown')$$,
  'PT409','Diagnosis is already fixed','the unscoped research API cannot change confidence');
select lives_ok($$select public.save_experiment_diagnosis('no','none','roles_unknown')$$,
  'the unscoped research API accepts an identical retry');
select throws_ok($$select public.complete_experiment_unit('html-800')$$,'23514',null,'reject old research completion');
select throws_ok($$insert into public.user_learning_completions(node_id) values ('css-811')$$,'23514',null,
  'reject old personal completion');
select throws_ok($$select public.complete_unit_with_metacognition('js-940','metacognition/experiment-v1',
  array['none'],'')$$,'22023',null,'reject old reflection version');
select throws_ok($$select public.complete_unit_with_metacognition('js-930','metacognition/experiment-ten-v1',
  array['redraw'],'')$$,'22023',null,'no chapter 10 reflection in chapter 9');
select throws_ok($$select public.save_practice_review('css-912','{}')$$,'23514',null,'no saved review for local practice');
select throws_ok($$select public.save_practice_review('js-920',array['E_EXP_JS_HTML_OUTPUT'])$$,'23514',null,
  'no cross-unit practice review');
select throws_ok($$select public.log_experiment_survey_event('display', gen_random_uuid(),
  '{"route_version":"route-spec/1.2","catalog_version":"experiment-todo/v2","data_version":"experiment-errors/v1",
    "candidates":[{"node_id":"html-900","position":1,"startable":true,"reasons":[]}]}')$$,
  '23514',null,'reject a stale display');
select throws_ok($$select public.log_experiment_survey_event('start',gen_random_uuid(),
  '{"node_id":"js-930","entry":"list","material_version":"experiment-lessons/v13",
    "question_set_version":"quiz-js-930/v1.0"}')$$,'23514',null,'reject wrong material');
select throws_ok($$select public.log_experiment_survey_event('start',gen_random_uuid(),
  '{"node_id":"css-912","entry":"list","material_version":"experiment-lessons/ten-v1",
    "question_set_version":"quiz-css-911/v1.0"}')$$,'23514',null,'reject neighboring quiz');

select throws_ok($$select public.log_experiment_survey_event('start',gen_random_uuid(),
  '{"node_id":"css-911","entry":"list","material_version":"experiment-lessons/ten-v2",
    "question_set_version":"quiz-css-911/v1.0"}')$$,'23514',null,'only the two new editors use v2');

create function pg_temp.visit(unit text, entry text default 'list', legacy boolean default false) returns uuid language plpgsql as $$
declare
  display_id uuid;
  visit_id uuid := gen_random_uuid();
begin
  if entry='recommendation' then
    display_id := gen_random_uuid();
    perform public.log_experiment_survey_event('display',display_id,jsonb_build_object(
      'catalog_version','experiment-ten/v1','route_version','route-spec/1.2','data_version','experiment-ten-errors/v1',
      'candidates',jsonb_build_array(jsonb_build_object('node_id',unit,'position',1,'startable',true,
        'reasons',array['DIAGNOSIS_START']))));
  end if;
  perform public.log_experiment_survey_event('start',visit_id,jsonb_build_object(
    'node_id',unit,'entry',entry,'display_id',display_id,
    'material_version',case when not legacy and unit in ('css-912','js-940')
      then 'experiment-lessons/ten-v2' else 'experiment-lessons/ten-v1' end,
    'question_set_version','quiz-'||unit||'/v1.0'));
  return visit_id;
end;
$$;
create function pg_temp.metric(visit uuid, kind text, payload jsonb) returns void language sql as $$
  select public.record_learning_metric((public.get_experiment_progress()->>'metrics_scope')::uuid,
    gen_random_uuid(),visit,kind,payload);
$$;
create function pg_temp.run_course(skip boolean) returns void language plpgsql as $$
declare
  item record;
  visit uuid;
  code text;
begin
  -- Expectations independent of the provisioned catalog.
  for item in select * from (values
    ('html-900','html-structure',null::text[],null::text),
    ('html-910','heading-paragraph','{}'::text[],null),
    ('html-940','class-name','{}'::text[],null),
    ('html-980','field-name',array['E_EXP_FORM_INPUT_NAME'],'js-910'),
    ('css-911','box-model',array['E_EXP_CSS_DECLARATION_SEPARATOR'],'css-912'),
    ('css-912','flex-axes',null,null),
    ('js-910','branch',array['E_EXP_JS_DOM_SELECTOR'],'js-920'),
    ('js-920','object-property',array['E_EXP_JS_EVENT_BINDING','E_EXP_JS_PREVENT_DEFAULT'],'js-930'),
    ('js-930','append-text',array['E_EXP_JS_FORMDATA_KEY','E_EXP_JS_HTML_OUTPUT'],'js-940'),
    ('js-940','redraw',null,null)
  ) c(unit,concept,errors,target) loop
    if skip and item.unit='html-900' then continue; end if;
    if item.unit='css-912' then perform pg_temp.visit('css-911','support'); end if;
    visit := pg_temp.visit(item.unit,case when item.unit=case when skip then 'html-910' else 'html-900' end
      then 'recommendation' else 'list' end, skip);
    perform public.log_experiment_survey_event('stage',visit,'{"stage":"quiz"}');
    perform pg_temp.metric(visit,'quiz','{"score":2,"passed":true,"max_score":3,"pass_score":2}');
    if item.unit <> 'html-900' then
      perform public.log_experiment_survey_event('stage',visit,'{"stage":"practice"}');
    end if;
    if item.errors is not null then
      perform pg_temp.metric(visit,'hint','{}');
      perform pg_temp.metric(visit,'practice',coalesce((
        select jsonb_object_agg(e,'detected') from unnest(item.errors) e),'{}'::jsonb));
      perform public.save_practice_review(item.unit,item.errors);
      foreach code in array item.errors loop
        perform public.log_experiment_survey_event('error',gen_random_uuid(),jsonb_build_object(
          'visit_id',visit,'origin','seeded','error_code',code,'explanation_shown',true,'review_shown',true));
      end loop;
    end if;
    perform public.log_experiment_survey_event('stage',visit,'{"stage":"reflection"}');
    if item.target is not null then
      perform pg_temp.metric(visit,'preference',jsonb_build_object('action','select','target',item.target));
    end if;
    perform public.complete_unit_with_metacognition(item.unit,'metacognition/experiment-ten-v1',array[item.concept],'');
    perform public.log_experiment_survey_event('complete',visit,'{}');
  end loop;
end;
$$;
create function pg_temp.ratings() returns jsonb language sql as $$
  select jsonb_object_agg(q->>'id',4) from jsonb_array_elements(public.get_experiment_survey()->'questions') q
    where (q->>'available')::boolean
$$;

-- TEN-09. Even a /6 learner with reflection consent, a current assessment
-- and a matching startable candidate must not be asked or have an answer saved.
select is(public.get_experiment_progress()->'list_recommendation_question','false'::jsonb,
  'consent /6 does not include the list question');
select throws_ok('select experiment_private.export_analysis_v4()','42501',null,
  'no direct access to the wrapped exporter');
select throws_ok($$select experiment_private.log_standard_survey_event('start',gen_random_uuid(),'{}')$$,
  '42501',null,'no direct access to the wrapped logger');
select public.log_experiment_survey_event('display','da100000-0000-4000-9001-000000000002',
  '{"route_version":"route-spec/1.2","catalog_version":"experiment-ten/v1","data_version":"experiment-ten-errors/v1",
    "candidates":[{"node_id":"html-900","position":1,"startable":true,"reasons":["DIAGNOSIS_START"]},
                  {"node_id":"html-910","position":2,"startable":false,"reasons":[]}]}');

create function pg_temp.list_start(answer jsonb, visit uuid default gen_random_uuid(), unit text default 'html-900')
returns void language sql as $$
  select public.log_experiment_survey_event('start',visit,jsonb_build_object(
    'node_id',unit,'entry','list','material_version','experiment-lessons/ten-v1',
    'question_set_version','quiz-'||unit||'/v1.0',
    'list_display_id','da100000-0000-4000-9001-000000000001') || answer);
$$;
select throws_ok($$select pg_temp.list_start('{"recommendation_influence":"yes",
  "list_display_id":"da100000-0000-4000-9001-000000000002"}')$$,
  '42501',null,'consent /6 cannot save a list answer against its own display');

-- Both /7 replies remain list entries. Nothing in a rejected or retried
-- event may create another visit or overwrite the first answer.
set local "request.jwt.claims" = '{"sub":"da100000-0000-4000-8000-000000000007","role":"authenticated"}';
select is(public.get_experiment_progress()->'list_recommendation_question','true'::jsonb,
  'the /7 login enables the list question before the first diagnosis');
select pg_temp.personal('no','none','roles_unknown');
select throws_ok($$select public.answer_initial_assessment((public.get_experiment_progress()->>'metrics_scope')::uuid,
  'yes','none','roles_unknown')$$,'PT409','Diagnosis is already fixed',
  'a different research answer cannot race a successful personal save');
select is(public.get_experiment_progress()->'needs_initial_assessment','true'::jsonb,
  'failed research save leaves the initial assessment pending');
select public.answer_initial_assessment((public.get_experiment_progress()->>'metrics_scope')::uuid,
  'no','none','roles_unknown');
select is(public.get_experiment_progress()->'needs_initial_assessment','false'::jsonb,
  'a matching retry completes the initial assessment');
select lives_ok($$select public.answer_initial_assessment((public.get_experiment_progress()->>'metrics_scope')::uuid,
  'no','none','roles_unknown')$$,'resend identical /7 answers after a lost reply');
select throws_ok($$select public.answer_initial_assessment((public.get_experiment_progress()->>'metrics_scope')::uuid,
  'no','none','roles_correct')$$,'PT409','Diagnosis is already fixed','reject a /7 reassessment');
select throws_ok($$select pg_temp.list_start('{"recommendation_influence":"no",
  "list_display_id":"da100000-0000-4000-9001-000000000002"}')$$,
  '22023',null,'reject another participant display');
select public.log_experiment_survey_event('display','da100000-0000-4000-9001-000000000001',
  '{"route_version":"route-spec/1.2","catalog_version":"experiment-ten/v1","data_version":"experiment-ten-errors/v1",
    "candidates":[{"node_id":"html-900","position":1,"startable":true,"reasons":["DIAGNOSIS_START"]},
                  {"node_id":"html-910","position":2,"startable":false,"reasons":[]}]}');
select throws_ok(format('select pg_temp.list_start(%L)',invalid),'22023',null,'reject invalid answer '||invalid)
from unnest(array[
  '{}', '{"recommendation_influence":null}', '{"recommendation_influence":"skipped"}',
  '{"recommendation_influence":true}', '{"recommendation_influence":"yes","entry":"support"}',
  '{"recommendation_influence":"yes","entry":"recommendation"}',
  '{"recommendation_influence":"yes","display_id":"da100000-0000-4000-9001-000000000001"}',
  '{"recommendation_influence":"yes","list_display_id":null}'
]) as bad(invalid);
select throws_ok($$select pg_temp.list_start('{"recommendation_influence":"yes"}',gen_random_uuid(),'html-910')$$,
  '22023',null,'reject blocked candidate');
select throws_ok($$select pg_temp.list_start('{"recommendation_influence":"no"}',gen_random_uuid(),'js-910')$$,
  '22023',null,'reject unrelated unit');
select pg_temp.list_start('{"recommendation_influence":"yes"}','da100000-0000-4000-9002-000000000001');
select lives_ok($$select pg_temp.list_start('{"recommendation_influence":"yes"}','da100000-0000-4000-9002-000000000001')$$,
  'retry the same answer');
select throws_ok($$select pg_temp.list_start('{"recommendation_influence":"no"}','da100000-0000-4000-9002-000000000001')$$,
  '22023',null,'no conflicting retry');
select pg_temp.list_start('{"recommendation_influence":"no"}');

set local "request.jwt.claims" = '{"sub":"da100000-0000-4000-8000-000000000005","role":"authenticated","session_id":"da100000-0000-4000-9000-000000000005"}';
select set_config('test.snapshot',public.export_experiment_analysis()::text,true);
select is(current_setting('test.snapshot')::jsonb #>> '{manifest,0,schema_version}', 'analysis/5',
  'list answers are available even before survey issuance');
select is(current_setting('test.snapshot')::jsonb->'route_references','[]'::jsonb,'no issued survey references');
select is(jsonb_array_length(current_setting('test.snapshot')::jsonb->'visits'),2,
  'only the two /7 starts were saved');
select is((select jsonb_agg(v->>'recommendation_influence' order by (v->>'visit_sequence')::int)
  from jsonb_array_elements(current_setting('test.snapshot')::jsonb->'visits') v
  where v->>'entry'='list' and v->'display_id'='null'::jsonb
    and v->>'list_display_id'='da100000-0000-4000-9001-000000000001'), '["yes","no"]'::jsonb,
  'each choice is preserved once and does not become a recommendation click');
select public.withdraw_experiment_participant((current_setting('test.snapshot')::jsonb #>> '{visits,0,participant_id}')::uuid);
select is(jsonb_array_length(public.export_experiment_analysis()->'visits'),0,'withdrawal excludes both answers');
set local "request.jwt.claims" = '{"sub":"da100000-0000-4000-8000-000000000007","role":"authenticated"}';
select throws_ok('select public.get_experiment_progress()','42501',null,'withdrawal denies /7 progress');
select throws_ok($$select pg_temp.list_start('{"recommendation_influence":"yes"}')$$,'42501',null,'withdrawal stops /7 answers');

set local "request.jwt.claims" = '{"sub":"da100000-0000-4000-8000-000000000001","role":"authenticated"}';

select pg_temp.run_course(false);
select is(jsonb_array_length(public.get_experiment_progress()->'completed_node_ids'),10,'ten distinct completions');
select is(public.finish_experiment_learning()->>'version','follow-up/5','consent /6 issues form /5');
select is(public.get_experiment_progress()->'list_recommendation_question','false'::jsonb,'no question after learning ends');
select throws_ok($$select pg_temp.list_start('{"recommendation_influence":"yes"}')$$,'PT409',null,'no answer after issuance');
select is(public.get_experiment_survey()->>'initial_node_id','html-900','first chapter start');
select is(public.get_experiment_survey()->'sequence_node_ids',
  '["html-900","html-910","html-940","html-980","css-911","css-912","js-910","js-920","js-930","js-940"]'::jsonb,
  'one first visit per chapter including both split pairs');
select is((select count(*)::int from jsonb_object_keys(pg_temp.ratings())),19,'all 19 questions eligible');
select is((select jsonb_object_agg(q->>'id',q->>'reference_node_id')
  from jsonb_array_elements(public.get_experiment_survey()->'questions') q
  where q->>'id' like 'practice_difficulty_%'),
  '{"practice_difficulty_html":"html-980","practice_difficulty_css":"css-912","practice_difficulty_js":"js-940"}'::jsonb,
  'last practice per language includes both new editors');
select is((select jsonb_object_agg(q->>'reference_node_id',q->>'reference_material_version')
  from jsonb_array_elements(public.get_experiment_survey()->'questions') q where q ? 'reference_material_version'),
  '{"css-912":"experiment-lessons/ten-v2","js-940":"experiment-lessons/ten-v2"}'::jsonb,
  'identify editors on the two practice questions only');
select throws_ok($$select public.submit_experiment_survey((public.get_experiment_survey()->>'id')::uuid,
  pg_temp.ratings()-'learning_sequence_fit')$$,'22023',null,'incomplete answers blocked');
select is(public.submit_experiment_survey((public.get_experiment_survey()->>'id')::uuid,pg_temp.ratings())->'answers',
  pg_temp.ratings(),'all 19 ratings accepted');
select is(public.finish_experiment_learning(),public.get_experiment_survey(),'cannot issue a second form');
select throws_ok('select public.export_experiment_analysis()','42501',null,'learner cannot export analysis');
select throws_ok('select public.export_learning_metrics()','42501',null,'learner cannot export metrics');
select throws_ok('select public.export_experiment_reflections()','42501',null,'learner cannot export reflections');

set local "request.jwt.claims" = '{"sub":"da100000-0000-4000-8000-000000000002","role":"authenticated"}';
select public.answer_initial_assessment((public.get_experiment_progress()->>'metrics_scope')::uuid,
  'yes','partial','roles_correct');
select is(public.get_experiment_progress()->'list_recommendation_question','false'::jsonb,
  'consent /6 without reflection consent also omits the question');
select throws_ok($$select pg_temp.personal('no','none','roles_unknown')$$,'PT409','Diagnosis is already fixed',
  'a different personal answer cannot race a successful research save');
select lives_ok($$select pg_temp.personal('yes','partial','roles_correct')$$,
  'a missing personal record can be restored with its current research answer');
select pg_temp.run_course(true);
select is(public.finish_experiment_learning()->>'initial_node_id','html-910','skip intro with valid diagnosis');
select is((select count(*)::int from jsonb_array_elements(public.get_experiment_survey()->'questions') q
  where q->>'reference_material_version'='experiment-lessons/ten-v1'),2,'older visits retain their choice format');
select is(jsonb_array_length(public.get_experiment_survey()->'sequence_node_ids'),9,'no synthetic intro visit');
select is(jsonb_array_length(public.get_experiment_progress()->'completed_node_ids'),9,'no synthetic intro credit');

set local "request.jwt.claims" = '{"sub":"da100000-0000-4000-8000-000000000005","role":"authenticated","session_id":"da100000-0000-4000-9000-000000000005"}';
select set_config('test.snapshot',public.export_experiment_analysis()::text,true);
select is(current_setting('test.snapshot')::jsonb #>> '{manifest,0,schema_version}','analysis/5','versioned export');
select is(jsonb_array_length(current_setting('test.snapshot')::jsonb->'route_references'),21,
  'two first recommendations and 19 first visits');
select is(jsonb_array_length(current_setting('test.snapshot')::jsonb->'visits'),21,'19 first visits and both support revisits');
select ok(not exists (select from jsonb_array_elements(current_setting('test.snapshot')::jsonb->'visits') v
  where v->>'list_display_id' is not null or v->>'recommendation_influence' is not null),
  'ordinary /6 history and exports never infer list answers');
select is(jsonb_array_length(public.export_experiment_reflections()->'reflections'),10,
  'only reflections with the additional consent');
select public.withdraw_experiment_participant((public.export_experiment_reflections() #>> '{reflections,0,participant_id}')::uuid);
select is(jsonb_array_length(public.export_experiment_reflections()->'reflections'),0,'withdrawal excludes reflections');
select is(jsonb_array_length(public.export_experiment_analysis()->'visits'),10,'only the nine-unit learner and revisit');
select is(jsonb_array_length(public.export_learning_metrics()->'events'),28,'9 quiz + 7 checks + 7 hints + 5 preferences');
set local "request.jwt.claims" = '{"sub":"da100000-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok('select public.get_experiment_progress()','42501',null,'withdrawn access denied');
select throws_ok($$select pg_temp.list_start('{"recommendation_influence":"yes"}')$$,'42501',null,'withdrawal stops answers');

set local "request.jwt.claims" = '{"sub":"da100000-0000-4000-8000-000000000003","role":"authenticated"}';
select public.answer_initial_assessment((public.get_experiment_progress()->>'metrics_scope')::uuid,
  'yes','confident','roles_correct');
select public.complete_experiment_unit(id) from unnest(array[
  'html-910','html-940','html-980','css-911','css-912','js-910','js-920','js-930'
]) as units(id);
select throws_ok('select public.finish_experiment_learning()','PT409',null,'eight is incomplete even with exemption');
select public.complete_experiment_unit('js-940');
select throws_ok($$select public.answer_initial_assessment((public.get_experiment_progress()->>'metrics_scope')::uuid,
  'yes','confident','roles_unknown')$$,'PT409','Diagnosis is already fixed',
  'an old initial answer cannot replace the current /6 diagnosis');
select is(public.get_experiment_progress() #>> '{diagnosis,knowledge_concept}','roles_correct',
  'the existing current answer still governs the exemption');
select throws_ok(format('select pg_temp.metric(pg_temp.visit(%L),%L,%L)',u,'practice','{}'),
  '22023',null,'no editor practice metric on '||u) from unnest(array['html-900','css-912','js-940']) u;
select throws_ok($$select pg_temp.metric(pg_temp.visit('css-912'),'hint','{}')$$,'22023',null,'no local practice hint');
select throws_ok($$select pg_temp.metric(pg_temp.visit('js-930'),'preference','{"action":"select","target":"js-910"}')$$,
  '22023',null,'wrong preference rejected');
select throws_ok($$select pg_temp.metric(pg_temp.visit('js-930'),'practice','{"E_EXP_JS_FORMDATA_KEY":"detected"}')$$,
  '22023',null,'missing second check rejected');
select throws_ok($$select pg_temp.metric(pg_temp.visit('js-940'),'quiz',
  '{"score":1,"passed":true,"max_score":3,"pass_score":2}')$$,'22023',null,'one point is not passing');
select throws_ok($$select pg_temp.metric(pg_temp.visit('js-940'),'quiz',
  '{"score":3,"passed":true,"max_score":3,"pass_score":2,"answer":"x"}')$$,'22023',null,'raw answers rejected');
select is(public.get_experiment_progress()->'intro_quiz_failed','false'::jsonb,'no graded attempt');
select pg_temp.metric(pg_temp.visit('html-900'),'quiz','{"score":1,"passed":false,"max_score":3,"pass_score":2}');
select is(public.get_experiment_progress()->'intro_quiz_failed','true'::jsonb,'failed optional intro survives restore');
select throws_ok('select public.finish_experiment_learning()','PT409',null,'failed optional intro blocks exemption');
select pg_temp.metric(pg_temp.visit('html-900'),'quiz','{"score":2,"passed":true,"max_score":3,"pass_score":2}');
select is(public.get_experiment_progress()->'intro_quiz_failed','false'::jsonb,'latest result takes priority');
select public.complete_experiment_unit('html-900');
select pg_temp.metric(pg_temp.visit('html-900'),'quiz','{"score":0,"passed":false,"max_score":3,"pass_score":2}');
select is(public.finish_experiment_learning()->>'version','follow-up/5','failure on revisit cannot undo real completion');

-- An app survey can draw on more than one visit and independent instances of support.
set local "request.jwt.claims" = '{"sub":"da100000-0000-4000-8000-000000000006","role":"authenticated"}';
select throws_ok('select experiment_private.finish_route_survey()','42501',null,'no direct legacy issuance');
select public.answer_initial_assessment((public.get_experiment_progress()->>'metrics_scope')::uuid,
  'yes','partial','roles_correct');
select throws_ok('select public.finish_experiment_learning()','PT409',null,'completion is required for the app form');
select public.complete_experiment_unit(node_id) from experiment_private.ten_catalog() where node_id <> 'html-900';
select public.log_experiment_survey_event('complete',pg_temp.visit('html-910','recommendation'),'{}');
select public.log_experiment_survey_event('stage',pg_temp.visit('css-911'),'{"stage":"practice"}');
select public.log_experiment_survey_event('stage',pg_temp.visit('css-912'),'{"stage":"reflection"}');
select public.log_experiment_survey_event('error',gen_random_uuid(),jsonb_build_object(
  'visit_id',pg_temp.visit('css-911'),'origin','natural','error_code','E_EXP_CSS_DECLARATION_SEPARATOR',
  'explanation_shown',true,'review_shown',false));
select public.log_experiment_survey_event('error',gen_random_uuid(),jsonb_build_object(
  'visit_id',pg_temp.visit('html-980'),'origin','seeded','error_code','E_EXP_FORM_INPUT_NAME',
  'explanation_shown',false,'review_shown',true));
-- Neither the unfinished recommendation nor this last display should replace earlier experiences.
select pg_temp.visit('css-912','recommendation');
select public.log_experiment_survey_event('display',gen_random_uuid(),
  '{"route_version":"route-spec/1.2","catalog_version":"experiment-ten/v1","data_version":"experiment-ten-errors/v1",
    "candidates":[{"node_id":"css-912","position":1,"startable":true,"reasons":[]}]}');
select is(public.finish_experiment_learning()->>'version','follow-up/6','new consent receives the app survey');
select is(public.get_experiment_progress()->'list_recommendation_question','false'::jsonb,
  'consent /7 no longer prompts after issuance');
select throws_ok($$select pg_temp.list_start('{"recommendation_influence":"no"}')$$,'PT409',null,
  'consent /7 cannot answer after issuance');
select is(jsonb_array_length(public.get_experiment_survey()->'questions'),20,'twenty questions in the definition');
select is((select count(*) from jsonb_array_elements(public.get_experiment_survey()->'questions') q
  where q->'scale'->2->>'label' = 'ちょうどよかった'),6::bigint,'six language-specific difficulty scales');
select is((select array_agg(q->>'id' order by ord) from jsonb_array_elements(public.get_experiment_survey()->'questions')
  with ordinality as items(q,ord) where q->>'available'='false'),
  array['material_difficulty_js','practice_difficulty_html','practice_difficulty_js'],
  'support across different visits, separate material and practice, no unseen languages');
select ok(not exists (select from jsonb_array_elements(public.get_experiment_survey()->'questions') q
  where q ? 'reference_node_id' or q ? 'reference_material_version'), 'no individual visit anchors');
select throws_ok($$select public.submit_experiment_survey((public.get_experiment_survey()->>'id')::uuid,
  pg_temp.ratings()-'app_usability')$$,'22023',null,'every applicable item is required');
select throws_ok($$select public.submit_experiment_survey((public.get_experiment_survey()->>'id')::uuid,
  pg_temp.ratings() || '{"material_difficulty_js":3}')$$,'22023',null,'no rating for inapplicable items');
select is(public.submit_experiment_survey((public.get_experiment_survey()->>'id')::uuid,
  pg_temp.ratings())->'answers'->>'app_usability','4','feedback is optional');
select is(public.finish_experiment_learning(),public.get_experiment_survey(),'same app ticket after submission');
select is(public.get_experiment_survey()->'answers'->>'material_difficulty_js','not_applicable','not applicable stays distinct');
select throws_ok($$select public.save_experiment_diagnosis('yes','partial','roles_correct')$$,
  'PT409','Learning has ended','issuance still closes the research API even for identical retries');
reset role;
select is((select concept from experiment_private.initial_assessments
  where user_id = 'da100000-0000-4000-8000-000000000003'),'roles_unknown',
  'the historical initial assessment remains unchanged despite retries of the current answer');

select * from finish();
rollback;
