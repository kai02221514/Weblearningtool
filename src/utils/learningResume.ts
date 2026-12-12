const stages = ['learning', 'quiz', 'practice', 'reflection'] as const

export type LearningResumeStage = (typeof stages)[number]

export interface LearningCheckpoint {
  nodeId: string
  stage: LearningResumeStage
}

interface ResumeScope {
  userId: string
  catalogVersion: string
  personalContinuation: boolean
}

function storageKey({ userId, catalogVersion, personalContinuation }: ResumeScope): string {
  return 'weblearningtool:resume/1:' + JSON.stringify([userId, catalogVersion, personalContinuation])
}

export function readLearningCheckpoint(scope: ResumeScope): LearningCheckpoint | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(storageKey(scope)) ?? 'null')
    if (!value || typeof value !== 'object' || !('nodeId' in value) || typeof value.nodeId !== 'string'
      || !('stage' in value)) return null
    const stage = stages.find(item => item === value.stage)
    return stage ? { nodeId: value.nodeId, stage } : null
  } catch {
    return null
  }
}

export function writeLearningCheckpoint(scope: ResumeScope, checkpoint: LearningCheckpoint): void {
  try {
    localStorage.setItem(storageKey(scope), JSON.stringify(checkpoint))
  } catch {
    // The current session can continue when local browser storage is unavailable.
  }
}

export function removeLearningCheckpoint(scope: ResumeScope, nodeId?: string): void {
  try {
    if (nodeId === undefined || readLearningCheckpoint(scope)?.nodeId === nodeId) {
      localStorage.removeItem(storageKey(scope))
    }
  } catch {
    // A disabled browser store does not block learning.
  }
}
