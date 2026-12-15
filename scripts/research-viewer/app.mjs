import { destination, snapshot } from './transport.mjs'
import { combine, loadSelection } from './dataset.mjs'
import { answerStates, summarize, visitVersions } from './summary.mjs'
import { reports, scope, scoringSheet, toCsv, questionReport, isRevisedItem } from './reports.mjs'
import { renderRouteMap } from './route-map.mjs'
import { sampleFiles } from './sample.mjs'
import { dimensions, inspectionReport, selectionReport } from './insights.mjs'
import { action, dataTable, dimensionPicker, node, selectField, showInspection, showMembers, showProfile } from './analysis-ui.mjs'
import { analysisReports, csvArchive } from './analysis-export.mjs'
import { renderFigures, renderRouteExport } from './figures.mjs'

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

const excluded = new Set()
let dimension = 'reason'
let preview = 'participants'
let backToSelection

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
  const select = current.groups ? (_, index) => {
    const group = current.groups[start + index]
    const scopeId = participant.value
    showMembers(element('selection-detail'), group, member => {
      backToSelection = { scopeId, group: group.label, start: page }
      participant.value = member.participant_id
      kind.value = 'route-map'
      redraw()
      const target = [...element('route-map').querySelectorAll('.route-option')].find(el =>
        el.dataset.displayId === member.display_id && el.dataset.nodeId === member.node_id)
      if (target) {
        target.open = true
        target.querySelector('summary').focus()
      } else element('title').focus()
    })
  } : fields[0] === '参加者ID' && !participant.value ? value => {
    participant.value = value
    if (kind.value === 'comparison' && [...kind.options].some(o => o.value === 'route-history')) kind.value = 'route-history'
    selectParticipant()
    participant.focus()
  } : null
  element('table').replaceChildren(dataTable({ title, fields, rows: rows.slice(start, end) }, select))
  element('pages').hidden = rows.length <= pageSize
  element('range').textContent = rows.length ? (start + 1) + '〜' + end + ' / ' + rows.length + '件' : ''
  element('prev').disabled = !page
  element('next').disabled = end >= rows.length
}

function selectionConditions(choice) {
  return {
    出力元: { sample: '架空データ', online: 'Supabase', csv: 'CSV' }[source],
    対象: participant.value ? '個人' : '全体', 除外人数: String(excluded.size),
    アンケート版: choice.survey_version || 'すべて', 推薦ルート版: choice.route_version || 'すべて',
    教材カタログ版: choice.catalog_version || 'すべて', エラーデータ版: choice.data_version || 'すべて',
  }
}

function showMenu(base, rows) {
  const list = [base[0], inspectionReport(rows),
    { ...base[0], id: 'profile', title: '参加者別の分析', note: participant.value
      ? '読み込んだ記録を項目別に表示します。各設問の対象は「アンケートの参照先」で確認できます。'
      : '参加者IDを選ぶと、診断から履修、テスト、アンケートまでをまとめて確認できます。' }]
  if (rows.visits) list.push(base.find(r => r.id === 'route-map'), {
    id: 'selection', title: '推薦と選択の集計',
    note: '開始可能な候補と、対応する履修を集計します。集計行の左端から、該当する提示を確認できます。',
  })
  if (rows.visits || rows.activity) list.push({ id: 'figures', title: '図表の作成', note: '参加者IDを含まない図を保存します。少人数の内訳や個別の経路を公開するときは、再識別の可能性を確認してください。' })
  list.push({ id: 'archive', title: '分析用CSV', note: '下の表で内容を確認できます。一括保存には列説明書と絞り込み条件も含まれます。仮名IDを含むため、保護された場所に保存してください。' },
    ...base.slice(1).filter(r => r.id !== 'route-map'))
  current = list.find(item => item.id === kind.value) ?? list[0]
  const count = item => item.rows ? '（' + item.rows.length + '）' : ''
  kind.replaceChildren(...list.map(item => new Option(item.title + count(item), item.id)))
  kind.value = current.id
  element('menu').replaceChildren(...list.map(item => {
    const button = node('button', item.title)
    button.setAttribute('aria-pressed', String(item === current))
    if (item.rows) button.append(node('span', item.rows.length))
    if (item.id === 'archive') button.className = 'last-analysis'
    button.onclick = () => {
      kind.value = item.id
      redraw()
      element('menu').querySelector('[aria-pressed=true]').focus({ preventScroll: true })
    }
    return button
  }))
}

