begin;

create extension if not exists pgtap with schema extensions;
select plan(19);

insert into auth.users (id, email, raw_user_meta_data) values
  ('d5500000-0000-4000-8000-000000000001', 'web-role@example.invalid', '{"display_name":"Web role"}');
insert into experiment_private.participants (user_id, consent_version, consented_at) values
  ('d5500000-0000-4000-8000-000000000001', 'follow-up-consent/2', now());
update experiment_private.survey_versions set active = false where active;
update experiment_private.survey_versions set active = true where version = 'follow-up/2';

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"d5500000-0000-4000-8000-000000000001","role":"authenticated"}';

insert into public.user_diagnoses
  (user_id, programming_experience, rule_confidence, knowledge_concept, diagnosis_version)
  values (auth.uid(), 'yes', 'partial', 'structure_style', 'diagnosis-k/v1');
select public.save_experiment_diagnosis('yes', 'partial', 'structure_style');
select public.complete_experiment_unit('html-810');

select throws_ok($$update public.user_diagnoses set diagnosis_version = 'diagnosis-k/v2'$$,
  '23514', null, 'an earlier answer cannot be relabelled as a role answer');
select throws_ok($$update public.user_diagnoses set knowledge_concept = 'roles_correct'$$,
  '23514', null, 'a role answer cannot be saved with v1');
select throws_ok($$update public.user_diagnoses set diagnosis_version = 'diagnosis-k/v2', knowledge_concept = 'roles_other'$$,
  '23514', null, 'v2 rejects unknown answer codes');
select throws_ok($$select public.save_experiment_diagnosis('yes', 'partial', 'roles_other')$$,
  '23514', null, 'the study RPC also rejects unknown answer codes');

select lives_ok(format(
  'update public.user_diagnoses set diagnosis_version = %L, knowledge_concept = %L where user_id = auth.uid()',
  'diagnosis-k/v2', answer), 'v2 can store ' || answer)
from unnest(array['roles_correct', 'roles_swap_html_css', 'roles_swap_css_js', 'roles_unknown']) as options(answer);

select lives_ok(format(
  'select public.save_experiment_diagnosis(%L, %L, %L)', 'yes', 'partial', answer),
  'the study RPC accepts ' || answer)
from unnest(array['roles_correct', 'roles_swap_html_css', 'roles_swap_css_js', 'roles_unknown']) as options(answer);

select public.save_experiment_diagnosis('yes', 'partial', 'roles_unknown');
select is(public.get_experiment_progress()->'completed_node_ids', '["html-810"]'::jsonb,
  're-answering keeps previous completions without completing the introduction');

-- This visit reaches reflection straight from the quiz. Older practice visits
-- for the same node remain covered separately in follow_up_survey.test.sql.
select public.log_experiment_survey_event('start', 'd5500000-0000-4000-8001-000000000001',
  '{"node_id":"html-800","entry":"list"}');
select public.log_experiment_survey_event('stage', 'd5500000-0000-4000-8001-000000000001', '{"stage":"quiz"}');
select public.log_experiment_survey_event('stage', 'd5500000-0000-4000-8001-000000000001', '{"stage":"reflection"}');
select public.log_experiment_survey_event('complete', 'd5500000-0000-4000-8001-000000000001', '{}');
select is(public.get_experiment_progress()->'completed_node_ids', '["html-800","html-810"]'::jsonb,
  'the introduction can be completed without a practice event');
select public.finish_experiment_learning();
select is((select q->'available' from jsonb_array_elements(public.get_experiment_survey()->'questions') q
  where q->>'id' = 'practice_difficulty_html'), 'false'::jsonb,
  'the introduction alone cannot enable HTML practice difficulty');
select is((select q->>'reference_node_id' from jsonb_array_elements(public.get_experiment_survey()->'questions') q
  where q->>'id' = 'reflection_next_action'), 'html-800', 'the introduction still supplies a reflection reference');

select lives_ok($$update public.user_diagnoses set knowledge_concept = 'roles_correct' where user_id = auth.uid()$$,
  'the personal role diagnosis remains editable after issuance');
select throws_ok($$select public.save_experiment_diagnosis('yes', 'partial', 'roles_correct')$$,
  'PT409', null, 'the study role diagnosis is frozen after issuance');
select is(public.get_experiment_progress()->'diagnosis',
  '{"programming_experience":"yes","rule_confidence":"partial","knowledge_concept":"roles_unknown"}'::jsonb,
  'research progress retains only the three answers at issuance');

select * from finish();
rollback;
