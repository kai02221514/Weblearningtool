import { useId, useState } from 'react'
import type { LearningMaterialExample } from '../features/material/types'
import { createPracticePreviewDocument } from '../features/practice/previewDocument'
import { MaterialText } from './MaterialText'
import { Button } from './ui/button'

export function LearningExample({ example }: { example: LearningMaterialExample }) {
  const titleId = useId()
  const [revision, setRevision] = useState(0)
  const sources = [
    ['HTML', example.html],
    ['CSS', example.css],
    ['JavaScript', example.javascript],
  ] as const
  const hasForm = /<form[\s>]/i.test(example.html)
  const sandbox = [example.javascript ? 'allow-scripts' : '', hasForm ? 'allow-forms' : ''].filter(Boolean).join(' ')
  const html = example.html.replace(/^\s*<!doctype\s+html\s*>/i, '')
  const document = createPracticePreviewDocument(
    html + (example.css ? `\n<style>${example.css}</style>` : '')
      + (example.javascript ? `\n<script>${example.javascript}</script>` : ''),
    Boolean(example.javascript),
  )
  const code = (
    <div className="material-example-source">
      {sources.map(([language, source]) => source && (
        <div key={language} className="material-example-code">
          <p>{language}</p>
          <pre tabIndex={0} aria-label={language + ' のコード'}><code>{source}</code></pre>
        </div>
      ))}
    </div>
  )

  return (
    <figure className="material-example" aria-labelledby={titleId}>
      <figcaption className="material-example-title" id={titleId}>{example.title}</figcaption>
      <div className="material-example-grid">
        {example.javascript ? (
          <details className="material-details">
            <summary>{example.css ? 'HTML・CSS・JavaScript' : 'HTMLとJavaScript'}のコードを読む</summary>
            {code}
          </details>
        ) : code}
        <div className="material-example-output">
          <div className="material-example-output-header">
            <span>表示・動作</span>
            {(hasForm || example.javascript) && (
              <Button type="button" variant="outline" size="sm" onClick={() => setRevision(current => current + 1)}>
                リセット
              </Button>
            )}
          </div>
          <iframe
            key={revision}
            title={example.title + ' のプレビュー'}
            sandbox={sandbox}
            referrerPolicy="no-referrer"
            srcDoc={document}
          />
        </div>
      </div>
      <p className="material-example-observation"><MaterialText>{example.observe}</MaterialText></p>
    </figure>
  )
}
