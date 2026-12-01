create table public.user_learning_completions (
  user_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  node_id text not null check (node_id in (
    'html-000', 'html-010', 'html-020', 'html-021', 'html-022', 'html-031',
    'html-040', 'css-000', 'css-010', 'css-011', 'css-020', 'css-060'
  )),
  primary key (user_id, node_id)
);

alter table public.user_learning_completions enable row level security;

revoke all on public.user_learning_completions from public, anon, authenticated;
grant select on public.user_learning_completions to authenticated;
grant insert (node_id) on public.user_learning_completions to authenticated;

create policy read_own_completions on public.user_learning_completions
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy insert_own_completions on public.user_learning_completions
  for insert to authenticated
  with check ((select auth.uid()) = user_id);
