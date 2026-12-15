const analysisV1Columns = {
  participants: ['participant_id'],
  displays: ['participant_id', 'display_id', 'route_version', 'catalog_version', 'data_version'],
  candidates: ['participant_id', 'display_id', 'node_id', 'position', 'startable', 'reason_codes'],
  visits: ['participant_id', 'visit_id', 'node_id', 'entry', 'display_id', 'completed'],
  errors: ['participant_id', 'error_id', 'visit_id', 'error_code', 'origin', 'explanation_shown', 'review_shown'],
  surveys: ['participant_id', 'survey_id', 'survey_version', 'display_id', 'node_id', 'visit_id', 'error_id', 'submitted'],
  questions: ['survey_version', 'question_id', 'position', 'question_text', 'target', 'scale'],
  answers: ['participant_id', 'survey_id', 'survey_version', 'question_id', 'state', 'score'],
  manifest: ['schema_version', 'exported_at'],
}

const analysisV2Columns = {
  ...analysisV1Columns,
  displays: [...analysisV1Columns.displays, 'display_sequence'],
  visits: [...analysisV1Columns.visits, 'visit_sequence'],
  visit_stages: ['participant_id', 'visit_id', 'stage'],
  questions: [...analysisV1Columns.questions, 'section'],
  answers: [...analysisV1Columns.answers, 'reference_visit_id'],
}

const analysisV3Columns = {
  ...analysisV2Columns,
  visits: [...analysisV2Columns.visits, 'material_version', 'question_set_version'],
}

const analysisV4Columns = {
  ...analysisV3Columns,
  route_references: ['participant_id', 'survey_id', 'question_id', 'position', 'node_id', 'display_id', 'visit_id'],
}

const analysisV5Columns = {
  ...analysisV4Columns,
  visits: [...analysisV4Columns.visits, 'list_display_id', 'recommendation_influence'],
}

export const csvExports = {
  'export-metrics': {
    rpc: 'export_learning_metrics',
    versions: {
      'metrics/1': {
        diagnoses: ['participant_id', 'programming_experience', 'rule_confidence', 'knowledge_concept'],
        events: ['participant_id', 'event_sequence', 'visit_id', 'node_id', 'kind', 'occurrence',
          'score', 'max_score', 'pass_score', 'passed', 'checks', 'action', 'target'],
        activity: ['participant_id', 'visit_id', 'node_id', 'session_id', 'measurement_version', 'seconds'],
        comments: ['participant_id', 'survey_id', 'feedback'],
        manifest: analysisV1Columns.manifest,
      },
    },
  },
  export: {
    rpc: 'export_experiment_analysis',
    versions: {
      'analysis/1': analysisV1Columns, 'analysis/2': analysisV2Columns, 'analysis/3': analysisV3Columns,
      'analysis/4': analysisV4Columns, 'analysis/5': analysisV5Columns,
    },
  },
  'export-reflections': {
    rpc: 'export_experiment_reflections',
    versions: {
      'reflections/1': {
        reflections: ['participant_id', 'node_id', 'version', 'concept_ids', 'note'],
        manifest: analysisV1Columns.manifest,
      },
    },
  },
}
