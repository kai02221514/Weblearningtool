import { parseResearchDataset } from './dataset.mjs'
import { answerStates, groupRows, summarize, visitVersions } from './summary.mjs'

const element = id => document.getElementById(id)
const folder = element('folder')
const chooseFolder = element('choose-folder')
const results = element('results')
const alerts = element('failure')
const status = element('status')
const clear = element('clear')
const participant = element('participant')
const filters = {
  survey_version: element('survey-version'),
  route_version: element('route-version'),
  catalog_version: element('catalog-version'),
  data_version: element('data-version'),
}
const stages = { quiz: '確認テスト', practice: '実践', reflection: '振り返り' }
const entries = { recommendation: '推薦', list: '単元一覧', support: 'エラー支援' }
const origins = { natural: '自発', seeded: '仕込み', unknown: '由来不明' }

let data
let selection = 0

function node(tag, label) {
  const item = document.createElement(tag)
  if (label !== undefined) item.textContent = label
  return item
}

function replaceOptions(select, options, placeholder) {
  const previous = select.value
  select.replaceChildren(new Option(placeholder, ''), ...options.map(value => new Option(value, value)))
  select.value = options.includes(previous) ? previous : ''
}

function resetView() {
  data = undefined
  for (const select of [...Object.values(filters), participant]) select.replaceChildren()
  for (const id of ['manifest', 'totals', 'question-results', 'participant-results']) element(id).replaceChildren()
  results.hidden = true
  clear.disabled = true
  alerts.hidden = true
  alerts.textContent = ''
  status.textContent = ''
}

function flag(value) {
  return value === 'true' ? 'あり' : 'なし'
}

function matrix(captionText, headings, rows) {
  const group = node('div')
  group.className = 'table-wrap'
  group.tabIndex = 0
  group.setAttribute('role', 'region')
  group.setAttribute('aria-label', captionText)
  const table = node('table')
  table.append(node('caption', captionText))
  const headingRow = table.createTHead().insertRow()
  for (const heading of headings) {
    const th = node('th', heading)
    th.scope = 'col'
    headingRow.append(th)
  }
  const body = table.createTBody()
  for (const row of rows) {
    const tr = body.insertRow()
    for (const value of row) tr.append(node('td', value || '—'))
  }
  if (!rows.length) {
    const cell = body.insertRow().insertCell()
    cell.colSpan = headings.length
    cell.textContent = '記録なし'
  }
  group.append(table)
  return group
}

function showQuestions(questions) {
  const parent = element('question-results')
  parent.replaceChildren()
  if (!questions.length) {
    parent.append(node('p', '条件に一致する発行済みアンケートがありません。'))
    return
  }
  for (const question of questions) {
    const detail = node('details')
    detail.className = 'question'
    const summary = node('summary', question.question_text)
    detail.append(summary, node('p', [question.survey_version, question.section].filter(Boolean).join(' ・ ')))
    const range = question.range?.join('〜') ?? '—'
    detail.append(node('p', '対象 ' + question.applicable + '人 ／ 数値回答 ' + question.counts.answered +
      '人 ／ 中央値 ' + (question.median ?? '—') + ' ／ 範囲 ' + range))
    const missing = Object.keys(answerStates).filter(state => state !== 'answered')
      .map(state => answerStates[state] + ' ' + question.counts[state] + '人')
    detail.append(node('p', missing.join(' ／ ')))
    const list = node('ul')
    list.className = 'breakdown'
    for (const option of question.distribution) list.append(node('li', option.label + ' ' + option.count + '人'))
    detail.append(list)
    parent.append(detail)
  }
}

