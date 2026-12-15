import type { ExperimentPracticeErrorId } from '../practice/experimentErrorChecks'
import { chapters } from './model'
import { getExperimentPracticeChallenge, type ExperimentPracticeChallengeDefinition } from '../practice/experimentPracticeChallenges'

// Start from the same complete page as the editor's diagnostics. Prefill all
// but the one change the learner is practising, without mutating the catalog.
export function chapterPractice(number: number): ExperimentPracticeChallengeDefinition | undefined {
  // These chapters have their own guided repair, even when the source is shared.
  if (number === 1 || number === 6 || number === 10) return
  const id = chapters[number - 1].node.id
  const original = getExperimentPracticeChallenge(id)
  if (!original) throw new Error('Missing practice for chapter ' + number)
  const { initialCode, editSteps } = original
  switch (id) {
    case 'html-810':
      return {
        ...original,
        title: '見出しの下に説明を一段落加える',
        description: 'タブの題名と見出しは書いてあります。見出しの下のメモを一行の説明に置き換えましょう。',
        initialCode: initialCode.replace('<!-- titleを書く -->', '<title>用事メモ</title>')
          .replace('<!-- h1を書く -->', '<h1>今日のやること</h1>'),
        editSteps: [editSteps[2]],
      }
    case 'html-840':
      return { ...original, description: '「見本を読む」の下にもう一件加えます。新しい用事にも箇条書きの点が付くようにしましょう。' }
    case 'html-880':
      return { ...original, title: '入力した用事に送信用の名前を付ける' }
    case 'css-811':
      return {
        ...original,
        description: '「見本を読む」だけを紺色にして、文字の周りに余白を付けます。二つの指定が両方とも効くように直しましょう。',
        hints: ['5.3で使った書き方を思い出しましょう。波括弧の中では、改行だけでは一つ目の宣言がどこで終わるか伝わりません。'],
      }
    case 'js-810':
      return { ...original, description: '用事を入力しても、「文字を表示」を押したときに段落に写りません。入力欄の目印と、それを探す行を見比べましょう。' }
    case 'js-820':
      return {
        ...original,
        description: '「追加」を押しても、入力欄でEnterキーを押しても、同じページに結果を残せるようにします。送信を受け取る関数は登録済みです。',
        initialCode: initialCode.replace('submitButton.addEventListener("click"', 'taskForm.addEventListener("submit"'),
        editSteps: [editSteps[1]],
        hints: ['送信の情報を受け取る引数は `event` です。標準の動作を取り消す書き方を見本17で確認できます。', 'プレビューでは外部への送信が制限されます。画面が移らない場合も、8.4で使った取り消しの一行を確かめましょう。'],
      }
    case 'js-830':
      return {
        ...original,
        description: '「追加」を押しても一覧に用事が増えません。入力した値を受け取れるように、取り出すときのキーを一か所直します。',
        initialCode: initialCode.replace('item.innerHTML', 'item.textContent'),
        editSteps: [editSteps[0]],
        hints: ['項目が増えないときは、入力欄の `name` と `get` に渡す名前を比べます。記号だけが消えるときは、9.4で `item.textContent` に文字を入れた行を見直しましょう。', original.hints[1]],
      }
    default: return original
  }
}

export const practiceExamples: Record<string, string> = {
  'html-810': 'tags', 'html-840': '3.4', 'html-880': '4.3', 'css-811': '5.3',
  'js-810': '6.3', 'js-820': '7.4', 'js-830': '8.2',
}

export function practiceReview(nodeId: string, from: number, errorId?: ExperimentPracticeErrorId) {
  // When the element is missing, the editor reports both the null lookup
  // and the more specific selector mismatch. Each has its own explanation.
  if (from === 7 && nodeId === 'js-810' && !errorId) return '6.5'
  if (errorId === 'E_EXP_JS_EVENT_BINDING') return '7.2'
  if (errorId === 'E_EXP_JS_HTML_OUTPUT') return '8.4'
  if (from === 7 && nodeId === 'html-880') return 'id'
  if (from === 8 && nodeId === 'html-880') return 'form'
  return practiceExamples[nodeId] ?? '1.1'
}
