import { influenceLabel, label, units, usesCurrentTenMaterial } from './reports.mjs'
import { dimensions } from './insights.mjs'

export function node(tag, text, className) {
  const el = document.createElement(tag)
  if (text != null) el.textContent = text
  if (className) el.className = className
  return el
}

export function action(text, handler, className) {
  const button = node('button', text, className)
  button.onclick = handler
  return button
}

export function dataTable({ fields, rows, title }, selectRow) {
  if (!rows.length) return node('p', '該当する記録はありません。', 'empty')
  const table = node('table')
  table.setAttribute('aria-label', title)
  const header = table.createTHead().insertRow()
  for (const field of fields) {
    const th = node('th', field)
    th.scope = 'col'
    header.append(th)
  }
  const body = table.createTBody()
  for (const [rowIndex, row] of rows.entries()) {
    const tr = body.insertRow()
    row.forEach((value, index) => {
      const cell = tr.insertCell()
      const field = fields[index]
      if (['初回開始順', '発行時の初回開始順', '開始可能候補と理由', '参照内容', '設問', 'メモ', '回答原文', 'エラー別の判定', '理由コード', 'エラーコード', '回答', '概念ID', '説明'].includes(field)) cell.className = 'long'
      else if (field.endsWith('ID') || field.endsWith('版')) cell.className = 'identifier'
      else cell.className = 'short'
      if (index === 0 && selectRow) {
        cell.append(action(value, () => selectRow(value, rowIndex), 'id-link'))
      } else if (['合否', '状態', '提出状況', 'アンケート'].includes(field) && value) {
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
  return wrapper
}

export function selectField(label, items, current, onChange) {
  const field = node('label', label, 'field')
  const select = node('select')
  for (const [key, title] of Object.entries(items)) select.append(new Option(title, key))
  select.value = current
  select.onchange = () => onChange(select.value)
  field.append(select)
  return field
}

export function dimensionPicker(current, change) {
  const group = node('div', null, 'controls dimensions')
  group.setAttribute('role', 'group')
  group.setAttribute('aria-label', '推薦の集計軸')
  for (const [key, title] of Object.entries(dimensions)) {
    const item = action(title, () => change(key))
    item.setAttribute('aria-pressed', String(key === current))
    group.append(item)
  }
  return group
}

export function showMembers(parent, group, jump) {
  const heading = node('h3', group.label + 'の明細')
  heading.append(node('small', group.members.length + '件'))
  heading.tabIndex = -1
  parent.replaceChildren(heading)
  const more = action('続きを表示', append)
  let start = 0
  function append() {
    for (const member of group.members.slice(start, start + 25)) {
      const row = node('div', null, 'choice-row')
      const { sequence, participant_id, position, node_id, visits } = member
      const entries = visits.map(v => (v.visit_sequence ? '履修 ' + v.visit_sequence + '　' : '') +
        (v.entry === 'recommendation' ? '推薦欄から' : '一覧「' + influenceLabel(v.recommendation_influence) + '」'))
      row.append(node('span', participant_id), node('strong', units.get(node_id) ?? node_id),
        node('span', entries.join('、') || '対応なし'))
      if (sequence) row.append(action('提示 ' + sequence + '・' + position + '位を見る →', () => jump(member), 'id-link'))
      else row.append(node('span', '提示順不明・' + position + '位'))
      parent.append(row)
    }
    start += 25
    if (start < group.members.length) parent.append(more)
    else more.remove()
  }
  append()
  heading.focus()
}

export function showInspection(parent, report, t) {
  const counts = node('dl', null, 'check-counts')
  for (const [name, value] of report.totals) {
    const item = node('div')
    item.append(node('dt', name), node('dd', value + '人'))
    counts.append(item)
  }
  const names = { visits: '通常出力', diagnoses: '初回診断', events: 'テスト・実践', activity: '学習時間', reflections: '振り返り' }
  const unloaded = Object.keys(names).filter(k => !t[k]).map(k => names[k])
  const materials = (t.visits ?? []).filter(v => v.material_version)
  const surveys = new Set(t.surveys?.map(s => s.survey_version))
  parent.append(counts)
  if (unloaded.length) parent.append(node('p', '未読込　' + unloaded.join('、'), 'check-warning'))
  if (new Set(materials.map(v => v.material_version)).size > 1) {
    if (materials.every(usesCurrentTenMaterial)) {
      parent.append(node('p', '10章版の第6・10章は ten-v2、ほかの章は ten-v1 です。この組み合わせは通常の記録です。'))
    } else {
      parent.append(node('p', '複数の教材版を含みます。参加者ごとの版を確認してください。', 'check-warning'))
    }
  }
  if (surveys.size > 1) {
    parent.append(node('p', '複数の評価票版を含みます（' + [...surveys].sort().join('、') + '）。回答は版ごとに集計します。', 'check-warning'))
  }
  if (t.visits) parent.append(node('p', '時間記録のない履修と計測0秒、設問の無回答と対象外は別に表示します。未発行の場合、設問数は「—」です。'))
}

// Reuse the validated, participant-scoped reports so the detail and the
// corresponding CSV agree, including version-specific references.
export function showProfile(parent, reports, id, renderMap) {
  parent.append(node('h3', id, 'profile-id'))
  const byId = new Map(reports.map(report => [report.id, report]))
  function section(title, open) {
    const detail = node('details', null, 'profile-section')
    detail.open = open
    detail.append(node('summary', title))
    parent.append(detail)
    return detail
  }
  function part(key, columns, open = false) {
    const report = byId.get(key)
    if (!report) return
    const fields = columns?.filter(name => report.fields.includes(name)) ?? report.fields.slice(1)
    const rows = report.rows.map(row => fields.map(name => {
      const value = row[report.fields.indexOf(name)]
      if (name === '入口') return label(value)
      if (name === '単元') return units.get(value) ?? value
      if (name === '実践回数' && value === 0) return '記録なし'
      return value
    }))
    const detail = section(report.title + '　' + rows.length + '件', open)
    if (key === 'reflections') detail.append(node('p', '単元単位の記録です。特定の履修回とは照合しません。'))
    if (key === 'repairs') detail.append(node('p', report.note))
    detail.append(dataTable({ title: report.title, fields, rows }))
  }
  part('diagnoses', null, true)
  if (byId.has('route-map')) renderMap(section('学習ルートと選択経路', false))
  part('route-history', ['履修順', '単元', '区分', '入口', '推薦が選択理由（本人申告）', '初回得点', '再受験回数', '実践回数', '計測秒'], true)
  part('quiz', ['記録順', '単元', '何回目', '得点', '満点', '合否', '履修ID'], true)
  part('errors')
  part('practice')
  part('repairs')
  part('reflections')
  part('surveys')
  part('answers', ['設問順', '設問', '状態', '点数', '回答', '版'], true)
  part('references')
  if (!byId.has('route-map')) {
    part('activity')
    part('units')
  }
}
