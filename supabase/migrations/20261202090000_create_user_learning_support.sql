create table public.user_practice_reviews (
  user_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  node_id text not null check (node_id in (
    'html-000', 'html-010', 'html-020', 'html-021', 'html-022', 'html-031',
    'html-040', 'css-000', 'css-010', 'css-011', 'css-020', 'css-060'
  )),
  error_ids text[] not null check (
    array_position(error_ids, null) is null
    and cardinality(error_ids) <= 6
    and error_ids <@ array[
      'E_HTML_MISSING_CLOSING_TAG', 'E_HTML_INVALID_NESTING',
      'E_HTML_MISSING_REQUIRED_ATTR', 'E_HTML_HEADING_STRUCTURE',
      'E_CSS_SYNTAX_MISSING_SEMICOLON', 'E_HTML_CSS_ROLE_CONFUSION'
    ]
  ),
  primary key (user_id, node_id)
);

create table public.user_learning_reflections (
  user_id uuid not null default auth.uid(),
  node_id text not null,
  goal_attainment text check (goal_attainment in ('achieved', 'with_help', 'needs_practice')),
  difficulty text not null check (char_length(difficulty) <= 500),
  next_action text not null check (char_length(next_action) <= 500),
  updated_at timestamptz not null default now(),
  primary key (user_id, node_id),
  foreign key (user_id, node_id)
    references public.user_learning_completions (user_id, node_id) on delete cascade
);

alter table public.user_practice_reviews enable row level security;
alter table public.user_learning_reflections enable row level security;

revoke all on public.user_practice_reviews, public.user_learning_reflections
  from public, anon, authenticated;
grant select on public.user_practice_reviews, public.user_learning_reflections to authenticated;
grant insert (node_id, error_ids), update (error_ids)
  on public.user_practice_reviews to authenticated;
grant insert (node_id, goal_attainment, difficulty, next_action),
  update (goal_attainment, difficulty, next_action, updated_at)
  on public.user_learning_reflections to authenticated;

create policy access_own_practice_review on public.user_practice_reviews
  for all to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy access_own_learning_reflection on public.user_learning_reflections
  for all to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create function public.save_practice_review(p_node_id text, p_error_ids text[])
returns void language sql security invoker set search_path = '' as $$
  insert into public.user_practice_reviews (node_id, error_ids)
  values (p_node_id, p_error_ids)
  on conflict (user_id, node_id) do update set error_ids = excluded.error_ids;
$$;

create function public.complete_unit_with_reflection(
  p_node_id text, p_goal_attainment text, p_difficulty text, p_next_action text
)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.user_learning_completions (node_id) values (p_node_id)
  on conflict (user_id, node_id) do nothing;

  if p_goal_attainment is not null or p_difficulty <> '' or p_next_action <> '' then
    insert into public.user_learning_reflections (node_id, goal_attainment, difficulty, next_action)
    values (p_node_id, p_goal_attainment, p_difficulty, p_next_action)
    on conflict (user_id, node_id) do update set
      goal_attainment = excluded.goal_attainment,
      difficulty = excluded.difficulty,
      next_action = excluded.next_action,
      updated_at = now();
  end if;
end;
$$;

revoke execute on function public.save_practice_review(text, text[]),
  public.complete_unit_with_reflection(text, text, text, text) from public, anon, authenticated;
grant execute on function public.save_practice_review(text, text[]),
  public.complete_unit_with_reflection(text, text, text, text) to authenticated;
