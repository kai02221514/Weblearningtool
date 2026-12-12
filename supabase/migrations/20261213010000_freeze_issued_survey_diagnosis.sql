-- Issuing the survey ends research learning, even before the answers are submitted.
-- The personal diagnosis in public.user_diagnoses remains independently editable.
create or replace function experiment_private.save_diagnosis(
  p_programming_experience text, p_rule_confidence text, p_knowledge_concept text
)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  -- Use the same participant lock as finish_survey_learning, then check issuance
  -- in a separate statement so a concurrent finish is visible after waiting.
  participant_id uuid := experiment_private.lock_survey_participant();
begin
  if exists (select 1 from experiment_private.post_learning_surveys where user_id = participant_id) then
    raise exception using errcode = 'PT409', message = 'Learning has ended';
  end if;

  insert into experiment_private.diagnoses (
    user_id, programming_experience, rule_confidence, knowledge_concept
  ) values (
    participant_id, p_programming_experience, p_rule_confidence, p_knowledge_concept
  )
  on conflict (user_id) do update set
    programming_experience = excluded.programming_experience,
    rule_confidence = excluded.rule_confidence,
    knowledge_concept = excluded.knowledge_concept;
end;
$$;

-- Clients with the survey UI disabled also need to know whether to stop syncing.
create or replace function experiment_private.read_progress()
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  participant_id uuid := experiment_private.require_active_participant();
  issued boolean := exists (
    select 1 from experiment_private.post_learning_surveys where user_id = participant_id
  );
begin
  return jsonb_build_object(
    'diagnosis', (select jsonb_build_object(
      'programming_experience', programming_experience,
      'rule_confidence', rule_confidence,
      'knowledge_concept', knowledge_concept
    ) from experiment_private.diagnoses where user_id = participant_id),
    'survey_issued', issued,
    'survey_stage_tracking', not issued
      and coalesce(experiment_private.survey_version_for(participant_id) = 'follow-up/2', false),
    'completed_node_ids', coalesce((select jsonb_agg(node_id order by node_id)
      from experiment_private.completions where user_id = participant_id), '[]'::jsonb)
  );
end;
$$;
