import { useId, useState } from 'react'
import type { LearningMaterialExample, MaterialComparison } from '../features/material/types'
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
  const input = example.inputLine && exampleExcerpt(example, { language: 'html', from: example.inputLine })
  const fullSource = (
    <div className="material-example-source">
      {(['html', 'css', 'javascript'] as const).map(language => example[language] && (
        <MaterialCode key={language} language={languages[language]} highlight={focus?.language === language ? excerpt : language === 'html' && input ? input : undefined}>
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
          <div className="material-example-source">
            {input && <MaterialCode language="HTML" excerpt lines={input.first + '行目'}>{input.code}</MaterialCode>}
            <MaterialCode language={languages[focus.language]} excerpt
              lines={excerpt.first === excerpt.last ? `${excerpt.first}行目` : `${excerpt.first}〜${excerpt.last}行目`}>
              {excerpt.code}
            </MaterialCode>
          </div>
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

export function Comparison({ block, id }: { block: MaterialComparison; id: string }) {
  const [revision, setRevision] = useState(0)
  const interactive = block.language === 'javascript'
  return (
    <div id={id} tabIndex={-1} role="group" aria-label="二つの例の比較" className="material-example">
      <p className="material-example-task"><MaterialText>{block.task}</MaterialText></p>
      <div className="material-example-grid material-comparison">
        {block.cases.map(item => {
          const source = item.setup ? item.setup + '\n' + item.code : item.code
          const tag = interactive ? 'script' : 'style'
          const doc = createPracticePreviewDocument(item.html + '\n<' + tag + '>' + source + '</' + tag + '>', interactive)
          return (
            <div key={item.label} className="material-example-source">
              <strong>{item.label}</strong>
              <MaterialCode language={languages[block.language]} excerpt>{item.code}</MaterialCode>
              <div className="material-example-output">
                <iframe key={revision} title={item.label + ' のプレビュー'} sandbox={interactive ? 'allow-scripts' : ''}
                  referrerPolicy="no-referrer" srcDoc={doc} />
              </div>
              <details className="material-details">
                <summary>コード全体を見る</summary>
                <MaterialCode language="HTML">{item.html}</MaterialCode>
                <MaterialCode language={languages[block.language]}>{source}</MaterialCode>
              </details>
            </div>
          )
        })}
      </div>
      {interactive && (
        <Button type="button" size="sm" variant="outline" onClick={() => setRevision(current => current + 1)}>
          両方をリセット
        </Button>
      )}
      <details className="material-details material-example-result">
        <summary>結果と理由を確認</summary>
        <p className="material-example-observation"><MaterialText>{block.observe}</MaterialText></p>
      </details>
    </div>
  )
}
