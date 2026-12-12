-- Older clients allowed any nonempty version with the original four values.
-- Leave existing rows untouched, even if a legacy writer supplied the v2 label.
-- NOT VALID still checks every insert and update. The reader requires a matching
-- answer and version before using a saved diagnosis.
alter table public.user_diagnoses
  drop constraint user_diagnoses_knowledge_concept_check,
  add constraint user_diagnoses_knowledge_concept_check check (
    (diagnosis_version = 'diagnosis-k/v2' and knowledge_concept in (
      'roles_correct', 'roles_swap_html_css', 'roles_swap_css_js', 'roles_unknown'
    ))
    or (diagnosis_version <> 'diagnosis-k/v2' and knowledge_concept in (
      'visual_only', 'unknown', 'somewhat', 'structure_style'
    ))
  ) not valid;

-- The study RPC retains three answers. The two vocabularies are disjoint,
-- so version resolution needs neither a fourth field nor a change to the
-- participant lock and issuance guard in save_diagnosis.
alter table experiment_private.diagnoses
  drop constraint diagnoses_knowledge_concept_check,
  add constraint diagnoses_knowledge_concept_check check (knowledge_concept in (
    'visual_only', 'unknown', 'somewhat', 'structure_style',
    'roles_correct', 'roles_swap_html_css', 'roles_swap_css_js', 'roles_unknown'
  ));