function showParticipant() {
  const parent = element('participant-results')
  const id = participant.value
  parent.replaceChildren()
  if (!id) {
    parent.append(node('p', '仮名参加者を選ぶと、発行票と各ログの参照先を確認できます。'))
    return
  }
  const tables = data.tables
  const personal = name => (tables[name] ?? []).filter(row => row.participant_id === id)
  const sortBy = field => (a, b) => (Number(a[field]) || 0) - (Number(b[field]) || 0)
  const visits = personal('visits').sort(sortBy('visit_sequence'))
  const errors = personal('errors')
  const survey = personal('surveys')[0]
  const displays = personal('displays').sort(sortBy('display_sequence'))
  const candidates = personal('candidates')
  const stagesByVisit = groupRows(personal('visit_stages'), row => row.visit_id)

  parent.append(node('h3', '発行票と回答'))
  if (!survey) {
    parent.append(node('p', 'アンケートは未発行です。'))
  } else {
    parent.append(node('p', survey.survey_version + ' ／ ' + (survey.submitted === 'true' ? '提出済み' : '未提出')))
    parent.append(matrix('アンケート発行時の参照', ['推薦表示ID', '推薦による単元', '推薦経由の履修ID', '評価対象のエラーID', 'エラーが起きた履修ID'], [[
      survey.display_id, survey.node_id, survey.visit_id, survey.error_id,
      errors.find(row => row.error_id === survey.error_id)?.visit_id,
    ]]))
    const questions = tables.questions.filter(row => row.survey_version === survey.survey_version).sort(sortBy('position'))
    const answers = new Map(personal('answers').map(answer => [answer.question_id, answer]))
    parent.append(matrix('設問ごとの回答と履修参照', ['設問', '状態', '回答', '参照した履修ID'], questions.map(question => {
      const answer = answers.get(question.question_id)
      const label = JSON.parse(question.scale).find(option => option.value === Number(answer?.score))?.label
      return [question.question_text, answerStates[answer?.state], answer?.score ? answer.score + ' ' + label : '', answer?.reference_visit_id]
    })))
  }

  parent.append(node('h3', '推薦・履修・実践エラー'))
  const candidatesByDisplay = groupRows(candidates, row => row.display_id)
  parent.append(matrix('推薦表示と候補', ['表示順', '表示ID', 'ルート版', 'カタログ版', 'エラー版', '順位', '単元', '開始可', '理由コード'],
    displays.flatMap(display => {
      const common = [display.display_sequence, display.display_id, display.route_version, display.catalog_version, display.data_version]
      const linked = candidatesByDisplay.get(display.display_id) ?? []
      return linked.length ? [...linked].sort(sortBy('position')).map(candidate => [
        ...common, candidate.position, candidate.node_id, candidate.startable === 'true' ? '可' : '前提待ち',
        JSON.parse(candidate.reason_codes).join('、'),
      ]) : [[...common, '', '', '', '']]
    })))
  parent.append(matrix('履修と到達段階', ['履修順', '単元', '入口', '表示ID', '履修ID', '完了', '教材版', '問題集合版', '到達段階'],
    visits.map(visit => {
      const reached = stagesByVisit.get(visit.visit_id) ?? []
      return [
        visit.visit_sequence, visit.node_id, entries[visit.entry], visit.display_id, visit.visit_id,
        visit.completed === 'true' ? '完了' : '未完了', visit.material_version, visit.question_set_version,
        reached.length ? reached.map(row => stages[row.stage]).join('、') : '記録行なし',
      ]
    })))
  parent.append(node('p', '到達段階の記録行が空の場合、旧版や収集対象外の履修を含みます。未実施の判定には使いません。'))
  parent.append(matrix('実践エラー', ['エラーID', 'エラーコード', '履修ID', '発生区分', '説明表示', '復習表示'],
    errors.map(error => [
      error.error_id, error.error_code, error.visit_id, origins[error.origin], flag(error.explanation_shown), flag(error.review_shown),
    ])))
}

function redraw() {
  const choice = Object.fromEntries(Object.entries(filters).map(([field, select]) => [field, select.value]))
  const view = summarize(data.tables, choice)
  const totals = [
    ['参加者', view.participants.length], ['票の未発行', view.participants.length - view.issued],
    ['票の未提出', view.issued - view.submitted], ['票の提出済み', view.submitted],
    ['履修', view.visits.length], ['完了した履修', view.visits.filter(row => row.completed === 'true').length],
    ['実践エラー', view.errors.length],
  ]
  element('totals').replaceChildren(...totals.map(([label, count]) => {
    const part = node('div')
    part.append(node('dt', label), node('dd', String(count)))
    return part
  }))
  showQuestions(view.questions)
  replaceOptions(participant, view.participants, '参加者を選ぶ')
  showParticipant()
}

const acceptedSize = 16 * 1024 * 1024

async function readFolder(files) {
  const names = new Set()
  const directories = new Set()
  let total = 0
  for (const file of files) {
    const path = file.webkitRelativePath.split('/')
    if (path.length !== 2) throw new Error('出力フォルダーを1つ選択してください。')
    directories.add(path[0])
    if (file.name === '.DS_Store') continue
    if (!/^[a-z_]+\.csv$/.test(file.name)) throw new Error('出力フォルダーに対象外のファイルがあります。')
    if (names.has(file.name)) throw new Error('同じ名前のCSVが複数あります。')
    names.add(file.name)
    total += file.size
  }
  if (directories.size !== 1) throw new Error('出力フォルダーを1つ選択してください。')
  if (names.size > 10 || total > acceptedSize) throw new Error('分析用CSVのファイル数または合計サイズが上限を超えています。')
  const read = files.filter(file => names.has(file.name)).map(async file => {
    try {
      return [file.name, new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())]
    } catch {
      throw new Error(file.name + ' をUTF-8で読み込めません。')
    }
  })
  return new Map(await Promise.all(read))
}

chooseFolder.addEventListener('click', () => folder.click())
folder.addEventListener('change', async () => {
  const files = [...folder.files]
  folder.value = ''
  if (!files.length) return
  const current = ++selection
  resetView()
  clear.disabled = false
  status.textContent = '読み込み中…'
  try {
    const incoming = await readFolder(files)
    if (selection !== current) return
    data = parseResearchDataset(incoming)
    element('manifest').textContent = data.version + ' ／ 出力日時 ' + new Date(data.exportedAt).toLocaleString('ja-JP')
    for (const [field, options] of Object.entries(visitVersions(data.tables))) replaceOptions(filters[field], options, 'すべて')
    redraw()
    results.hidden = false
    status.textContent = '分析用CSVを読み込みました。'
  } catch (error) {
    if (selection !== current) return
    resetView()
    alerts.textContent = error.message
    alerts.hidden = false
  }
})
clear.addEventListener('click', () => {
  selection++
  resetView()
  status.textContent = '閲覧データを消去しました。'
  chooseFolder.focus()
})
for (const select of Object.values(filters)) select.addEventListener('change', redraw)
participant.addEventListener('change', showParticipant)
