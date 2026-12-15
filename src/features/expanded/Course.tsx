import { useEffect, useState } from 'react'
import { BookOpen, ArrowLeft, ArrowRight } from 'lucide-react'
import { MaterialSection } from '../../components/LearningModule'
import { Quiz } from '../../components/Quiz'
import { ExperimentPractice } from '../../components/ExperimentPractice'
import { getExperimentPracticeChallenge } from '../practice/experimentPracticeChallenges'
import type { QuizAttemptResult } from '../quiz/attempts'
import { exampleSources } from '../material/exampleSources'
import { chapters, check, groups, pages } from './model'
import { projects, Transfer } from './Transfer'
import { Lab, type Draft } from './Lab'

function go(id: string) {
  window.location.hash = id
}

export function Course() {
  const [id, setId] = useState(location.hash.slice(1))
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [attempts, setAttempts] = useState<QuizAttemptResult[]>([])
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
      const target = location.hash.slice(1)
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
    {back && back !== id && <button className="solid" onClick={() => { go(back); setBack('') }}>元の課題に戻る</button>}
    <span>拡充版 v1 · 研究記録なし</span>
  </header>

  if (!page) return <>
    {header}
    <main className="course">
      <div className="course-intro">
        <h1 id="course-heading" tabIndex={-1}>やることリストを作る</h1>
        <p>ページの骨組みから、入力した用事を一件ずつ並べる仕組みまで、8章で学びます。</p>
        <p>基礎の節を読み、追加演習で結果を予想してコードを試しましょう。章末では基礎の内容を確認します。</p>
        <p>追加演習は1〜2節ずつ区切っています。続きは各節のURLから開けます。回答と編集内容は再読み込みで消えます。</p>
        <a className="solid" href="#1.1">第1章から始める <ArrowRight size={18} /></a>
      </div>
      {chapters.map(({ node, number, material, extra }) => <section key={node.id} className="course-chapter">
        <small>第 {number} 章</small>
        <h2>{node.title}</h2>
        <div className="course-columns">
          <div><h3>基礎</h3>
            {material.sections.map(s => <a key={s.sectionId} href={'#' + s.title.split('　')[0]}>{s.title}</a>)}
          </div>
          <div>
            {groups.filter(group => extra.some(l => group.ids.includes(l.id))).map(group =>
              <div key={group.name}>
                <h3>追加演習 · {group.name}</h3>
                {extra.filter(l => group.ids.includes(l.id)).map(l => {
                  const d = drafts[l.id]
                  const passed = d?.graded && d.choice === l.quiz[2] && d.checked && check(l, d.input).state === 'correct'
                  return <a key={l.id} href={'#' + l.id}>{pages.find(p => p.id === l.id)?.title}{passed && '　✓ 正解'}</a>
                })}
              </div>)}
            <h3>章末</h3>
            <a href={'#quiz-' + number}>基礎の確認テスト（3問）</a>
            {number !== 1 && <a href={'#practice-' + number}>基礎の実践課題</a>}
            <a href={'#reflect-' + number}>{projects.some(p => p.chapter === number) ? '振り返りと応用課題' : '振り返り'}</a>
          </div>
        </div>
      </section>)}
    </main>
  </>

  const { material, node, number, extra } = page.chapter
  const lesson = extra.find(l => l.id === id)
  const group = groups.find(g => g.ids.includes(id))
  const section = material.sections.find(s => s.title === page.title)
  const project = projects.find(item => item.chapter === number)
  const challenge = getExperimentPracticeChallenge(node.id)
  const toMaterial = (nodeId: string) => review(chapters.find(c => c.node.id === nodeId)!.number + '.1')
  const advance = () => go(next?.id ?? 'index')
  if (id.startsWith('quiz-')) return <>{header}
    <Quiz key={id} nodeId={node.id} nodeName={node.title} onComplete={advance} onDashboard={home}
      onReturnToLearning={() => go(number + '.1')} attemptHistory={attempts}
      onAttemptFinalized={attempt => setAttempts(old => [...old, attempt])} />
  </>
  if (id.startsWith('practice-') && challenge) return <>{header}
    <ExperimentPractice key={id} challenge={challenge} draftCode={code[id]} onDashboard={home}
      onComplete={advance} onDraftChange={value => setCode(old => ({ ...old, [id]: value }))}
      onStartLearning={toMaterial} onErrorReview={toMaterial} canStartLearning={() => true} onErrorCheck={() => {}} />
  </>
  return <>
    {header}
    <main className="course" key={id}>
      <small>第 {number} 章 {group ? group.name + '　' + (group.ids.indexOf(id) + 1) + ' / ' + group.ids.length : section ? '基礎' : '章末'}</small>
      <h1 id="course-heading" tabIndex={-1}>{section ? node.title : page.title}</h1>
      {section && <MaterialSection sources={exampleSources(material)} section={section} />}
      {lesson && <Lab lesson={lesson} draft={drafts[id] ?? { input: '' }} review={review}
        save={patch => setDrafts(old => ({ ...old, [id]: { input: '', ...old[id], ...patch } }))} />}
      {!section && !lesson && <section className="course-chapter">
        <h2>{node.title}</h2>
        <p>{number === 1 ? 'ボタンの文字、色、押した後の動きはそれぞれどの言語で決めますか。' : 'どの行を変えると、画面のどこが変わりましたか。'}理由を自分の言葉で説明してみましょう。</p>
        {project && <Transfer project={project} value={code[id]} save={value => setCode(old => ({ ...old, [id]: value }))} review={review} />}
        {extra.map(l => <a key={l.id} href={'#' + l.id}>もう一度試す · {l.title}</a>)}
        <a href={'#' + number + '.1'}>章の初めに戻る</a>
      </section>}
      {group?.ids.at(-1) === id && <aside className="course-pause">
        <strong>ここで一区切りです</strong>
        <p>「{group.name}」で扱ったコードの動きを説明できたら、次に進みましょう。</p>
        <a href="#index">目次から別の節を選ぶ</a>
      </aside>}
      <nav className="course-nav" aria-label="節の移動">
        {previous && <a href={'#' + previous.id}><ArrowLeft size={17} /> 前へ</a>}
        <a className="solid" href={'#' + (next?.id ?? 'index')}>{next ? '次へ　' + next.title : '目次へ戻る'} <ArrowRight size={17} /></a>
      </nav>
    </main>
  </>
}
