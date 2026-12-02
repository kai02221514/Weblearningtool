begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-4111-8111-111111111111', 'support-a@example.invalid', '{"display_name":"Synthetic A"}'),
  ('22222222-2222-4222-8222-222222222222', 'support-b@example.invalid', '{"display_name":"Synthetic B"}');

select ok(
  not has_table_privilege('anon', 'public.user_learning_reflections', 'SELECT')
  and not has_function_privilege('anon', 'public.save_practice_review(text,text[])', 'EXECUTE')
  and not has_function_privilege('anon', 'public.complete_unit_with_reflection(text,text,text,text)', 'EXECUTE'),
  'anonymous users cannot read or save records'
);

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}';
select lives_ok(
  $$select public.save_practice_review('html-021', array['E_HTML_INVALID_NESTING', 'E_HTML_CSS_ROLE_CONFUSION'])$$,
  'save a practice result before completing the unit'
);
select is(
  (select error_ids from public.user_practice_reviews where node_id = 'html-021'),
  array['E_HTML_INVALID_NESTING', 'E_HTML_CSS_ROLE_CONFUSION'], 'read the saved rule and knowledge IDs'
);
select throws_ok(
  $$select public.save_practice_review('html-021', array['unsupported'])$$,
  '23514', null, 'reject unknown error IDs'
);
select lives_ok(
  $$select public.save_practice_review('html-021', '{}')$$,
  'a corrected check replaces old errors'
);
select is((select error_ids from public.user_practice_reviews), array[]::text[], 'latest check only');
select lives_ok(
  $$select public.complete_unit_with_reflection('html-021', 'with_help', 'タグの順序', '字下げを確認する')$$,
  'completion and reflection are saved together'
);
select lives_ok(
  $$select public.complete_unit_with_reflection('html-021', 'achieved', '修正済み', '次は復習')$$,
  'retry or update the same reflection'
);
select is((select next_action from public.user_learning_reflections), '次は復習', 'latest reflection only');
select throws_ok(
  $$select public.complete_unit_with_reflection('html-020', 'unknown', '試行', '復習')$$,
  '23514', null, 'reject invalid attainment'
);
select is((select count(*) from public.user_learning_completions), 1::bigint, 'invalid reflection leaves no completion');

set local "request.jwt.claims" = '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}';
select is((select count(*) from public.user_practice_reviews) + (select count(*) from public.user_learning_reflections),
  0::bigint, 'another account cannot read records');
select throws_ok(
  $$insert into public.user_practice_reviews (user_id, node_id, error_ids)
    values ('11111111-1111-4111-8111-111111111111', 'html-000', '{}')$$,
  '42501', null, 'another account cannot provide the owner ID'
);

reset role;
delete from auth.users where id = '11111111-1111-4111-8111-111111111111';
select is((select count(*) from public.user_practice_reviews) + (select count(*) from public.user_learning_reflections),
  0::bigint, 'account deletion cascades to both records');
select * from finish();
rollback;
