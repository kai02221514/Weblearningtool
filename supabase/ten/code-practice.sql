-- TEN-06. Only for a provisioned ten-chapter database. Run before switching clients.
-- Keep v1 visits and issued survey references intact. No new metrics or error IDs.
begin;
set local lock_timeout = '3s';

do $guard$
begin
  if public.experiment_catalog_version() is distinct from 'experiment-ten/v1'
    or (select version from experiment_private.survey_versions where active) is distinct from 'follow-up/5'
    -- Local CLI uses the Git migration timestamp. The hosted D-067 switch
    -- has its own timestamp and name. Reject unknown or later migrations.
    or not coalesce((
      select version = '20261213211000'
        or (version = '20261215061845' and name = 'activate_ten_chapters_d067')
      from supabase_migrations.schema_migrations order by version desc limit 1
    ), false)
    or to_regprocedure('experiment_private.survey_payload(uuid)') is null then
    raise exception using errcode='55000', message='Expected the ten-chapter database with route survey';
  end if;
end;
$guard$;

alter table experiment_private.survey_visits
  drop constraint ten_visit_versions,
  add constraint ten_visit_versions check (
    (material_version = 'experiment-lessons/ten-v1'
      or (node_id in ('css-912', 'js-940') and material_version = 'experiment-lessons/ten-v2'))
    and question_set_version = 'quiz-' || node_id || '/v1.0'
  );

-- Preserve the route survey payload and identify the format from the anchored
-- visit, not the newest visit or the application currently displaying the form.
create or replace function experiment_private.survey_payload(p_participant_id uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'id', s.id, 'version', s.version, 'answers', s.answers, 'scale', v.scale,
    'recommendation_node_id', s.node_id, 'error_code', e.error_code,
    'questions', (
      select jsonb_agg(q.value || jsonb_build_object('available', s.eligibility->(q.value->>'id'))
        || case when visit.id is null then '{}'::jsonb
          when visit.node_id in ('css-912', 'js-940') and q.value->>'id' in ('practice_difficulty_css', 'practice_difficulty_js')
            then jsonb_build_object('reference_node_id', visit.node_id, 'reference_material_version', visit.material_version)
          else jsonb_build_object('reference_node_id', visit.node_id) end order by q.ordinality)
      from jsonb_array_elements(v.questions) with ordinality as q
      left join experiment_private.survey_question_visits anchor
        on anchor.user_id = s.user_id and anchor.question_id = q.value->>'id'
      left join experiment_private.survey_visits visit
        on (visit.user_id, visit.id) = (anchor.user_id, anchor.visit_id)
    )
  ) || case when s.version='follow-up/5' then
    jsonb_build_object('initial_node_id',s.initial_node_id,'sequence_node_ids',(
      select coalesce(jsonb_agg(vv.node_id order by r.pos),'[]'::jsonb)
      from unnest(s.first_visit_ids) with ordinality as r(id,pos)
      join experiment_private.survey_visits vv on vv.user_id=s.user_id and vv.id=r.id))
    else '{}'::jsonb end
    || case when s.version in ('follow-up/4','follow-up/5') and e.id is not null then
    jsonb_build_object('error_origin',e.origin,'error_node_id',ev.node_id) else '{}'::jsonb end
    || case when s.metrics_scope=p.metrics_scope then
    jsonb_build_object('feedback_enabled',true,'feedback',s.feedback) else '{}'::jsonb end
  from experiment_private.post_learning_surveys s
  join experiment_private.participants p using(user_id)
  join experiment_private.survey_versions v using (version)
  left join experiment_private.survey_errors e
    on (e.user_id, e.id) = (s.user_id, s.error_id) and
      (e.origin='natural' or (s.version in ('follow-up/4','follow-up/5') and e.origin='seeded'))
  left join experiment_private.survey_visits ev on (ev.user_id,ev.id) = (e.user_id,e.visit_id)
  where s.user_id = p_participant_id;
$$;

-- Keep the original no-argument RPC for previous clients. A new client sends
-- the required lesson version so an unpatched project rejects it before login.
create or replace function public.experiment_catalog_version(p_material_version text) returns text
language sql immutable security invoker set search_path = '' as $$
  select public.experiment_catalog_version() where p_material_version = 'experiment-lessons/ten-v2';
$$;
revoke all on function public.experiment_catalog_version(text) from public, anon, authenticated, service_role;
grant execute on function public.experiment_catalog_version(text) to anon, authenticated;
notify pgrst, 'reload schema';
commit;