function showTotals(rows) {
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
}

function showSelections(tools, rows, conditions, view) {
  const result = rows.visits && selectionReport(rows, dimension)
  if (result && (view === 'selection' || result.available)) tools.append(dimensionPicker(dimension, value => {
    dimension = value
    redraw()
    tools.querySelector('.dimensions [aria-pressed=true]').focus({ preventScroll: true })
  }))
  if (view === 'figures') {
    renderFigures(tools, rows, { ...conditions, 集計軸: dimensions[dimension] }, result?.groups)
    const chartType = tools.querySelector('select')
    const picker = tools.querySelector('.dimensions')
    if (chartType && picker && result.groups.length) {
      chartType.addEventListener('change', () => { picker.hidden = chartType.selectedIndex !== 0 })
    }
  } else {
    current = result
    tools.append(node('p', '提示 ' + result.displays + '回　開始可能 ' + result.available + '件　前提待ち ' + result.waiting +
      '件　／　対応する履修 ' + result.linked + '件　その他の履修 ' + result.unmatched + '件', 'scope-line'))
    tools.append(node('p', (dimension === 'phase' ? '照合できた履修だけを集計します。' :
      '実人数は提示された人数です。「対応なし」は履修の紐付けがない候補で、拒否とは限りません。') +
      '推薦欄と一覧の各列は履修件数です。' + (dimension === 'reason' ? '複数の理由がある候補は各行に含まれるため、行を合算できません。' : '')))
  }
}

function showArchive(tools, rows, conditions) {
  const files = analysisReports(rows, { ...conditions, 対象人数: String(rows.participants.length),
    読込データ: element('manifest').textContent, 版の条件: '参加者を絞り込み、該当者の履歴全体を収録' })
  current = files.find(f => f.id === preview) ?? files[0]
  preview = current.id
  const bar = node('div', null, 'line archive-controls')
  bar.append(selectField('CSVプレビュー', Object.fromEntries(files.map(f => [f.id, f.title + '（' + f.rows.length + '行）'])), preview, id => {
    preview = id
    redraw()
    tools.querySelector('select').focus({ preventScroll: true })
  }))
  const error = node('p', '', 'check-warning')
  error.setAttribute('role', 'alert')
  const zip = action('CSV一式を保存（ZIP）', () => {
    try {
      saveBlob(csvArchive(files), 'analysis', 'zip')
    } catch {
      error.textContent = '一括保存に失敗しました。対象を絞るか、表示中の表を個別に保存してください。'
    }
  }, 'primary')
  zip.disabled = !rows.participants.length
  bar.append(zip)
  tools.append(bar, error)
}

function showRoute(tools, rows, conditions) {
  element('note').textContent = '左右の番号はそれぞれの記録順です。実線は推薦欄から開いた履修です。候補・履修を開くと詳細を確認できます。'
  if (rows.visits.some(v => v.recommendation_influence === 'yes')) {
    element('note').textContent += '紫の破線は単元一覧から開き、推薦が選択理由だと本人が答えた履修です。'
  }
  if (backToSelection) tools.append(action('← 集計の明細に戻る', () => {
    const { scopeId, group, start } = backToSelection
    participant.value = scopeId
    kind.value = 'selection'
    redraw()
    page = start
    showPage()
    const link = [...element('table').querySelectorAll('button')].find(el => el.textContent === group)
    link?.click()
  }))
  renderRouteExport(tools, rows, participant.value, conditions)
  removeMap = renderRouteMap(element('route-map'), rows, participant.value)
}

