begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

update experiment_private.survey_versions set active=false where active;
update experiment_private.survey_versions set active=true where version='follow-up/3';
insert into auth.users(id,email,raw_user_meta_data)
select ('d5700000-0000-4000-8000-00000000000'||i)::uuid,
  'completion-'||i||'@example.invalid','{"display_name":"Synthetic"}'
from generate_series(1,3) i;
insert into experiment_private.participants(user_id,consent_version,consented_at)
select ('d5700000-0000-4000-8000-00000000000'||i)::uuid,'follow-up-consent/4',now()
from generate_series(1,3) i;

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"d5700000-0000-4000-8000-000000000001","role":"authenticated"}';
select ok(not has_function_privilege('authenticated',
  'experiment_private.require_revised_survey_completion()', 'EXECUTE'), 'no new RPC privilege');
select public.answer_initial_assessment((public.get_experiment_progress()->>'metrics_scope')::uuid,
  'yes','confident','roles_correct');
select throws_ok($$select public.finish_experiment_learning()$$,'PT409',null,
  'the initial assessment alone never unlocks the survey');
select is(public.get_experiment_survey(),null,'denied issuance leaves no ticket');

-- One unit is personal only, one is in both stores and one belongs to the old catalog.
insert into public.user_learning_completions(node_id) values ('html-810'),('html-840'),('html-000');
select public.complete_experiment_unit(unit) from unnest(array[
  'html-840','html-880','css-811','js-810','js-820'
]) as units(unit);
set local "request.jwt.claims" = '{"sub":"d5700000-0000-4000-8000-000000000002","role":"authenticated"}';
insert into public.user_learning_completions(node_id) values ('js-830'),('html-800');
set local "request.jwt.claims" = '{"sub":"d5700000-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok($$select public.finish_experiment_learning()$$,'PT409',null,
  'duplicates, old units and other accounts cannot supply a missing required unit');
select public.complete_experiment_unit('js-830');
select public.save_experiment_diagnosis('no','confident','roles_correct');
select throws_ok($$select public.finish_experiment_learning()$$,'PT409',null,
  'current lack of programming experience cancels the original skip');
select public.save_experiment_diagnosis('yes','low','roles_correct');
select throws_ok($$select public.finish_experiment_learning()$$,'PT409',null,
  'low confidence requires the introductory unit');
select public.save_experiment_diagnosis('yes','partial','roles_swap_css_js');
select throws_ok($$select public.finish_experiment_learning()$$,'PT409',null,
  'an incorrect answer requires the introductory unit');
select public.save_experiment_diagnosis('yes','partial','roles_correct');
select is(public.finish_experiment_learning()->>'version','follow-up/3',
  'all seven non-skipped units and a qualifying current diagnosis unlock issuance');
select ok(not (public.get_experiment_progress()->'completed_node_ids' ? 'html-810'),
  'the gate never imports personal completions into research');
select is(public.finish_experiment_learning(),public.get_experiment_survey(),
  'retrying returns the existing ticket');

set local "request.jwt.claims" = '{"sub":"d5700000-0000-4000-8000-000000000003","role":"authenticated"}';
select public.save_experiment_diagnosis('yes','confident','roles_correct');
select public.complete_experiment_unit(unit) from unnest(array[
  'html-810','html-840','html-880','css-811','js-810','js-820','js-830'
]) as units(unit);
select throws_ok($$select public.finish_experiment_learning()$$,'PT409',null,
  'the legacy diagnosis endpoint cannot replace the current consent assessment');
select public.answer_initial_assessment((public.get_experiment_progress()->>'metrics_scope')::uuid,
  'no','none','roles_unknown');
select throws_ok($$select public.finish_experiment_learning()$$,'PT409',null,
  'a beginner still needs the first unit');
select public.complete_experiment_unit('html-800');
select is(public.finish_experiment_learning()->>'version','follow-up/3',
  'all eight completed units unlock the survey without any assumptions');
select * from finish();
rollback;
