import { isTenNodeId } from '../../domain/tenCurriculum'
import { isExperimentNodeId } from '../../domain/experimentCurriculum'
import { isLearningNodeId, type LearningNodeId, type MvpNodeId } from '../../domain/mvpScope'

export const EXPERIMENT_METACOGNITION_VERSION = 'metacognition/experiment-v1'
export const TEN_METACOGNITION_VERSION = 'metacognition/experiment-ten-v1'
export const METACOGNITION_VERSION = 'metacognition/1'
export const METACOGNITION_NONE = 'none'
export const MAX_METACOGNITION_NOTE_LENGTH = 500
export const METACOGNITION_NONE_LABEL = '特につまずいた概念はない'

export interface MetacognitionAnswers {
  conceptIds: readonly string[]
  note: string
}

export interface MetacognitionRecord extends MetacognitionAnswers {
  nodeId: LearningNodeId
  version: string
  updatedAt: string
}

interface MetacognitionConcept {
  id: string
  label: string
  reviewNodeId?: LearningNodeId
}

const legacyConcepts = {
  'html-000': [
    { id: 'html-structure', label: 'HTMLで見出しや段落などの構造を表す' },
    { id: 'css-appearance', label: 'CSSで文字色などの見た目を整える' },
    { id: 'js-interaction', label: 'JavaScriptで操作に応じた動きを加える' },
  ],
  'html-010': [
    { id: 'doctype', label: 'DOCTYPEでブラウザにHTML文書だと伝える' },
    { id: 'html-root', label: 'html要素で文書全体を包む' },
    { id: 'head-body', label: 'headにはページ情報、bodyには画面に表示する内容を書く' },
  ],
  'html-020': [
    { id: 'opening-closing-tags', label: '開始タグと終了タグの見分け方' },
    { id: 'element-content', label: 'p要素は開始タグ・内容・終了タグから成る' },
    { id: 'void-elements', label: 'hrのように内容や終了タグを持たない要素がある' },
  ],
  'html-021': [
    { id: 'parent-child', label: '要素を入れ子にしたときの親と子の関係' },
    { id: 'inner-first', label: '内側の要素から先に閉じる' },
    { id: 'indentation', label: '字下げで要素の親子関係を読み取りやすくする' },
  ],
  'html-022': [
    { id: 'attribute-name-value', label: '開始タグで属性名と属性値を書く' },
    { id: 'href-fragment', label: 'hrefの # に続く名前とリンク先のidを合わせる' },
    { id: 'unique-id', label: '同じページ内でidを重複させない' },
  ],
  'html-031': [
    { id: 'heading-hierarchy', label: 'h1をページ全体、h2を章、h3を章の中の節に使う' },
    { id: 'heading-level', label: '内容の階層に合わせて見出しレベルを選ぶ' },
    { id: 'visual-style', label: '見出しの文字サイズだけを変えるときはCSSを使う' },
  ],
  'html-040': [
    { id: 'ordered-list', label: '並び順に意味があるリストにはolを使う' },
    { id: 'unordered-list', label: '並び順を問わないリストにはulを使う' },
    { id: 'list-item', label: 'リスト内の各項目をliで囲む' },
  ],
  'css-000': [
    { id: 'structure-vs-style', label: 'HTMLで段落の意味を表し、CSSで見た目を変える', reviewNodeId: 'html-000' },
    { id: 'color-property', label: 'colorで文字の色を指定する' },
    { id: 'same-html', label: '同じHTMLのままCSSの値を変えて別の見た目にできる' },
  ],
  'css-010': [
    { id: 'external-css', label: '外部CSSをlink要素で読み込む' },
    { id: 'internal-css', label: '内部CSSをHTMLのstyle要素に書く' },
    { id: 'inline-css', label: '対象要素のstyle属性で見た目を指定する' },
    { id: 'stylesheet-path', label: 'hrefにCSSファイルの場所を書く' },
  ],
  'css-011': [
    { id: 'rule-set', label: 'セレクタに続く波括弧の中に宣言を書く' },
    { id: 'property-value', label: 'プロパティと値をコロンで区切る' },
    { id: 'declaration-separator', label: '宣言の終わりにセミコロンを書く' },
  ],
  'css-020': [
    { id: 'type-selector', label: '要素名で該当する要素を選ぶ' },
    { id: 'class-selector', label: 'ドットとclass名で同じclassを持つ要素を選ぶ' },
    { id: 'id-selector', label: '# とid名で特定の要素を選ぶ' },
  ],
  'css-060': [
    { id: 'content', label: 'contentは文字や画像などを表示する領域' },
    { id: 'padding', label: 'paddingは内容と枠の間の余白' },
    { id: 'border', label: 'borderは内容とpaddingを囲む枠' },
    { id: 'margin', label: 'marginは枠の外側にある余白' },
  ],
} satisfies Record<MvpNodeId, readonly MetacognitionConcept[]>

