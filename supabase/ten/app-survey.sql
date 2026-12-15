-- TEN-10. Apply only to the ten-chapter stack after code-practice and
-- participant-signup. Change enrollment and issuance in the same transaction.
begin;
set local lock_timeout = '3s';

do $guard$
begin
  lock table experiment_private.survey_versions in share row exclusive mode;
  if public.experiment_catalog_version('experiment-lessons/ten-v2') is distinct from 'experiment-ten/v1'
    or not exists (select from experiment_private.survey_versions
      where active and version = 'follow-up/5' and required_consent_version = 'follow-up-consent/6'
        and jsonb_array_length(questions) = 19)
    or not exists (select from pg_trigger where tgrelid = 'auth.users'::regclass
      and tgname = 'require_ten_signup_notice' and tgenabled in ('O','A')
      and tgfoid = 'experiment_private.require_ten_signup_notice()'::regprocedure)
    or not exists (select from pg_trigger where tgrelid = 'auth.users'::regclass
      and tgname = 'capture_signup_consent' and tgenabled in ('O','A')
      and tgfoid = 'experiment_private.capture_signup_consent()'::regprocedure) then
    raise exception using errcode = '55000', message = 'Expected the ten-chapter prior-consent setup';
  end if;
end;
$guard$;

-- The approved order is fixed even when individual items are not applicable.
-- Reuse the two immutable five-point scales, not the old visit anchors.
with items as (
  select value as item, position
  from jsonb_array_elements('[
    {"id":"app_usability","target":"learning_started","section":"アプリ全体の使いやすさ",
     "text":"全体を通して、このアプリで学習を進めやすかった。"},
    {"id":"initial_recommendation_fit","target":"initial_recommendation","section":"学習のおすすめ・学習順序について",
     "text":"初回診断の結果をもとに提案された学習の開始位置は、自分の知識や経験に合っていた。"},
    {"id":"next_clarity","target":"recommendation","section":"学習のおすすめ・学習順序について",
     "text":"アプリのおすすめを見ることで、次に何を学べばよいかが分かりやすかった。"},
    {"id":"reason_understanding","target":"reason","section":"学習のおすすめ・学習順序について",
     "text":"なぜその学習内容がおすすめされているのか、理解できた。"},
    {"id":"recommendation_acceptance","target":"recommendation","section":"学習のおすすめ・学習順序について",
     "text":"自分の学習状況を踏まえると、おすすめされた学習内容に納得できた。"},
    {"id":"reason_acceptance","target":"reason","section":"学習のおすすめ・学習順序について",
     "text":"アプリに表示されたおすすめの理由に納得できた。"},
    {"id":"timing_fit","target":"completed_recommendation","section":"学習のおすすめ・学習順序について",
     "text":"おすすめに沿って学習したとき、それぞれの内容に取り組むタイミングは自分の理解度に合っていた。"},
    {"id":"learning_sequence_fit","target":"first_visits","section":"学習のおすすめ・学習順序について",
     "text":"実際に学習を進めた順番は、全体を通して自分の理解の進み方に合っていた。"},
    {"id":"material_difficulty_html","target":"material_html","section":"教材の難しさについて",
     "text":"HTMLの教材全体の難しさを、どのように感じましたか。"},
    {"id":"material_difficulty_css","target":"material_css","section":"教材の難しさについて",
     "text":"CSSの教材全体の難しさを、どのように感じましたか。"},
    {"id":"material_difficulty_js","target":"material_js","section":"教材の難しさについて",
     "text":"JavaScriptの教材全体の難しさを、どのように感じましたか。"},
    {"id":"practice_difficulty_html","target":"practice_html","section":"実践課題の難しさについて",
     "text":"HTMLの実践課題全体の難しさを、どのように感じましたか。"},
    {"id":"practice_difficulty_css","target":"practice_css","section":"実践課題の難しさについて",
     "text":"CSSの実践課題全体の難しさを、どのように感じましたか。"},
    {"id":"practice_difficulty_js","target":"practice_js","section":"実践課題の難しさについて",
     "text":"JavaScriptの実践課題全体の難しさを、どのように感じましたか。"},
    {"id":"error_explanation","target":"explanation","section":"エラーが発生したときの支援について",
     "text":"アプリに表示されたエラーの説明は、エラーの原因を理解するのに役立った。"},
    {"id":"review_guidance","target":"review","section":"エラーが発生したときの支援について",
     "text":"エラーが発生したときの復習案内は、どこを見直せばよいかを把握するのに役立った。"},
    {"id":"reflection_understanding","target":"reflection","section":"学習の振り返りについて",
     "text":"振り返り機能は、自分がどこまで理解できているかを確かめるのに役立った。"},
    {"id":"reflection_future_practice","target":"reflection","section":"学習の振り返りについて",
     "text":"振り返り機能は、今後練習したいことや、もう一度確認したいことを決めるのに役立った。"},
    {"id":"continuation_intent","target":"learning_started","section":"今後の学習について",
     "text":"今後、同じような内容を学ぶ機会があれば、またこのアプリを使いたい。"},
    {"id":"learning_continuation_intent","target":"learning_started","section":"今後の学習について",
     "text":"今回の学習を終えて、これからもプログラミングの学習を続けたいと思う。"}
  ]'::jsonb) with ordinality as q(value, position)
)
insert into experiment_private.survey_versions(version,active,questions,scale,required_consent_version)
select 'follow-up/6', false, (
  select jsonb_agg(item || case when prior.value ? 'scale'
    then jsonb_build_object('scale',prior.value->'scale') else '{}'::jsonb end order by position)
  from items left join jsonb_array_elements(v.questions) prior on prior.value->>'id' = item->>'id'
), v.scale, 'follow-up-consent/7'
from experiment_private.survey_versions v where v.version = 'follow-up/5';

