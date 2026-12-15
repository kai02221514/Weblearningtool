import { influenceLabel, label, units } from './reports.mjs'
import { groupRows, repairSummary } from './summary.mjs'
import { matchRecommendations, reasonLabels } from './recommendation.mjs'

function node(tag, className, text) {
  const el = document.createElement(tag)
  el.className = className
  if (text != null) el.textContent = text
  return el
}

function svgNode(tag, attributes = {}) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value)
  return el
}

function connect(chart, links) {
  const svg = svgNode('svg', { 'aria-hidden': true })
  chart.append(svg)
  const draw = () => {
    const bounds = chart.getBoundingClientRect()
    const paths = document.createDocumentFragment()
    for (const [from, to, reported] of links) {
      const a = from.getBoundingClientRect()
      const b = to.getBoundingClientRect()
      const x = a.right - bounds.left
      const y = a.top + a.height / 2 - bounds.top
      const end = b.left - bounds.left
      const target = b.top + b.height / 2 - bounds.top
      const middle = (x + end) / 2
      const style = reported ? { class: 'route-reported' } : {}
      paths.append(svgNode('path', { ...style, d: `M${x} ${y} C${middle} ${y} ${middle} ${target} ${end} ${target}` }),
        svgNode('circle', { ...style, cx: x, cy: y, r: 3 }), svgNode('circle', { ...style, cx: end, cy: target, r: 3 }))
    }
    svg.replaceChildren(paths)
  }
  draw()
  const observer = new ResizeObserver(draw)
  observer.observe(chart)
  for (const card of chart.querySelectorAll('.route-step')) observer.observe(card)
  return () => observer.disconnect()
}

function lane(chart, records, field, title, style) {
  const column = node('section', 'route-lane ' + style)
  const heading = node('h3', '', title)
  heading.append(node('span', '', records.length + '回'))
  column.append(heading)
  chart.append(column)
  if (!records.length) {
    column.append(node('p', 'route-empty', '記録なし'))
    return []
  }
  records.sort((a, b) => +a[field] - +b[field])
  if (!records.every((record, i) => +record[field] === i + 1)) {
    column.append(node('p', 'route-empty', '順序を確認できません。明細で各記録を確認してください。'))
    return []
  }
  const list = node('ol', 'route-steps')
  column.append(list)
  return records.map(record => {
    const card = node('li', 'route-step')
    list.append(card)
    return { record, card }
  })
}

function unitName(id) {
  const name = node('strong', 'route-unit', units.get(id) ?? id)
  if (units.has(id)) name.append(node('code', '', id))
  return name
}

function detailList(entries) {
  const list = node('dl', 'route-detail')
  for (const [title, value] of entries) {
    if (value) list.append(node('dt', '', title), node('dd', '', value))
  }
  return list
}

function changes(c, previous) {
  if (!previous) return []
  const prior = previous.find(row => row.node_id === c.node_id)
  if (!prior) return ['前回は候補外']
  const result = []
  if (prior.position !== c.position) result.push(prior.position + '位 → ' + c.position + '位')
  const before = reasonLabels(prior)
  const now = reasonLabels(c)
  if (before.length !== now.length || before.some(reason => !now.includes(reason))) result.push('理由変更')
  if (prior.startable !== c.startable) result.push(c.startable === 'true' ? '開始可能に変更' : '前提待ちに変更')
  return result
}

function candidateCard(c, display, previous, matches) {
  const item = node('details', 'route-option')
  item.dataset.displayId = display.display_id
  item.dataset.nodeId = c.node_id
  item.tabIndex = -1
  const summary = node('summary', 'route-summary')
  const title = node('span', 'route-option-title')
  title.append(node('span', 'route-rank', c.position + '位'), unitName(c.node_id))
  if (c.startable !== 'true') title.append(node('span', 'route-tag', '前提待ち'))
  if (matches.some(v => v.entry === 'recommendation')) {
    item.classList.add('route-chosen')
    title.append(node('span', 'route-tag', '選択'))
  }
  if (matches.some(v => v.recommendation_influence === 'yes')) {
    title.append(node('span', 'route-tag route-reported', '一覧・本人申告'))
  }
  const reasons = node('span', 'route-reasons')
  if (c.startable === 'true') {
    for (const reason of reasonLabels(c)) reasons.append(node('span', '', reason))
  }
  const difference = changes(c, previous)
  if (difference.length) reasons.append(node('span', 'route-change', difference.join('・')))
  summary.append(title, reasons)

  const prior = previous?.find(row => row.node_id === c.node_id)
  const visits = matches.map(v => '履修 ' + v.visit_sequence + '　' +
    (v.entry === 'recommendation' ? '推薦欄から' : '単元一覧から・本人申告「' + influenceLabel(v.recommendation_influence) + '」'))
  item.append(summary, detailList([
    ['開始可否', c.startable === 'true' ? '開始可能' : '前提待ち'],
    ['前回の提示', prior && prior.position + '位　' + reasonLabels(prior).join('・')],
    ['対応する履修', visits.join('、') || '紐付けなし'],
    ['理由コード', JSON.parse(c.reason_codes || '[]').join('、') || '記録なし'],
    ['表示ID', display.display_id],
  ]))
  return item
}

