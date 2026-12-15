-- D-073. Apply only to the ten-chapter deployment after app-survey.sql.
-- No backfill. Earlier research snapshots and current answers can differ.
begin;
set local lock_timeout = '3s';

do $guard$
begin
  if public.experiment_catalog_version('experiment-lessons/ten-v2') is distinct from 'experiment-ten/v1'
    or not exists (select from experiment_private.survey_versions
      where active and version = 'follow-up/6' and required_consent_version = 'follow-up-consent/7')
    or to_regprocedure('experiment_private.ten_intro_quiz_failed(uuid)') is null then
    raise exception using errcode = '55000', message = 'Expected the ten-chapter app survey database';
  end if;
end;
$guard$;

-- Both write paths use INSERT ... ON CONFLICT DO UPDATE. Protect the row
-- selected by PostgreSQL under the update lock, including direct personal
-- updates. A retry must still return a row to the Edge upsert. This trigger
-- runs after set_user_diagnosis_timestamps and restores both original dates.
create function experiment_private.freeze_ten_diagnosis() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if (to_jsonb(new) - 'completed_at' - 'updated_at')
    is distinct from (to_jsonb(old) - 'completed_at' - 'updated_at') then
    raise exception using errcode = 'PT409', message = 'Diagnosis is already fixed';
  end if;
  return old;
end;
$$;
revoke all on function experiment_private.freeze_ten_diagnosis() from public, anon, authenticated, service_role;

-- A legacy row can even have the v2 label with a v1 concept. Only a valid
-- three-answer v2 diagnosis is final. The other fields already have CHECKs.
create trigger ten_freeze_personal_diagnosis before update on public.user_diagnoses
for each row when (old.diagnosis_version = 'diagnosis-k/v2'
  and old.knowledge_concept in ('roles_correct','roles_swap_html_css','roles_swap_css_js','roles_unknown'))
execute function experiment_private.freeze_ten_diagnosis();

create trigger ten_freeze_research_diagnosis before update on experiment_private.diagnoses
for each row when (old.knowledge_concept in ('roles_correct','roles_swap_html_css','roles_swap_css_js','roles_unknown'))
execute function experiment_private.freeze_ten_diagnosis();

-- Either request can arrive first. Serialize first writes with the existing
-- participant lock and check the other current copy after RLS has authorized
-- the write. Do not copy answers or compare against initial_assessments.
create function experiment_private.check_ten_diagnosis_pair() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old is not distinct from new then
    return null;
  end if;
  perform from experiment_private.participants
    where user_id = new.user_id and consented_at is not null and withdrawn_at is null
    for update;
  if found and exists (
    select from public.user_diagnoses d join experiment_private.diagnoses s using (user_id)
    where d.user_id = new.user_id and d.diagnosis_version = 'diagnosis-k/v2'
      and d.knowledge_concept in ('roles_correct','roles_swap_html_css','roles_swap_css_js','roles_unknown')
      and s.knowledge_concept in ('roles_correct','roles_swap_html_css','roles_swap_css_js','roles_unknown')
      and (d.programming_experience,d.rule_confidence,d.knowledge_concept)
        is distinct from (s.programming_experience,s.rule_confidence,s.knowledge_concept)
  ) then
    raise exception using errcode = 'PT409', message = 'Diagnosis is already fixed';
  end if;
  return null;
end;
$$;
revoke all on function experiment_private.check_ten_diagnosis_pair() from public, anon, authenticated, service_role;

create trigger ten_match_personal_diagnosis after insert or update on public.user_diagnoses
for each row execute function experiment_private.check_ten_diagnosis_pair();
create trigger ten_match_research_diagnosis after insert or update on experiment_private.diagnoses
for each row execute function experiment_private.check_ten_diagnosis_pair();
commit;