alter table experiment_private.participants
  drop constraint ten_consent_version,
  add constraint ten_consent_version check (consent_version in ('follow-up-consent/6','follow-up-consent/7'));
alter table experiment_private.post_learning_surveys
  drop constraint ten_form_version,
  add constraint ten_form_version check (version in ('follow-up/5','follow-up/6')),
  add constraint ten_whole_app_references check (version <> 'follow-up/6' or
    (display_id is null and node_id is null and visit_id is null and error_id is null
     and initial_display_id is null and initial_node_id is null and first_visit_ids is null));

-- The active flag controls new enrollment only. Do not upgrade unissued /5 forms.
create or replace function experiment_private.survey_version_for(p_user_id uuid) returns text
language sql stable security invoker set search_path = '' as $$
  select v.version from experiment_private.participants p
  join experiment_private.survey_versions v on v.required_consent_version = p.consent_version
  where p.user_id = p_user_id and p.consented_at is not null and p.withdrawn_at is null
    and p.metrics_scope is not null and v.version in ('follow-up/5','follow-up/6');
$$;

create or replace function experiment_private.survey_tracks_stages(p_user_id uuid) returns boolean
language sql stable security invoker set search_path = '' as $$
  select experiment_private.survey_version_for(p_user_id) is not null;
$$;

create or replace function experiment_private.set_metrics_scope() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.consented_at is null or new.withdrawn_at is not null then
    new.metrics_scope := null;
  elsif tg_op = 'INSERT' or old.consent_version is distinct from new.consent_version
    or old.consented_at is distinct from new.consented_at or old.withdrawn_at is not null then
    new.metrics_scope := gen_random_uuid();
  else
    new.metrics_scope := old.metrics_scope;
  end if;
  return new;
end;
$$;

create or replace function experiment_private.stamp_survey_scope() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  select metrics_scope into new.metrics_scope from experiment_private.participants where user_id = new.user_id;
  return new;
end;
$$;

create or replace function experiment_private.mark_assessed_display() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  select p.metrics_scope into new.assessment_scope
    from experiment_private.participants p
    join experiment_private.initial_assessments a on (a.user_id,a.scope) = (p.user_id,p.metrics_scope)
    where p.user_id = new.user_id and p.withdrawn_at is null;
  return new;
end;
$$;

create trigger require_app_survey_completion before insert on experiment_private.post_learning_surveys
  for each row when (new.version = 'follow-up/6')
  execute function experiment_private.require_revised_survey_completion();

-- Only a new registration on the updated screen may enroll for the app survey.
create or replace function experiment_private.require_ten_signup_notice() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if (new.raw_user_meta_data -> 'signup_research_consent') is distinct from
    '{"version":"follow-up-consent/7","reflections":true,"catalog":"experiment-ten/v1","notice":"ten-prior/v2"}'::jsonb then
    raise exception using errcode = '22023', message = 'Current ten-chapter signup notice required';
  end if;
  new.raw_user_meta_data := new.raw_user_meta_data #- '{signup_research_consent,notice}';
  return new;
end;
$$;

create or replace function experiment_private.capture_signup_consent() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  choice jsonb := new.raw_user_meta_data -> 'signup_research_consent';
  accepted_at timestamptz;
