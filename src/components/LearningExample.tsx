import { useId, useState } from 'react'
import type { LearningMaterialExample } from '../features/material/types'
import { exampleExcerpt } from '../features/material/exampleSources'
import { createPracticePreviewDocument } from '../features/practice/previewDocument'
import { MaterialCode, MaterialText } from './MaterialText'
import { Button } from './ui/button'

const languages = { html: 'HTML', css: 'CSS', javascript: 'JavaScript' } as const

export function StaticHtmlExample({ html, label }: { html: string; label: string }) {
  return (
    <div className="material-example-grid material-static-example">
      <MaterialCode language="HTML" excerpt>{html}</MaterialCode>
      <div className="material-example-output">
        <div className="material-example-output-header">{label}</div>
        <iframe title={label + ' のプレビュー'} sandbox="" referrerPolicy="no-referrer"
          srcDoc={createPracticePreviewDocument(html)} />
      </div>
    </div>
  )
}

export function LearningExample({ example, id, sectionLabel }: {
  example: LearningMaterialExample
  id: string
  sectionLabel: string
}) {
  const titleId = useId()
  const [revision, setRevision] = useState(0)
  const hasForm = /<form[\s>]/i.test(example.html)
  const sandbox = [example.javascript ? 'allow-scripts' : '', hasForm ? 'allow-forms' : ''].filter(Boolean).join(' ')
  const document = createPracticePreviewDocument(
    example.html + (example.css ? `\n<style>${example.css}</style>` : '')
      + (example.javascript ? `\n<script>${example.javascript}</script>` : ''),
    Boolean(example.javascript),
  )
  const { focus } = example
  const excerpt = focus && exampleExcerpt(example, focus)
  const fullSource = (
    <div className="material-example-source">
      {(['html', 'css', 'javascript'] as const).map(language => example[language] && (
        <MaterialCode key={language} language={languages[language]} highlight={focus?.language === language ? excerpt : undefined}>
          {example[language]}
        </MaterialCode>
      ))}
    </div>
  )
  // The opening demonstration is about using the app. Later sections
  // introduce each language with an excerpt from this same working source.
  const previewOnly = !focus && Boolean(example.javascript)
  return (
    <figure id={id} tabIndex={-1} className="material-example" aria-labelledby={titleId}>
      <figcaption className="material-example-title" id={titleId}>{example.title}</figcaption>
      <p className="material-example-task"><MaterialText>{example.task}</MaterialText></p>
      <div className={previewOnly ? 'material-example-preview-only' : 'material-example-grid'}>
        {excerpt ? (
          <MaterialCode language={languages[focus.language]} excerpt
            lines={excerpt.first === excerpt.last ? `${excerpt.first}行目` : `${excerpt.first}〜${excerpt.last}行目`}>
            {excerpt.code}
          </MaterialCode>
        ) : !previewOnly && fullSource}
        <div className="material-example-output" data-expanded={Boolean(hasForm && example.javascript) || example.html.includes('<ol>')}>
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
            title={sectionLabel + '　' + example.title + ' のプレビュー'}
            sandbox={sandbox}
            referrerPolicy="no-referrer"
            srcDoc={document}
          />
        </div>
      </div>
      <details className="material-details material-example-result">
        <summary>結果と理由を確認</summary>
        <p className="material-example-observation"><MaterialText>{example.observe}</MaterialText></p>
      </details>
      {(previewOnly || excerpt) && (
        <details className="material-details material-full-source">
          <summary>コード全体を見る</summary>
          {fullSource}
        </details>
      )}
    </figure>
  )
}
