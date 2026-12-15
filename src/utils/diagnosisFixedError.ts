export class DiagnosisFixedError extends Error {
  constructor() {
    super('初回診断はすでに保存されています。ログインし直して、保存済みの回答で学習を続けてください。')
    this.name = 'DiagnosisFixedError'
  }
}
