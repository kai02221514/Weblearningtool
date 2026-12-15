import { requirements } from './coverage'
import { pages } from './model'

const linkTitles: Record<string, string> = {
  tags: '見出しと段落', list: '一覧', '4.3': '入力欄の名前', form: '送信と必須欄',
  id: 'ラベルと入力欄', class: 'クラス名', select: '対象の選び方',
  space: '枠と余白', width: '幅の計算', flex: '間隔', axes: '向きと位置',
  types: '型変換', branch: '条件分岐', repeat: '繰り返し', function: '引数と戻り値',
  array: '添字と件数', push: '追加と取り消し', each: '順に表示', render: '再描画',
  object: 'プロパティの読み取り', update: '値の更新',
}

export function TopicIndex() {
  return <details className="topic-index material-details">
    <summary>必修11項目から探す</summary>
    <p>初めて読むときは第1章から順に進めましょう。復習するときは、確かめたい内容を下の表から選べます。</p>
    {(['HTML', 'CSS', 'JavaScript'] as const).map(subject =>
      <section key={subject}>
        <h2>{subject}</h2>
        {requirements.filter(r => r.subject === subject).map(({ label, outcome, activities }) => {
          const links = activities[0] === 'form' ? ['4.3', ...activities] : activities
          return <div className="topic-row" key={label}>
            <strong>{label}</strong>
            <div>
              {outcome}
              <div className="topic-links">
                {links.map(id => {
                  const page = pages.find(p => p.id === id)!
                  return <a key={id} href={'#' + id}>{page.title.split('　')[0]} {linkTitles[id]}</a>
                })}
              </div>
            </div>
          </div>
        })}
      </section>
    )}
  </details>
}
