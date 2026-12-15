import { groupRows, summarize } from './summary.mjs'
import { influenceLabel, units } from './reports.mjs'
import { matchRecommendations, reasonLabels } from './recommendation.mjs'
import { node } from './analysis-ui.mjs'

const width = 960
const ink = '#18322e'
const muted = '#455e59'
const green = '#087563'
const purple = '#75459e'
const font = 'system-ui, "Hiragino Sans", "Yu Gothic", sans-serif'

function lines(value, capacity) {
  const rows = ['']
  let length = 0
  for (const c of String(value).replace(/\s+/gu, ' ')) {
    const size = /[a-z0-9 ./_-]/.test(c) ? 0.64 : 1
    if (length + size > capacity) {
      rows.push('')
      length = 0
    }
    rows[rows.length - 1] += c
    length += size
  }
  return rows
}

// One set of drawing instructions for inline SVG, standalone SVG and canvas.
// Replaying primitives avoids loading even a blob image under default-src 'none'.
function figure(title, count, conditions, subtitle) {
  const shapes = []
  function text(x, y, value, size = 15, fill = ink, weight = 400, anchor = 'start') {
    shapes.push(['text', { x, y, fill, 'font-size': size, 'font-weight': weight, 'text-anchor': anchor }, value])
  }
  function rect(x, y, width, height, fill) {
    shapes.push(['rect', { x, y, width, height, fill }])
  }
  function dot(x, y) {
    shapes.push(['circle', { cx: x, cy: y, r: 4, fill: ink }])
  }
  function link(d, reported) {
    shapes.push(['path', { d, fill: 'none', stroke: reported ? purple : green, 'stroke-width': 2,
      ...(reported ? { 'stroke-dasharray': '6 4' } : {}) }])
  }
  text(28, 44, title, 23, ink, 700)
  text(932, 44, '集計対象 ' + count + '人', 16, green, 700, 'end')
  let y = 75
  const context = Object.entries(conditions).filter(([key]) => !/ID/i.test(key)).map(([key, value]) => key + ' ' + value)
  for (const row of lines(context.join('　／　'), 63)) {
    text(28, y, row, 14, muted)
    y += 21
  }
  for (const row of lines(subtitle, 63)) {
    text(28, y, row, 14, muted)
    y += 21
  }
  rect(28, y, width - 56, 1, '#cbdad6')
  return { text, rect, dot, link, top: y + 28, finish(bottom) {
    const height = bottom + 20
    shapes.unshift(['rect', { x: 0, y: 0, width, height, fill: '#ffffff' }])
    return { shapes, height, title }
  } }
}

function asSvg({ title, shapes, height }) {
  const create = (tag, attrs) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value)
    return el
  }
  const svg = create('svg', { width, height, viewBox: '0 0 ' + width + ' ' + height,
    role: 'img', 'aria-label': title, 'font-family': font })
  for (const [tag, attrs, value] of shapes) {
    const el = create(tag, attrs)
    if (tag === 'text') el.textContent = value
    svg.append(el)
  }
  return svg
}

function asPng({ shapes, height }) {
  // Cap bitmap allocation for long histories, without cutting off any visits.
  const scale = Math.min(2, 16384 / height, Math.sqrt(16000000 / (width * height)))
  if (scale < 1) throw new Error('Figure too large')
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(width * scale)
  canvas.height = Math.ceil(height * scale)
  const ctx = canvas.getContext('2d')
  ctx.scale(scale, scale)
  for (const [tag, a, value] of shapes) {
    ctx.fillStyle = a.fill
    if (tag === 'rect') ctx.fillRect(a.x, a.y, a.width, a.height)
    if (tag === 'text') {
      ctx.font = a['font-weight'] + ' ' + a['font-size'] + 'px ' + font
      ctx.textAlign = a['text-anchor']
      ctx.fillText(value, a.x, a.y)
    }
    if (tag === 'circle') {
      ctx.beginPath()
      ctx.arc(a.cx, a.cy, a.r, 0, 2 * Math.PI)
      ctx.fill()
    }
    if (tag === 'path') {
      ctx.lineWidth = a['stroke-width']
      ctx.strokeStyle = a.stroke
      ctx.setLineDash(a['stroke-dasharray'] ? [6, 4] : [])
      ctx.stroke(new Path2D(a.d))
    }
  }
  return new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
}