const fixedConcepts = {
  ...legacyConcepts,
  'html-800': [
    { id: 'html-structure', label: 'HTMLで入力欄やボタン、一覧などの構造を表す' },
    { id: 'css-appearance', label: 'CSSでボタンの色や余白を決める' },
    { id: 'js-interaction', label: 'JavaScriptでボタンを押したときに用事を一覧に加える' },
  ],
  'html-810': [
    legacyConcepts['html-010'][0],
    legacyConcepts['html-010'][1],
    { id: 'head-body', label: 'headに題名のtitle、bodyに見出しのh1と段落のpを書く' },
  ],
  'html-840': legacyConcepts['html-040'],
  'css-811': legacyConcepts['css-011'],
  'html-880': [
    { id: 'label-link', label: 'labelのforと入力欄のidを結び付ける' },
    { id: 'field-name', label: '入力欄のnameがフォームデータのキーになる' },
    { id: 'submit-button', label: '送信ボタンをフォームの中に置く' },
  ],
  'js-810': [
    { id: 'select-by-id', label: 'idとセレクタを対応させて要素を見つける' },
    { id: 'current-value', label: '入力欄のvalueから現在の文字を読む' },
    { id: 'missing-element', label: '要素が見つからない場合のnullを扱う' },
  ],
  'js-820': [
    { id: 'event-kind', label: '入力時とフォーム送信時でイベントを使い分ける' },
    { id: 'callback', label: '呼び出し結果でなく、関数をリスナーに渡す' },
    { id: 'default-action', label: 'preventDefaultでブラウザーの既定動作を止める' },
  ],
  'js-830': [
    { id: 'form-data', label: 'FormDataからnameをキーにして取り出す' },
    { id: 'validate-text', label: '空文字や空白だけの入力を除く' },
    { id: 'append-text', label: '要素を作り、textContentで文字を入れて一覧に加える' },
  ],
}

export const METACOGNITION_CONCEPTS = {
  ...fixedConcepts,
  'html-900': fixedConcepts['html-800'],
  'html-910': [
    { id: 'heading-paragraph', label: '見出しと段落のタグを使い分ける' },
    fixedConcepts['html-810'][2],
    legacyConcepts['html-021'][1],
  ],
  'html-940': [
    ...legacyConcepts['html-040'],
    { id: 'class-name', label: '同じ種類の項目に共通のクラス名を付ける' },
  ],
  'html-980': fixedConcepts['html-880'],
  'css-911': [
    { id: 'selector', label: 'セレクタで見た目を変える要素を選ぶ' },
    legacyConcepts['css-011'][1], legacyConcepts['css-011'][2],
    { id: 'box-model', label: '内容の幅と余白や枠線を含めた幅を区別する' },
  ],
  'css-912': [
    { id: 'selector-match', label: 'HTMLのクラス名とCSSのセレクタを照合する' },
    { id: 'flex-gap', label: 'Flexboxで並べる親要素にボタン同士の間隔を指定する' },
    { id: 'flex-axes', label: '並べる向きに応じて主軸と交差軸を見分ける' },
    { id: 'focus', label: 'キーボードで操作する位置を輪郭で示す' },
  ],
  'js-910': [
    ...fixedConcepts['js-810'],
    { id: 'value-type', label: '入力欄で読んだ数字を文字列から数値に変える' },
    { id: 'branch', label: '入力内容に応じて表示を切り替える' },
    { id: 'repeat', label: '条件から処理を繰り返す回数を読み取る' },
  ],
  'js-920': [
    ...fixedConcepts['js-820'],
    { id: 'return-value', label: '関数に引数を渡し、戻り値を画面に表示する' },
    { id: 'object-property', label: 'オブジェクトで名前と完了状態をまとめ、状態だけを更新する' },
  ],
  'js-930': fixedConcepts['js-830'],
  'js-940': [
    { id: 'array-index', label: '配列から順番を指定して用事を取り出す' },
    { id: 'push-pop', label: '配列の末尾に用事を追加し、最後の一件を取り消す' },
    { id: 'for-of', label: '配列から用事を一件ずつ順番に取り出す' },
    { id: 'redraw', label: '同じ用事が重複しないように一覧を作り直す' },
  ],
} satisfies Record<LearningNodeId, readonly MetacognitionConcept[]>

export function getConceptReviewTargets(
  sourceNodeId: LearningNodeId,
  selectedIds: readonly string[],
): { nodeId: LearningNodeId; conceptIds: string[] }[] {
  if (!isLearningNodeId(sourceNodeId)) return []

  const selected = new Set(selectedIds)
  const concepts: readonly MetacognitionConcept[] = METACOGNITION_CONCEPTS[sourceNodeId]
  const targets = new Map<LearningNodeId, string[]>()
  for (const concept of concepts) {
    if (!selected.has(concept.id)) continue

    const reviewNodeId = concept.reviewNodeId
    const nodeId = reviewNodeId && isExperimentNodeId(reviewNodeId) === isExperimentNodeId(sourceNodeId)
      && isTenNodeId(reviewNodeId) === isTenNodeId(sourceNodeId)
      ? reviewNodeId
      : sourceNodeId
    const targetConceptIds = targets.get(nodeId)
    if (targetConceptIds) targetConceptIds.push(concept.id)
    else targets.set(nodeId, [concept.id])
  }
  return Array.from(targets, ([nodeId, conceptIds]) => ({ nodeId, conceptIds }))
}
