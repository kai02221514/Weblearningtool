-- D-055, D-057, D-059: enforce the learner's completion check on first
-- issuance only. finish_survey_learning already holds the participant lock.
create function experiment_private.require_revised_survey_completion()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  skip_intro boolean;
begin
  -- Require an explicit assessment in this consent period, but use the
  -- current diagnosis for the skip (the learner may have retaken it).
  select d.programming_experience = 'yes'
      and d.rule_confidence in ('partial', 'confident')
      and d.knowledge_concept = 'roles_correct'
    into skip_intro
    from experiment_private.participants p
    join experiment_private.initial_assessments a on a.user_id = p.user_id and a.scope = p.metrics_scope
    join experiment_private.diagnoses d on d.user_id = p.user_id
    where p.user_id = new.user_id and p.consent_version = 'follow-up-consent/4'
      and p.consented_at is not null and p.withdrawn_at is null;

  -- As in the dashboard, the learner's own completions and the research
  -- copy can overlap. Check each required ID without copying personal data.
  if not found or exists (
    select 1 from unnest(array[
      'html-800','html-810','html-840','html-880','css-811','js-810','js-820','js-830'
    ]) as required(node_id)
    where not (required.node_id = 'html-800' and skip_intro)
      and not exists (select 1 from experiment_private.completions c
        where c.user_id = new.user_id and c.node_id = required.node_id)
      and not exists (select 1 from public.user_learning_completions c
        where c.user_id = new.user_id and c.node_id = required.node_id)
  ) then
    raise exception using errcode = 'PT409', message = 'Required learning is incomplete';
  end if;
  return new;
end;
$$;

revoke all on function experiment_private.require_revised_survey_completion()
  from public, anon, authenticated, service_role;

create trigger require_revised_survey_completion
  before insert on experiment_private.post_learning_surveys
  for each row when (new.version = 'follow-up/3')
  execute function experiment_private.require_revised_survey_completion();