function saveControls(parent, chart, name) {
  const controls = node('div', null, 'controls')
  const status = node('span')
  status.setAttribute('role', 'status')
  for (const type of ['png', 'svg']) {
    const button = node('button', type.toUpperCase() + 'で保存')
    button.type = 'button'
    button.onclick = async () => {
      button.disabled = true
      status.textContent = ''
      try {
        const blob = type === 'png' ? await asPng(chart) :
          new Blob([new XMLSerializer().serializeToString(asSvg(chart))], { type: 'image/svg+xml;charset=utf-8' })
        if (!blob) throw new Error('No image')
        const a = node('a')
        a.download = name + '.' + type
        a.href = URL.createObjectURL(blob)
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 1000)
      } catch {
        status.textContent = type === 'png' ? 'PNGの生成に失敗しました。SVGで保存してください。' : '図を保存できませんでした。'
      } finally {
        button.disabled = false
      }
    }
    controls.append(button)
  }
  controls.append(status)
  parent.append(controls)
}

const routeColors = [green, purple, '#93601b']
const scoreColors = ['#963b26', '#ad5811', '#536674', '#28629f', green]

function stacked(chart, y, counts, largest, colors, span = 470) {
  let x = 28
  chart.rect(x, y - 17, span, 23, '#ecf2f0')
  counts.forEach((n, i) => {
    const w = n / largest * span
    if (n) chart.rect(x, y - 17, w, 23, colors[i % colors.length])
    if (w > 12 + String(n).length * 9) chart.text(x + w / 2, y, n, 14, '#fff', 700, 'middle')
    x += w
  })
}

function recommendationChart(count, conditions, groups) {
  const listRecorded = groups[0].listRecorded !== false
  const note = '提示と照合できた履修の件数。単元一覧は推薦が選択理由だったかの本人申告。'
    + (listRecorded ? '' : 'このデータには本人申告の記録がありません。')
    + (conditions.集計軸 === '推薦理由' ? '複数の理由がある履修は理由ごとに集計。' : '')
  const chart = figure('推薦の選択経路別件数', count, conditions, note)
  const rows = groups.map(row => ({ name: row.label, counts: [row.direct, row.yes, row.no] }))
  const largest = rows.reduce((max, { counts }) => Math.max(max, counts[0] + counts[1] + counts[2]), 1)
  let y = chart.top
  chart.text(28, y, '履修件数（件）', 14, muted, 600)
  const centers = [582, 711, 856]
  const labels = listRecorded ? ['推薦欄', '一覧「はい」', '一覧「いいえ」'] : ['推薦欄']
  labels.forEach((s, i) => chart.text(centers[i], y, s, 15, routeColors[i], 700, 'middle'))
  y += 30
  for (const { name, counts } of rows) {
    for (const line of lines(name, 54)) {
      chart.text(28, y, line, 16, ink, 600)
      y += 24
    }
    stacked(chart, y, counts, largest, routeColors)
    labels.forEach((_, i) => chart.text(centers[i], y, counts[i], 16, routeColors[i], 700, 'middle'))
    y += 38
  }
  return chart.finish(y - 12)
}

function surveyChart(t, conditions, version, rows) {
  const issued = t.surveys.filter(s => s.survey_version === version).length
  const chart = figure('アンケート回答の分布', t.participants.length, conditions,
    version + ' 発行 ' + issued + '人。棒の長さは数値回答の人数。' +
    (rows.some(q => q.originLabel) ? 'エラー支援の設問は発行時に参照した由来別に集計。' : ''))
  let y = chart.top
  for (const questions of groupRows(rows, q => q.scale).values()) {
    const scale = questions[0].distribution
    let x = 28
    scale.forEach(({ value, label }, i) => {
      const legend = value + ' ' + label
      const space = legend.length * 14 + 32
      if (x + space > 932 && x > 28) { x = 28; y += 23 }
      chart.rect(x, y - 11, 12, 12, scoreColors[i % scoreColors.length])
      chart.text(x + 17, y, legend, 14, muted, 600)
      x += space
    })
    y += 31
    for (const q of questions) {
      const question = q.position + '　' + (q.originLabel ? '【' + q.originLabel + '】' : '') + q.question_text
      for (const line of lines(question, 54)) {
        chart.text(28, y, line, 16, ink, 600)
        y += 24
      }
      const counts = q.distribution.map(a => a.count)
      stacked(chart, y, counts, issued, scoreColors, 520)
      let left = 568
      for (const option of q.distribution) {
        const label = option.value + '点 ' + option.count + '人'
        const space = label.length * 11 + 14
        if (left > 568 && left + space > 946) { left = 568; y += 23 }
        chart.text(left, y, label, 14)
        left += space
      }
      y += 23
      const c = q.counts
      chart.text(28, y, '対象 ' + q.applicable + '人　数値回答 ' + c.answered + '人　未提出 ' + c.unsubmitted
        + '人　無回答 ' + c.unanswered + '人　未体験 ' + c.unseen + '人　対象外 ' + c.not_applicable + '人', 14, muted)
      y += 17
      chart.rect(28, y, 904, 1, '#dae6e2')
      y += 27
    }
  }
  return chart.finish(y - 20)
}

