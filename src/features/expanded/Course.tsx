import { tenPracticeKind } from '../../domain/tenCurriculum'
import { useEffect, useState } from 'react'
import { BookOpen, ArrowLeft, ArrowRight } from 'lucide-react'
import { MaterialSection } from '../../components/LearningModule'
import { ExperimentPractice } from '../../components/ExperimentPractice'
import { chapterPractice, practiceExamples, practiceReview } from './practice'
import { FocusedPractice } from './FocusedPractice'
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

  const challenge = page && id.startsWith('practice-') ? chapterPractice(page.chapter.number) : undefined
  const sample = challenge && page?.chapter.sections.find(s => s.id === practiceExamples[challenge.nodeId])
  const header = <header className="course-bar">
    <button onClick={home}><BookOpen size={19} /> Web制作の基礎 目次</button>
    {sample && <button onClick={() => review(sample.id)}>{sample.title.split('　')[0]}で書き方を確認</button>}
    {back && back !== id && <button className="solid" onClick={() => { go(back); setBack('') }}>{back.startsWith('quiz-') ? '確認テストに戻る' : back.startsWith('reflect-') ? '振り返りに戻る' : '元の課題に戻る'}</button>}
    <span>{page && '第' + page.chapter.number + '章 / 全' + chapters.length + '章 · '}開発版 v4 · 研究記録なし</span>
  </header>

  if (!page) return <>
    {header}
    <main className="course">
      <div className="course-intro">
        <h1 id="course-heading" tabIndex={-1}>やることリストを作る</h1>
        <p>用事を入力して「追加」を押すと、一覧が一件増えます。この仕組みを、ページの骨組みから順に全{chapters.length}章で学びます。</p>
        <p>まずは見本を読んで、画面がどう変わるか予想してみましょう。各章に3問の確認テストがあります。第2章からは、コードを直して結果を確かめる実践課題にも取り組みます。</p>
        <p>続きは各節のURLから開けます。回答と編集内容は再読み込みで消えます。</p>
        <a className="solid" href="#1.1">第1章から始める <ArrowRight size={18} /></a>
      </div>
      <TopicIndex />
      {chapters.map(({ title, number, goal, groups }) => <section key={number} className="course-chapter">
        <small>第 {number} 章</small>
        <h2>{title}</h2>
        <p className="chapter-goal">{goal}</p>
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
          {tenPracticeKind(number) !== 'none' && <a href={'#practice-' + number}>実践課題</a>}
          <a href={'#reflect-' + number}>{projects.some(p => p.chapter === number) ? '振り返りと応用課題' : '振り返り'}</a>
        </nav>
      </section>)}
    </main>
  </>

  const { sources, number, title, goal, sections } = page.chapter
  const reflection = reflections[number]
  const { lesson, section, topic } = page.reading ?? {}
  const project = projects.find(item => item.chapter === number)
  const toMaterial = (nodeId: string) => review(practiceReview(nodeId, number))
  const advance = () => go(next?.id ?? 'index')
  if (id.startsWith('quiz-')) return <>{header}
    <ChapterQuiz key={id} number={number} draft={quizDrafts[id]}
      onDraft={draft => setQuizDrafts(old => ({ ...old, [id]: draft }))}
      onComplete={advance} onDashboard={home} review={review} />
  </>
  const saveDraft = (patch: Partial<Draft>) => setDrafts(old => ({
    ...old, [id]: { input: '', ...old[id], ...patch },
  }))
  if (id.startsWith('practice-')) {
    return <>{header}
      {challenge
        ? <ExperimentPractice key={id} challenge={challenge} draftCode={code[id]} onDashboard={home}
          onComplete={advance} onDraftChange={value => setCode(old => ({ ...old, [id]: value }))}
          onStartLearning={toMaterial} onErrorReview={review} canStartLearning={() => true} onErrorCheck={() => {}}
          reviewTarget={(nodeId, errorId) => {
            const target = practiceReview(nodeId, number, errorId)
            const section = pages.find(p => p.id === target)!.title.split('　')[0]
            return { id: target, label: section + 'を復習する' }
          }} />
        : <FocusedPractice key={id} number={number} draft={drafts[id] ?? { input: '' }}
          save={saveDraft} review={review} onComplete={advance} />}
    </>
  }
  return <>
    {header}
    <main className="course" key={id}>
      <small>第 {number} 章 · {topic ?? '章末'}</small>
      <h1 id="course-heading" tabIndex={-1}>{section ? title : page.title}</h1>
      {id === sections[0].id && <p className="chapter-goal"><strong>この章の目標</strong>{goal}</p>}
      {section && <MaterialSection sources={sources} section={section} />}
      {readingChecks[id] && <ReadingCheck item={readingChecks[id]} draft={drafts[id]} review={review}
        save={draft => setDrafts(old => ({ ...old, [id]: draft }))} />}
      {id === '5.7' && <CssRepair draft={drafts[id]} review={review}
        save={draft => setDrafts(old => ({ ...old, [id]: draft }))} />}
      {lesson && <Lab lesson={lesson} draft={drafts[id] ?? { input: '' }} review={review}
        save={saveDraft} />}
      {!section && <section className="course-chapter">
        <h2>{title}</h2>
        <p>{reflection.question}</p>
        <details className="material-details">
          <summary>説明の例を読む</summary>
          <p>{reflection.answer}</p>
        </details>
        <div className="lab">
          <button type="button" onClick={() => review(reflection.review)}>
            復習する · {sections.find(s => s.id === reflection.review)?.title}
          </button>
        </div>
        {project && <Transfer project={project} value={code[id]} save={value => setCode(old => ({ ...old, [id]: value }))} review={review} />}
        <details className="material-details">
          <summary>この章の内容を復習する</summary>
          {sections.map(s => <a key={s.id} href={'#' + s.id}>{s.title}</a>)}
        </details>
        <a href={'#' + sections[0].id}>章の初めに戻る</a>
      </section>}
      {topic && next?.reading && next.reading.topic !== topic && <aside className="course-pause">
        <strong>ここまでの振り返り</strong>
        <p>{pauses[id]}</p>
        <a href="#index">目次から別の節を選ぶ</a>
      </aside>}
      <nav className="course-nav" aria-label="節の移動">
        {previous && <a href={'#' + previous.id}><ArrowLeft size={17} /> 前へ</a>}
        <a className="solid" href={'#' + (next?.id ?? 'index')}>{!next ? '目次へ戻る' : next.chapter.number === number ? '次へ　' + next.title : '第' + next.chapter.number + '章へ　' + next.chapter.title} <ArrowRight size={17} /></a>
      </nav>
    </main>
  </>
}
