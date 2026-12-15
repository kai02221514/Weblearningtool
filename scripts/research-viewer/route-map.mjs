import { influenceLabel, label, units } from './reports.mjs'
import { groupRows } from './summary.mjs'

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

export function renderRouteMap(parent, rows, participant) {
  const personal = records => records.filter(r => r.participant_id === participant)
  const chart = node('div', 'route-chart')
  const displays = lane(chart, personal(rows.displays), 'display_sequence', '提示された候補', 'route-offered')
  const visits = lane(chart, personal(rows.visits), 'visit_sequence', '実際に開いた順', 'route-actual')
  const options = groupRows(personal(rows.candidates), r => r.display_id)
  const sources = new Map()
  for (const { record: display, card } of displays) {
    const candidates = options.get(display.display_id) ?? []
    const heading = node('div', 'route-caption', '提示 ' + display.display_sequence)
    card.append(heading)
    if (!candidates.length) card.append(node('p', 'route-empty', '候補なし'))
    const available = new Map()
    sources.set(display.display_id, available)
    for (const c of candidates.sort((a, b) => +a.position - +b.position)) {
      const item = node('div', 'route-option')
      item.append(node('span', 'route-rank', c.position + '位'), unitName(c.node_id))
      if (c.startable === 'true') {
        available.set(c.node_id, { item, display, rank: c.position })
      } else {
        item.append(node('span', 'route-tag', '前提待ち'))
      }
      card.append(item)
    }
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
    const source = sources.get(direct ? v.display_id : v.list_display_id)?.get(v.node_id)
    let entry = label(v.entry) + 'から'
    const position = source ? '提示 ' + source.display.display_sequence + ' の' + source.rank + '位' : '照合不可'
    if (direct) entry = source ? position + 'から' : '推薦から（照合不可）'
    if (answer) entry += '（' + position + '）'
    if (source && (direct || answer === 'yes')) {
      const mark = direct ? 'route-chosen' : 'route-reported'
      if (!source.item.classList.contains(mark)) {
        source.item.classList.add(mark)
        source.item.append(node('span', direct ? 'route-tag' : 'route-tag route-reported', direct ? '選択' : '一覧・本人申告'))
      }
      links.push([source.item, card, !direct])
    }
    const foot = node('div', 'route-meta', entry)
    foot.append(node('span', v.completed === 'true' ? 'badge positive' : 'badge', v.completed === 'true' ? '完了' : '未完了'))
    card.append(heading, unitName(v.node_id), foot)
    if (answer) card.append(node('div', 'route-meta', '推薦が選択理由（本人申告）　' + influenceLabel(answer)))
  }
  parent.append(node('h3', 'route-person', participant), chart)
  if (links.length) return connect(chart, links)
}