function timeChart(t, conditions) {
  const chart = figure('単元別の学習時間', t.participants.length, conditions,
    '再訪を含む1人・1単元ごとのアクティブ秒。棒は中央値、点は各人の合計。未計測を除外。負担と計測状況の確認用。')
  const records = groupRows(t.activity, a => a.node_id)
  const ids = new Set([...records.keys(), ...(t.visits ?? []).map(v => v.node_id)])
  const order = [...units.keys()]
  const timeRows = [...ids].sort((a, b) => order.indexOf(a) - order.indexOf(b)).map(id => {
    const people = groupRows(records.get(id) ?? [], a => a.participant_id)
    const values = [...people.values()].map(events =>
      events.reduce((sum, row) => sum + Math.round(Number(row.seconds) * 1000), 0) / 1000).sort((a, b) => a - b)
    return { id, values }
  })
  const largest = timeRows.reduce((max, row) => Math.max(max, row.values.at(-1) ?? 0), 1)
  let y = chart.top
  chart.text(28, y, '単元', 14, muted, 600)
  chart.text(244, y, '0 秒', 14, muted)
  chart.text(615, y, largest + ' 秒', 14, muted, 400, 'end')
  chart.text(684, y, '計測人数', 14, muted, 600, 'end')
  chart.text(772, y, '中央値（秒）', 14, muted, 600, 'end')
  chart.text(932, y, '最小〜最大（秒）', 14, muted, 600, 'end')
  y += 39
  for (const { id, values } of timeRows) {
    const n = values.length
    chart.text(28, y, units.get(id) ?? id, 15, ink, 600)
    chart.text(684, y, n + '人', 15, ink, 400, 'end')
    if (n) {
      const median = (values[Math.floor(n / 2)] + values[Math.floor((n - 1) / 2)]) / 2
      chart.rect(244, y - 16, 371, 21, '#ecf2f0')
      chart.rect(244, y - 16, median / largest * 371, 21, '#65c8b1')
      for (const sec of values) chart.dot(244 + sec / largest * 371, y - 6)
      chart.text(772, y, +median.toFixed(4), 15, green, 700, 'end')
      chart.text(932, y, values[0] + '〜' + values.at(-1), 15, ink, 400, 'end')
    } else {
      chart.text(244, y, '計測記録なし', 14, muted)
    }
    y += 43
  }
  return chart.finish(y - 19)
}

export function renderFigures(parent, t, conditions, groups) {
  const charts = new Map()
  const count = t.participants.length
  if (groups?.length) charts.set('推薦の選択経路別件数', () => recommendationChart(count, conditions, groups))
  const shared = { ...conditions }
  delete shared.集計軸
  if (t.surveys?.length) {
    const questions = summarize(t, {}).questions
    for (const [version, rows] of groupRows(questions, q => q.survey_version)) {
      charts.set('アンケート回答の分布　' + version, () => surveyChart(t, shared, version, rows))
    }
  }
  if (t.activity && (t.activity.length || t.visits?.length)) charts.set('単元別の学習時間', () => timeChart(t, shared))
  if (!charts.size) {
    parent.append(node('p', 'この条件で図にできる記録がありません。'))
    return
  }
  const bar = node('div', null, 'line')
  const select = node('select')
  select.setAttribute('aria-label', '図の種類')
  for (const name of charts.keys()) select.append(new Option(name, name))
  const plot = node('div', null, 'table-wrap')
  plot.tabIndex = 0
  plot.setAttribute('role', 'region')
  plot.setAttribute('aria-label', '図のプレビュー')
  const tools = node('div')
  bar.append(select, tools)
  parent.append(bar, plot)
  function draw() {
    const chart = charts.get(select.value)()
    plot.replaceChildren(asSvg(chart))
    tools.replaceChildren()
    saveControls(tools, chart, chart.title)
  }
  select.onchange = draw
  draw()
}

