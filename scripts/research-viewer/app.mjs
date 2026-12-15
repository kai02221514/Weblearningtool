import { destination, snapshot } from './transport.mjs'
import { combine, loadSelection } from './dataset.mjs'
import { answerStates, summarize, visitVersions } from './summary.mjs'
import { reports, scope, scoringSheet, toCsv, questionReport, isRevisedItem } from './reports.mjs'
import { renderRouteMap } from './route-map.mjs'
import { sampleFiles } from './sample.mjs'

const element = id => document.getElementById(id)
const participant = element('participant')
const kind = element('kind')
const filters = {
  survey_version: element('survey-version'), route_version: element('route-version'),
  catalog_version: element('catalog-version'), data_version: element('data-version'),
}
let data
let source = ''
let revision = 0
let current
let removeMap
let page = 0
const pageSize = 50

function node(tag, text, className) {
  const item = document.createElement(tag)
  if (text != null) item.textContent = text
  if (className) item.className = className
  return item
}

function replaceOptions(select, values, placeholder) {
  const previous = select.value
  select.replaceChildren(new Option(placeholder, ''), ...values.map(value => new Option(value, value)))
  if (values.includes(previous)) select.value = previous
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
    const summary = node('summary', [question.survey_version, question.originLabel, question.question_text].filter(Boolean).join('　'))
    detail.append(summary, node('p', [question.question_id, question.section].filter(Boolean).join(' ・ ')))
    if (question.displayed != null) {
      detail.append(node('p', 'この版の発行者のうち、該当する支援を表示 ' + question.displayed +
        '人 ／ この由来のエラーを票で参照 ' + question.referenced + '人'))
    }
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

function showPage() {
  const { fields, rows, title } = current
  const start = page * pageSize
  const end = Math.min(start + pageSize, rows.length)
  const table = node('table')
  table.setAttribute('aria-label', title)
  const header = table.createTHead().insertRow()
  for (const field of fields) {
    const th = node('th', field)
    th.scope = 'col'
    header.append(th)
  }
  const body = table.createTBody()
  for (const row of rows.slice(start, end)) {
    const tr = body.insertRow()
    row.forEach((value, index) => {
      const cell = tr.insertCell()
      const field = fields[index]
      if (['初回開始順', '発行時の初回開始順', '開始可能候補と理由', '参照内容', '設問', 'メモ', '回答原文', 'エラー別の判定', '理由コード', 'エラーコード', '回答', '概念ID'].includes(field)) cell.className = 'long'
      else if (field.endsWith('ID') || field.endsWith('版')) cell.className = 'identifier'
      else cell.className = 'short'
      if (index === 0 && !participant.value) {
        const link = node('button', value, 'id-link')
        link.onclick = () => {
          participant.value = value
          if (current.id === 'comparison' && [...kind.options].some(o => o.value === 'route-history')) kind.value = 'route-history'
          selectParticipant()
          participant.focus()
        }
        cell.append(link)
      } else if (['合否', '状態', '提出状況', 'アンケート'].includes(fields[index]) && value) {
        const positive = ['合格', '完了', '提出済み', '数値回答'].includes(value)
        cell.append(node('span', value, positive ? 'badge positive' : 'badge'))
      } else {
        cell.textContent = value === '' || value == null ? '—' : value
      }
    })
  }
  const wrapper = node('div', null, 'table-wrap')
  wrapper.tabIndex = 0
  wrapper.setAttribute('role', 'region')
  wrapper.setAttribute('aria-label', title)
  wrapper.append(table)
  element('table').replaceChildren(rows.length ? wrapper : node('p', '該当する記録はありません。', 'empty'))
  element('pages').hidden = rows.length <= pageSize
  element('range').textContent = (start + 1) + '〜' + end + ' / ' + rows.length + '件'
  element('prev').disabled = !page
  element('next').disabled = end >= rows.length
}

function redraw() {
  const choice = Object.fromEntries(Object.entries(filters).map(([key, select]) => [key, select.value]))
  const { ids, rows } = scope(data.tables, choice, participant.value)
  replaceOptions(participant, ids, '全参加者（' + ids.length + '人）')
  const list = reports(rows)
  current = list.find(item => item.id === kind.value) ?? list[0]
  kind.replaceChildren(...list.map(item => new Option(item.title + '（' + item.rows.length + '）', item.id)))
  kind.value = current.id
  element('menu').replaceChildren(...list.map(item => {
    const button = node('button', item.title)
    button.setAttribute('aria-pressed', String(item === current))
    button.append(node('span', item.rows.length))
    button.onclick = () => {
      kind.value = item.id
      redraw()
      element('menu').querySelector('[aria-pressed=true]').focus({ preventScroll: true })
    }
    return button
  }))
  element('save-summary').onclick = null
  const totals = [['参加者', rows.participants.length, '人']]
  if (rows.visits) totals.push(['完了した履修', rows.visits.filter(r => r.completed === 'true').length, '件'])
  if (rows.events) totals.push(['確認テスト', rows.events.filter(r => r.kind === 'quiz').length, '回'],
    ['実践判定', rows.events.filter(r => r.kind === 'practice').length, '回'])
  const surveyCounts = node('small')
  if (rows.surveys) {
    const submitted = rows.surveys.filter(r => r.submitted === 'true').length
    totals.push(['アンケート提出', submitted, '人'])
    surveyCounts.textContent = '未発行 ' + (rows.participants.length - rows.surveys.length) +
      '人 ／ 未提出 ' + (rows.surveys.length - submitted) + '人'
  }
  if (rows.comments) totals.push(['自由記述あり', rows.comments.filter(r => r.feedback).length, '件'])
  element('totals').replaceChildren(...totals.map(([title, value, suffix]) => {
    const block = node('div')
    const count = node('dd', value)
    count.append(node('small', suffix))
    block.append(node('dt', title), count)
    if (title === 'アンケート提出') count.append(surveyCounts)
    return block
  }))
  clearScoring()
  if (current.id === 'reflections') {
    const sheet = scoringSheet(rows.reflections)
    element('scoring').hidden = false
    element('scoring-count').textContent = sheet.note
    element('save-scoring').disabled = !sheet.rows.length
    element('save-scoring').onclick = () => download(sheet)
  }
  element('title').replaceChildren(document.createTextNode(current.title), node('small', current.rows.length + '件'))
  clearMap()
  element('note').textContent = current.note
  if (current.id === 'route-map' && participant.value) {
    element('note').textContent = '左右の番号はそれぞれの記録順です。実線は推薦欄から開いた履修です。'
    if (rows.visits.some(v => v.recommendation_influence === 'yes')) {
      element('note').textContent += '紫の破線は単元一覧から開き、推薦が選択理由だと本人が答えた履修です。'
    }
    removeMap = renderRouteMap(element('route-map'), rows, participant.value)
  }
  element('download').disabled = !current.rows.length
  element('download').title = '選択した条件の全' + current.rows.length + '件を保存'
  element('questions').hidden = !['answers', 'revised'].includes(current.id)
  element('question-results').replaceChildren()
  if (!element('questions').hidden) {
    const allQuestions = summarize(rows, {}).questions
    const questions = current.id === 'revised' ? allQuestions.filter(isRevisedItem) : allQuestions
    showQuestions(questions)
    element('save-summary').disabled = !questions.length
    element('save-summary').onclick = () => download(questionReport(questions))
  }
  page = 0
  showPage()
}

function reset() {
  for (const select of Object.values(filters)) select.value = ''
  participant.value = ''
  kind.value = 'overview'
  element('versions').open = false
  redraw()
}

function clearScoring() {
  element('scoring').hidden = true
  element('scoring-count').textContent = ''
  element('save-scoring').onclick = null
}

function clearMap() {
  removeMap?.()
  removeMap = undefined
  element('route-map').replaceChildren()
}

function clear() {
  clearMap()
  clearScoring()
  revision++
  data = current = undefined
  source = ''
  element('connect').textContent = 'Supabaseから取得'
  element('save-summary').onclick = null
  element('download').title = ''
  for (const id of ['manifest', 'status', 'failure', 'table', 'question-results', 'menu', 'totals', 'kind', 'participant', 'title', 'note', 'range']) {
    element(id).replaceChildren()
  }
  for (const select of Object.values(filters)) select.replaceChildren()
  element('intro').textContent = '研究データを取得'
  element('welcome').hidden = element('folder-help').hidden = false
  element('results').hidden = element('clear').hidden = element('failure').hidden = true
}

async function load(files, folder, demo = false) {
  const token = ++revision
  element('status').textContent = '読み込み中…'
  element('failure').hidden = true
  try {
    const { bundles, ignored } = await loadSelection(files, folder)
    if (token !== revision) return
    const previous = source === 'csv' && !demo ? data.bundles : []
    const retained = previous.filter(old => !bundles.some(item => item.family === old.family))
    display([...retained, ...bundles], demo ? 'sample' : 'csv', ignored)
  } catch (error) {
    if (token !== revision) return
    element('status').textContent = data ? '読み込みに失敗しました。下の結果は変更前のデータです。' : ''
    element('failure').textContent = error.message
    element('failure').hidden = false
  }
}

for (const id of ['folder', 'files']) {
  const input = element(id)
  element('choose-' + id).onclick = () => input.click()
  input.onchange = () => {
    const files = [...input.files]
    input.value = ''
    if (files.length) load(files, id === 'folder')
  }
}
element('sample').onclick = () => load(sampleFiles(true), true, true)
element('clear').onclick = () => {
  clear()
  element('choose-folder').focus()
}
element('reset').onclick = reset
for (const select of Object.values(filters)) select.onchange = () => {
  participant.value = ''
  redraw()
}
function selectParticipant() {
  if (participant.value && kind.value === 'overview') {
    if (data.tables.visits) kind.value = 'route-map'
    else if ([...kind.options].some(o => o.value === 'units')) kind.value = 'units'
  }
  redraw()
}
participant.onchange = selectParticipant
kind.onchange = redraw
element('prev').onclick = () => { page--; showPage() }
element('next').onclick = () => { page++; showPage() }
element('download').onclick = () => download(current)
function download(report) {
  const url = URL.createObjectURL(new Blob([toCsv(report)], { type: 'text/csv;charset=utf-8' }))
  const link = node('a')
  link.href = url
  link.download = (source === 'sample' ? 'sample-' : 'research-') + report.id + '-' + (participant.value ? 'individual' : 'group') + '.csv'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function display(bundles, mode, ignored = 0) {
  const next = combine(bundles)
  clear()
  data = next
  source = mode
  element('versions').hidden = !data.tables.visits
  if (data.tables.visits) {
    for (const [field, values] of Object.entries(visitVersions(data.tables))) replaceOptions(filters[field], values, 'すべて')
  }
  const titles = { sample: 'サンプル表示中（架空のデータ）', csv: 'CSVを読み込み済み', online: 'Supabaseから取得済み' }
  const messages = {
    sample: 'データを取得するかCSVを開くとサンプルは消えます。',
    csv: '別の種類のCSVは追加し、同じ種類は入れ替えます。',
    online: '取得時点の記録です。CSVを開くと、この取得結果は置き換わります。',
  }
  if (mode === 'online') element('connect').textContent = 'Supabaseから再取得'
  element('intro').textContent = titles[mode]
  element('manifest').textContent = bundles.map(b => b.version + '　' + (b.exportedAt || '個別CSV・出力日時不明')).join('\n')
  element('status').textContent = messages[mode] + (ignored ? ' 対象外の' + ignored + 'ファイルを除外しました。' : '')
  element('welcome').hidden = element('folder-help').hidden = true
  element('results').hidden = element('clear').hidden = false
  reset()
}

const dialog = element('login')
const submit = element('fetch-data')
const message = element('login-message')
const password = element('password')
const email = element('email')
let pending

function busy(active) {
  for (const field of [email, password, element('options'), submit]) field.disabled = active
  submit.textContent = active ? '取得中…' : '認証して取得'
}

element('connect').onclick = async () => {
  const token = ++revision
  message.hidden = true
  submit.disabled = true
  element('destination').textContent = '接続先を確認中…'
  dialog.showModal()
  email.focus()
  try {
    const origin = await destination()
    if (token !== revision) return
    if (!origin) {
      element('destination').textContent = '接続先が未設定です。SupabaseのURLと公開用キーを設定して閲覧サーバーを再起動してください。'
      return
    }
    element('destination').textContent = '接続先　' + origin
    submit.disabled = false
  } catch {
    element('destination').textContent = '閲覧サーバーに接続できません。再起動してください。'
  }
}

function cancelLogin() {
  revision++
  pending?.abort()
  pending = undefined
  email.value = password.value = ''
  busy(false)
  dialog.close()
}

element('cancel').onclick = cancelLogin
dialog.oncancel = event => {
  event.preventDefault()
  cancelLogin()
}

element('sign-in').onsubmit = async event => {
  event.preventDefault()
  if (submit.disabled) return
  const families = new FormData(event.currentTarget).getAll('family')
  if (!families.length) {
    message.textContent = '取得するデータを1つ以上選んでください。'
    message.hidden = false
    return
  }
  clear()
  const token = revision
  message.hidden = true
  pending = new AbortController()
  busy(true)
  try {
    const request = snapshot({ email: email.value, password: password.value, families }, pending.signal)
    password.value = ''
    const result = await request
    if (token !== revision) return
    if (!result.bundles) {
      message.textContent = result.message
      message.hidden = false
      return
    }
    display(result.bundles, 'online')
    email.value = ''
    dialog.close()
  } catch {
    if (token !== revision) return
    message.textContent = '取得できませんでした。閲覧サーバーと接続先を確認してください。'
    message.hidden = false
  } finally {
    if (token === revision || !dialog.open) {
      pending = undefined
      password.value = ''
      busy(false)
      if (dialog.open) password.focus()
    }
  }
}

// A cached history entry must not restore a researcher's workspace.
window.addEventListener('pagehide', () => {
  cancelLogin()
  clear()
})
