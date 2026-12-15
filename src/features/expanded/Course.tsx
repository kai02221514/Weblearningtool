import { useEffect, useState } from 'react'
import { BookOpen, ArrowLeft, ArrowRight } from 'lucide-react'
import { MaterialSection } from '../../components/LearningModule'
import { ExperimentPractice } from '../../components/ExperimentPractice'
import { chapterPractice, practiceReview } from './practice'
import { exampleSources } from '../material/exampleSources'
import { chapters, check, pageId, pages } from './model'
import { projects, Transfer } from './Transfer'
import { ChapterQuiz, type ChapterQuizDraft } from './ChapterQuiz'
import { ReadingCheck, readingChecks } from './ReadingCheck'
import { TopicIndex } from './TopicIndex'
import { pauses, reflections } from './reflections'
import { CssRepair } from './CssRepair'
import { Lab, type Draft } from './Lab'

function go(id: string) {
  window.location.hash = id
}

export function Course() {
  const [id, setId] = useState(pageId(location.hash.slice(1)))
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [quizDrafts, setQuizDrafts] = useState<Record<string, ChapterQuizDraft>>({})
  const [code, setCode] = useState<Record<string, string>>({})
  const [back, setBack] = useState('')
  const index = pages.findIndex(p => p.id === id)
  const page = pages[index]
  const previous = pages[index - 1]
  const next = pages[index + 1]
  const home = () => { setBack(''); go('index') }
  const review = (target: string) => { if (!back) setBack(id); go(target) }

  useEffect(() => {
    const update = () => {
      const target = pageId(location.hash.slice(1))
      setId(target)
      setBack(current => target === current || target === 'index' ? '' : current)
    }
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  useEffect(() => {
    window.scrollTo(0, 0)
    document.getElementById('course-heading')?.focus({ preventScroll: true })
    document.title = (page?.title ?? 'やることリストを作る') + '｜Web制作の基礎'
  }, [page])

  const header = <header className="course-bar">
    <button onClick={home}><BookOpen size={19} /> Web制作の基礎 目次</button>
    {back && back !== id && <button className="solid" onClick={() => { go(back); setBack('') }}>{back.startsWith('quiz-') ? '確認テストに戻る' : '元の課題に戻る'}</button>}
    <span>開発版 v3 · 研究記録なし</span>
  </header>

  if (!page) return <>
    {header}
    <main className="course">
      <div className="course-intro">
        <h1 id="course-heading" tabIndex={-1}>やることリストを作る</h1>
        <p>ページの骨組みから、入力した用事を一件ずつ並べる仕組みまで、8章で学びます。</p>
        <p>見本の結果を予想し、コードの一か所を変えて確かめます。各章の最後に、3問の確認テストがあります。</p>
        <p>続きは各節のURLから開けます。回答と編集内容は再読み込みで消えます。</p>
        <a className="solid" href="#1.1">第1章から始める <ArrowRight size={18} /></a>
      </div>
      <TopicIndex />
      {chapters.map(({ node, title, number, groups }) => <section key={node.id} className="course-chapter">
        <small>第 {number} 章</small>
        <h2>{title}</h2>
        <div className="course-columns">
          {groups.map(group => <div key={group.name}>
            <h3>{group.name}</h3>
            {group.sections.map(({ id, title, lesson }) => {
              const d = drafts[id]
              const passed = lesson && d?.graded && d.choice === lesson.quiz[2] && d.checked && check(lesson, d.input).state === 'correct'
              return <a key={id} href={'#' + id}>{title}{passed && '　✓ 正解'}</a>
            })}
          </div>)}
        </div>
        <nav className="course-end" aria-label={'第' + number + '章のまとめ'}>
          <a href={'#quiz-' + number}>章末の確認テスト（3問）</a>
          {number !== 1 && <a href={'#practice-' + number}>実践課題</a>}
          <a href={'#reflect-' + number}>{projects.some(p => p.chapter === number) ? '振り返りと応用課題' : '振り返り'}</a>
        </nav>
      </section>)}
    </main>
  </>

  const { material, node, number, title, sections } = page.chapter
  const { lesson, section, topic } = page.reading ?? {}
  const project = projects.find(item => item.chapter === number)
  const challenge = chapterPractice(node.id)
  const toMaterial = (nodeId: string) => review(practiceReview(nodeId, number))
  const advance = () => go(next?.id ?? 'index')
  if (id.startsWith('quiz-')) return <>{header}
    <ChapterQuiz key={id} number={number} draft={quizDrafts[id]}
      onDraft={draft => setQuizDrafts(old => ({ ...old, [id]: draft }))}
      onComplete={advance} onDashboard={home} review={review} />
  </>
  if (id.startsWith('practice-') && challenge) return <>{header}
    <ExperimentPractice key={id} challenge={challenge} draftCode={code[id]} onDashboard={home}
      onComplete={advance} onDraftChange={value => setCode(old => ({ ...old, [id]: value }))}
      onStartLearning={toMaterial} onErrorReview={toMaterial} canStartLearning={() => true} onErrorCheck={() => {}} />
  </>
  return <>
    {header}
    <main className="course" key={id}>
      <small>第 {number} 章 · {topic ?? '章末'}</small>
      <h1 id="course-heading" tabIndex={-1}>{section ? title : page.title}</h1>
      {section && <MaterialSection sources={exampleSources(material)} section={section} />}
      {readingChecks[id] && <ReadingCheck item={readingChecks[id]} draft={drafts[id]} review={review}
        save={draft => setDrafts(old => ({ ...old, [id]: draft }))} />}
      {id === '5.7' && <CssRepair draft={drafts[id]} review={review}
        save={draft => setDrafts(old => ({ ...old, [id]: draft }))} />}
      {lesson && <Lab lesson={lesson} draft={drafts[id] ?? { input: '' }} review={review}
        save={patch => setDrafts(old => ({ ...old, [id]: { input: '', ...old[id], ...patch } }))} />}
      {!section && <section className="course-chapter">
        <h2>{title}</h2>
        <p>{reflections[number]}</p>
        {project && <Transfer project={project} value={code[id]} save={value => setCode(old => ({ ...old, [id]: value }))} review={review} />}
        <details className="material-details">
          <summary>この章の内容を復習する</summary>
          {sections.map(s => <a key={s.id} href={'#' + s.id}>{s.title}</a>)}
        </details>
        <a href={'#' + number + '.1'}>章の初めに戻る</a>
      </section>}
      {topic && next?.reading && next.reading.topic !== topic && <aside className="course-pause">
        <strong>ここまでの振り返り</strong>
        <p>{pauses[id]}</p>
        <a href="#index">目次から別の節を選ぶ</a>
      </aside>}
      <nav className="course-nav" aria-label="節の移動">
        {previous && <a href={'#' + previous.id}><ArrowLeft size={17} /> 前へ</a>}
        <a className="solid" href={'#' + (next?.id ?? 'index')}>{next ? '次へ　' + next.title : '目次へ戻る'} <ArrowRight size={17} /></a>
      </nav>
    </main>
  </>
}