function routeChart(t, participant, conditions) {
  const personal = rows => rows.filter(r => r.participant_id === participant)
  const displays = personal(t.displays).sort((a, b) => +a.display_sequence - +b.display_sequence)
  const visits = personal(t.visits).sort((a, b) => +a.visit_sequence - +b.visit_sequence)
  const candidates = personal(t.candidates)
  const options = groupRows(candidates, c => c.display_id)
  const { byVisit } = matchRecommendations({ candidates, visits })
  const chart = figure('学習ルート比較', 1, conditions,
    '左右の番号は独立した記録順。実線は推薦欄からの選択。紫の破線は一覧からの選択で、推薦が理由と本人が回答した履修。')
  chart.text(28, chart.top, '提示された候補　' + displays.length + '回', 17, '#27589b', 700)
  chart.text(550, chart.top, '実際に開いた順　' + visits.length + '回', 17, green, 700)
  const start = chart.top + 16
  const positions = new Map()
  let y = start
  if (!displays.length) chart.text(28, y + 24, '記録なし', 14, muted)
  if (!visits.length) chart.text(550, y + 24, '記録なし', 14, muted)
  if (!displays.every((d, i) => +d.display_sequence === i + 1)) {
    chart.text(28, y + 24, '提示順を確認できません。')
    y += 32
  } else for (const d of displays) {
    chart.rect(28, y, 382, 31, '#ecf3ff')
    chart.text(40, y + 21, '提示 ' + d.display_sequence, 15, '#27589b', 700)
    y += 31
    const rows = options.get(d.display_id) ?? []
    if (!rows.length) {
      chart.text(40, y + 22, '候補なし', 14, muted)
      y += 32
    }
    for (const c of rows.sort((a, b) => +a.position - +b.position)) {
      const top = y
      chart.text(40, y + 22, c.position + '位　' + (units.get(c.node_id) ?? c.node_id), 15, ink, 600)
      if (c.startable !== 'true') chart.text(398, y + 22, '前提待ち', 14, muted, 400, 'end')
      y += 23
      if (c.startable === 'true') {
        for (const reason of lines(reasonLabels(c).join('・'), 25)) {
          chart.text(40, y + 19, reason, 14, muted)
          y += 21
        }
      }
      y += 9
      chart.rect(28, y, 382, 1, '#dae6e2')
      positions.set(c, { y: (top + y) / 2, order: d.display_sequence })
    }
    y += 17
  }

  const seen = new Set()
  const step = Math.max(110, (y - start) / Math.max(1, visits.length))
  let right = start
  if (!visits.every((v, i) => +v.visit_sequence === i + 1)) {
    chart.text(550, right + 24, '履修順を確認できません。')
    right += 32
  } else for (const v of visits) {
    chart.rect(550, right, 382, 31, '#e5f6f0')
    chart.text(562, right + 21, '履修 ' + v.visit_sequence + (seen.has(v.node_id) ? '　再訪' : '　初回'), 15, green, 700)
    seen.add(v.node_id)
    chart.text(920, right + 21, v.completed === 'true' ? '完了' : '未完了', 14, green, 600, 'end')
    chart.text(562, right + 55, units.get(v.node_id) ?? v.node_id, 16, ink, 600)
    const c = byVisit.get(v)
    const point = positions.get(c)
    const direct = v.entry === 'recommendation'
    const answer = influenceLabel(v.recommendation_influence)
    const source = direct ? '推薦欄' : v.entry === 'support' ? 'エラー支援' : '単元一覧'
    const reference = point ? '提示 ' + point.order + ' の' + c.position + '位' : '照合不可'
    const report = answer ? '　本人申告「' + answer + '」' : ''
    chart.text(562, right + 80, source + (direct || answer ? '　' + reference : '') + report, 14, muted)
    if (point && (direct || v.recommendation_influence === 'yes')) {
      chart.link('M410 ' + point.y + ' C480 ' + point.y + ' 480 ' + (right + 47) + ' 550 ' + (right + 47), !direct)
    }
    chart.rect(550, right + 93, 382, 1, '#dae6e2')
    right += step
  }
  return chart.finish(Math.max(y, right))
}

export function renderRouteExport(parent, t, participant, conditions) {
  if (!participant || ![...t.displays, ...t.visits].some(r => r.participant_id === participant)) return
  const chart = routeChart(t, participant, conditions)
  saveControls(parent, chart, '学習ルート比較')
}