function redraw() {
  const choice = Object.fromEntries(Object.entries(filters).map(([key, select]) => [key, select.value]))
  const { ids, rows } = scope(data.tables, choice, participant.value, excluded)
  replaceOptions(participant, ids, '全参加者（' + ids.length + '人）')
  const conditions = selectionConditions(choice)
  const base = reports(rows)
  showMenu(base, rows)
  showTotals(rows)
  element('save-summary').onclick = null
  clearScoring()
  if (current.id === 'reflections') {
    const sheet = scoringSheet(rows.reflections)
    element('scoring').hidden = false
    element('scoring-count').textContent = sheet.note
    element('save-scoring').disabled = !sheet.rows.length
    element('save-scoring').onclick = () => download(sheet)
  }
  const view = current.id
  if (view !== 'route-map' || !participant.value) backToSelection = undefined
  const tools = element('analysis-tools')
  clearMap()
  tools.replaceChildren()
  element('selection-detail').replaceChildren()
  element('note').textContent = current.note
  element('title').textContent = current.title
  const individual = view === 'profile' && participant.value
  const tabular = view !== 'figures' && !individual
  if (view === 'inspection') showInspection(tools, current, rows)
  if (view === 'selection' || view === 'figures') showSelections(tools, rows, conditions, view)
  if (view === 'archive') showArchive(tools, rows, conditions)
  if (individual) {
    showProfile(tools, base, participant.value, parent => {
      removeMap = renderRouteMap(parent, rows, participant.value)
    })
  }
  if (view === 'route-map' && participant.value) showRoute(tools, rows, conditions)
  element('download').hidden = !tabular
  element('download').disabled = !current.rows?.length
  element('download').title = tabular ? '選択した条件の全' + current.rows.length + '件を保存' : ''
  if (tabular) element('title').append(node('small', current.rows.length + '件'))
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
  element('table').replaceChildren()
  element('pages').hidden = true
  if (tabular) showPage()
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
  data = current = backToSelection = undefined
  excluded.clear()
  dimension = 'reason'
  preview = 'participants'
  element('exclusions').open = false
  for (const id of ['analysis-tools', 'selection-detail', 'exclude-list', 'excluded-count']) element(id).replaceChildren()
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
    const keepSelection = retained.some(b => b.family === 'analysis')
    display([...retained, ...bundles], demo ? 'sample' : 'csv', ignored, keepSelection)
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
  backToSelection = undefined
  participant.value = ''
  redraw()
}
function selectParticipant() {
  backToSelection = undefined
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
  saveBlob(new Blob([toCsv(report)], { type: 'text/csv;charset=utf-8' }), report.id, 'csv')
}

function saveBlob(blob, id, extension) {
  const url = URL.createObjectURL(blob)
  const link = node('a')
  link.href = url
  link.download = (source === 'sample' ? 'sample-' : 'research-') + id + '-' + (participant.value ? 'individual' : 'group') + '.' + extension
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function syncExclusions() {
  element('excluded-count').textContent = excluded.size + '人'
  element('include-all').disabled = excluded.size === 0
  element('exclusions').classList.toggle('has-exclusions', excluded.size > 0)
}

element('include-all').onclick = () => {
  excluded.clear()
  for (const input of element('exclude-list').querySelectorAll('input')) input.checked = false
  syncExclusions()
  redraw()
}

function display(bundles, mode, ignored = 0, keepSelection = false) {
  const next = combine(bundles)
  const retained = keepSelection ? new Set(excluded) : new Set()
  clear()
  data = next
  source = mode
  for (const { participant_id: id } of data.tables.participants) {
    const label = node('label')
    const input = node('input')
    input.type = 'checkbox'
    input.autocomplete = 'off'
    if (retained.has(id)) {
      excluded.add(id)
      input.checked = true
    }
    input.onchange = () => {
      if (input.checked) excluded.add(id)
      else excluded.delete(id)
      if (participant.value === id) participant.value = ''
      backToSelection = undefined
      syncExclusions()
      redraw()
    }
    label.append(input, id)
    element('exclude-list').append(label)
  }
  syncExclusions()
  element('versions').hidden = !data.tables.visits
  if (data.tables.visits) {
    for (const [field, values] of Object.entries(visitVersions(data.tables))) replaceOptions(filters[field], values, 'すべて')
  }
  const titles = { sample: 'サンプル表示中（架空のデータ）', csv: 'CSVを読み込み済み', online: 'Supabaseから取得済み' }
  const messages = {
    sample: '旧票と一覧の回答は表示例として組み合わせています。実際に一覧の回答を記録するのは新規同意 /7 の人だけです。データを取得するかCSVを開くとサンプルは消えます。',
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
