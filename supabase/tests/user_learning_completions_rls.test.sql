begin;

create extension if not exists pgtap with schema extensions;
select plan(11);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.user_learning_completions'::regclass),
  'completion rows have RLS'
);
select ok(
  not has_table_privilege('anon', 'public.user_learning_completions', 'SELECT')
  and not has_column_privilege('anon', 'public.user_learning_completions', 'node_id', 'INSERT'),
  'anonymous users cannot read or write completions'
);
select ok(
  not has_column_privilege('authenticated', 'public.user_learning_completions', 'user_id', 'INSERT')
  and not has_table_privilege('authenticated', 'public.user_learning_completions', 'UPDATE,DELETE'),
  'authenticated users cannot supply an owner, edit, or delete completions'
);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-4111-8111-111111111111', 'completion-a@example.invalid', '{"display_name":"Synthetic A"}'),
  ('22222222-2222-4222-8222-222222222222', 'completion-b@example.invalid', '{"display_name":"Synthetic B"}');

set local role authenticated;
set local "request.jwt.claims" = '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}';

select lives_ok(
  $$insert into public.user_learning_completions (node_id) values ('html-000')$$,
  'user A can record an MVP node as complete'
);
select lives_ok(
  $$insert into public.user_learning_completions (node_id) values ('html-000') on conflict do nothing$$,
  'retrying the same completion succeeds'
);
select results_eq(
  $$select node_id from public.user_learning_completions$$,
  array['html-000'::text],
  'user A retrieves just one completion after a retry'
);
select throws_ok(
  $$insert into public.user_learning_completions (node_id) values ('html-999')$$,
  '23514', null, 'non-MVP node identifiers are rejected'
);

set local "request.jwt.claims" = '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}';
select is((select count(*) from public.user_learning_completions), 0::bigint, 'user B cannot read user A completions');
select throws_ok(
  $$insert into public.user_learning_completions (user_id, node_id)
    values ('11111111-1111-4111-8111-111111111111', 'html-010')$$,
  '42501', null, 'user B cannot record a completion as user A'
);
select lives_ok(
  $$insert into public.user_learning_completions (node_id) values ('html-000')$$,
  'another account can complete the same node'
);

reset role;
delete from auth.users where id = '11111111-1111-4111-8111-111111111111';
select is(
  (select count(*) from public.user_learning_completions where user_id = '11111111-1111-4111-8111-111111111111'),
  0::bigint,
  'deleting the account removes its completions'
);

select * from finish();
rollback;
