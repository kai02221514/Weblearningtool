import { mkdir, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

export { csvExports } from './research-csv-schema.mjs'

function csvCell(value, column) {
  if (value == null) return ''
  const text = typeof value === 'object' ? JSON.stringify(value) : String(value)
  const formulaStart = column === 'note' || column === 'feedback' ? /^(?:[\t\r\n]|\s*[=+@\-＝＋＠－])/u : /^\s*[=+@-]/u
  const safe = typeof value === 'string' && formulaStart.test(text) ? "'" + text : text
  return '"' + safe.replaceAll('"', '""') + '"'
}

export function formatExport(dataset, { versions }) {
  const version = dataset?.manifest?.[0]?.schema_version
  const columns = Object.hasOwn(versions, version) ? versions[version] : undefined
  if (!columns || dataset.manifest.length !== 1
    || !Object.keys(columns).every(table => Array.isArray(dataset[table]))) {
    throw new Error('管理APIの出力形式が対応版と一致しません。')
  }
  // Write manifest last so it marks a complete disk export.
  const { manifest, ...tables } = columns
  return new Map([...Object.entries(tables), ['manifest', manifest]].map(([table, fields]) => {
    const rows = dataset[table].map(row => fields.map(field => csvCell(row[field], field)).join(','))
    return [table + '.csv', [fields.join(','), ...rows].join('\r\n') + '\r\n']
  }))
}

export async function writeExport(destination, dataset, spec) {
  const files = formatExport(dataset, spec)
  await mkdir(destination, { mode: 0o700 })
  try {
    for (const [name, text] of files) {
      await writeFile(resolve(destination, name), text, { mode: 0o600, flag: 'wx' })
    }
  } catch {
    await rm(destination, { recursive: true, force: true })
    throw new Error('CSVの保存に失敗しました。')
  }
}