function visitDetails(rows, personal) {
  const events = personal(rows.events).sort((a, b) => +a.event_sequence - +b.event_sequence)
  const byVisit = records => groupRows(records, r => r.visit_id)
  const attempts = byVisit(events)
  const times = byVisit(personal(rows.activity))
  const stages = byVisit(personal(rows.visit_stages))
  const practices = events.filter(e => e.kind === 'practice')
  const corrections = groupRows(repairSummary(personal(rows.visits), practices).details, r => r.visit)
  const absent = rows.events ? '記録なし' : '未読込'

  return (v, candidate) => {
    const records = attempts.get(v.visit_id) ?? []
    const tests = records.filter(e => e.kind === 'quiz')
    const practice = records.filter(e => e.kind === 'practice')
    const seconds = times.get(v.visit_id)?.reduce((sum, row) => sum + Math.round(+row.seconds * 1000), 0)
    const duration = seconds == null ? rows.activity ? '記録なし' : '未読込' : seconds / 1000 + '秒'
    const scores = tests.map(e => e.score + '/' + e.max_score + (e.passed === 'true' ? ' 合格' : ' 不合格'))
    const count = practice.length ? practice.length + '回' : absent
    const details = node('details', 'route-outcome')
    const summary = node('summary', 'route-summary')
    summary.append(node('span', '', (tests.length > 1 ? '直近のテスト ' : 'テスト ') + (scores.at(-1) ?? absent)),
      node('span', '', '実践判定 ' + count), node('span', '', '計測 ' + duration))
    const outcomes = corrections.get(v.visit_id)?.map(r => r.code + '　' + r.main)
    details.append(summary, detailList([
      ['推薦理由', candidate && reasonLabels(candidate).join('・')],
      ['到達記録', stages.get(v.visit_id)?.map(r => label(r.stage)).join('・') || (rows.visit_stages ? '記録なし' : '未読込')],
      ['確認テスト', scores.join(' → ') || absent],
      ['実践判定', count],
      ['同一履修内の修正', outcomes?.join('、')],
      ['計測時間', duration],
      ['履修ID', v.visit_id],
    ]))
    return details
  }
}

export function renderRouteMap(parent, rows, participant) {
  const personal = (records = []) => records.filter(r => r.participant_id === participant)
  const chart = node('div', 'route-chart')
  const displays = lane(chart, personal(rows.displays), 'display_sequence', '提示された候補', 'route-offered')
  const visits = lane(chart, personal(rows.visits), 'visit_sequence', '実際に開いた順', 'route-actual')
  const candidates = personal(rows.candidates)
  const options = groupRows(candidates, r => r.display_id)
  const { byCandidate, byVisit } = matchRecommendations({ candidates, visits: visits.map(v => v.record) })
  const outcome = visitDetails(rows, personal)
  const sources = new Map()
  let previous
  for (const { record: display, card } of displays) {
    const current = options.get(display.display_id) ?? []
    const heading = node('div', 'route-caption', '提示 ' + display.display_sequence)
    card.append(heading)
    if (!current.length) card.append(node('p', 'route-empty', '候補なし'))
    for (const c of current.sort((a, b) => +a.position - +b.position)) {
      const item = candidateCard(c, display, previous, byCandidate.get(c))
      sources.set(c, { item, display, rank: c.position })
      card.append(item)
    }
    previous = current
  }

  const seen = new Set()
  const links = []
  for (const { record: v, card } of visits) {
    const heading = node('div', 'route-caption', '履修 ' + v.visit_sequence)
    const revisit = seen.has(v.node_id)
    heading.append(node('span', revisit ? 'route-revisit' : '', revisit ? '再訪' : '初回'))
    seen.add(v.node_id)
    const direct = v.entry === 'recommendation'
    const answer = v.entry === 'list' && v.recommendation_influence
    const candidate = byVisit.get(v)
    const source = sources.get(candidate)
    let entry = label(v.entry) + 'から'
    const position = source ? '提示 ' + source.display.display_sequence + ' の' + source.rank + '位' : '照合不可'
    if (direct) entry = source ? position + 'から' : '推薦から（照合不可）'
    if (answer) entry += '（' + position + '）'
    if (source && (direct || answer === 'yes')) links.push([source.item, card, !direct])
    const foot = node('div', 'route-meta', entry)
    foot.append(node('span', v.completed === 'true' ? 'badge positive' : 'badge', v.completed === 'true' ? '完了' : '未完了'))
    card.append(heading, unitName(v.node_id), foot)
    if (answer) card.append(node('div', 'route-meta', '推薦が選択理由（本人申告）　' + influenceLabel(answer)))
    card.append(outcome(v, candidate))
  }
  parent.append(node('h3', 'route-person', participant), chart)
  if (links.length) return connect(chart, links)
}
