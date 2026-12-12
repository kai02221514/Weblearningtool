export function createPracticePreviewDocument(code: string, enableScripts = false): string {
  const scripts = enableScripts ? "'unsafe-inline'" : "'none'"
  const policy = `default-src 'none'; script-src ${scripts}; style-src 'unsafe-inline'; img-src data:; form-action 'none'; base-uri about:`
  const content = code.replace(/^\s*<!doctype\s+html\s*>/i, '')

  // Set the policy before learner markup and resolve fragment links inside the preview.
  return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"><meta name="referrer" content="no-referrer"><base href="about:srcdoc">${content}`
}

export function createPracticeRuntimePreviewDocument(code: string, channel: string): string {
  const channelLiteral = JSON.stringify(channel).replaceAll('<', '\\u003c')
  const reporter = `<script>addEventListener('error', event => {
    if (!event.message) return;
    const name = ['TypeError', 'ReferenceError', 'SyntaxError'].includes(event.error?.name)
      ? event.error.name : 'Error';
    parent.postMessage({
      type: 'practice-preview-error',
      channel: ${channelLiteral},
      name,
      missingValue: name === 'TypeError' && /null|undefined/i.test(event.message),
      line: Math.max(0, event.lineno - 1),
      column: Math.max(0, event.colno)
    }, '*');
  });</script>`.replace(/\n\s*/g, ' ')
  // Preserve the user's line and column numbers, including when a doctype is present.
  const source = code.replace(/^\s*<!doctype\s+html\s*>/i, match => match.replace(/[^\r\n]/g, ' '))
  return createPracticePreviewDocument(reporter + '\n' + source, true)
}