begin
  if new.invited_at is not null or new.is_anonymous or new.is_sso_user
    or nullif(btrim(new.email), '') is null or nullif(new.encrypted_password, '') is null
    or coalesce(new.raw_app_meta_data->>'provider', 'email') <> 'email' then
    raise exception using errcode = '22023', message = 'Email signup required for research consent';
  end if;
  if choice is distinct from
    '{"version":"follow-up-consent/7","reflections":true,"catalog":"experiment-ten/v1"}'::jsonb then
    raise exception using errcode = '22023', message = 'Invalid signup consent';
  end if;

  perform 1 from experiment_private.survey_versions
    where active and version = 'follow-up/6' and required_consent_version = choice->>'version'
    for share;
  if not found then
    raise exception using errcode = '55000', message = 'Research enrollment is unavailable';
  end if;

  accepted_at := clock_timestamp();
  insert into experiment_private.participants (
    user_id, consent_version, consented_at, reflection_consent_version, reflection_consented_at
  ) values (new.id, choice->>'version', accepted_at, 'metacognition-consent/1', accepted_at);
  if not exists (
    select from experiment_private.participants p join experiment_private.research_participant_ids i using (user_id)
    where p.user_id = new.id and p.metrics_scope is not null
  ) then
    raise exception using errcode = '55000', message = 'Incomplete research enrollment';
  end if;
  return new;
end;
$$;

-- Preserve the old issuance logic, but only allow the dispatcher to call it.
alter function experiment_private.finish_survey_learning() rename to finish_route_survey;
revoke all on function experiment_private.finish_route_survey() from public, anon, authenticated, service_role;

create function experiment_private.finish_survey_learning() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  learner uuid := experiment_private.lock_survey_participant();
  form_version text;
begin
  if exists (select from experiment_private.post_learning_surveys where user_id = learner) then
    return experiment_private.survey_payload(learner);
  end if;
  form_version := experiment_private.survey_version_for(learner);
  if form_version = 'follow-up/5' then
    return experiment_private.finish_route_survey();
  elsif form_version is distinct from 'follow-up/6' then
    raise exception using errcode = '42501', message = 'Survey consent required';
  end if;

  -- A single snapshot of the applicable experiences, with no last-visit,
  -- last-recommendation or single-error attribution. Freeze only booleans.
  with visits as (
    select v.*, split_part(v.node_id::text, '-', 1) as lang
    from experiment_private.survey_visits v join experiment_private.participants p using (user_id)
    where v.user_id = learner and v.started_at >= p.consented_at
  ), suggestions as (
    select c.reasons, d.assessment_scope = p.metrics_scope as assessed
    from experiment_private.survey_candidates c
    join experiment_private.survey_displays d on (d.user_id,d.id) = (c.user_id,c.display_id)
    join experiment_private.participants p on p.user_id = c.user_id
    where c.user_id = learner and c.startable and d.displayed_at >= p.consented_at
  ), support as (
    select e.explanation_shown, e.review_shown from experiment_private.survey_errors e
    join visits v on (v.user_id,v.id) = (e.user_id,e.visit_id)
    where e.origin in ('natural','seeded')
  ), experiences(target) as (
    select 'learning_started' where exists (select from visits)
    union all select 'initial_recommendation' where exists (select from suggestions where assessed)
    union all select 'recommendation' where exists (select from suggestions)
    union all select 'reason' where exists (select from suggestions where cardinality(reasons) > 0)
    union all select 'completed_recommendation' where exists (
      select from visits where entry = 'recommendation' and completed_at is not null)
    union all select 'first_visits' where (select count(distinct node_id) from visits) >= 2
    union all select 'material_' || lang from visits
    union all select case when s.stage = 'practice' then 'practice_' || v.lang else 'reflection' end
      from experiment_private.survey_visit_stages s join visits v on (v.user_id,v.id) = (s.user_id,s.visit_id)
      where s.stage in ('practice','reflection')
    union all select 'explanation' where exists (select from support where explanation_shown)
    union all select 'review' where exists (select from support where review_shown)
  )
  insert into experiment_private.post_learning_surveys (user_id,version,eligibility)
    select learner, form_version, jsonb_object_agg(q.id, q.target in (select target from experiences))
    from experiment_private.survey_versions f
    cross join lateral jsonb_to_recordset(f.questions) as q(id text,target text)
    where f.version = form_version;

  return experiment_private.survey_payload(learner);
end;
$$;
revoke all on function experiment_private.finish_survey_learning() from public, anon, authenticated, service_role;
grant execute on function experiment_private.finish_survey_learning() to authenticated;

update experiment_private.survey_versions set active = false where version = 'follow-up/5';
update experiment_private.survey_versions set active = true where version = 'follow-up/6';
commit;
