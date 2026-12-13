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

export async function writeExport(destination, dataset, { versions }) {
  const version = dataset?.manifest?.[0]?.schema_version
  const columns = Object.hasOwn(versions, version) ? versions[version] : undefined
  if (!columns || dataset.manifest.length !== 1
    || !Object.keys(columns).every(table => Array.isArray(dataset[table]))) {
    throw new Error('管理APIの出力形式が対応版と一致しません。')
  }
  await mkdir(destination, { mode: 0o700 })
  try {
    // The manifest is written last so its presence marks a complete export.
    const { manifest, ...tables } = columns
    for (const [table, fields] of [...Object.entries(tables), ['manifest', manifest]]) {
      const rows = dataset[table].map(row => fields.map(field => csvCell(row[field], field)).join(','))
      await writeFile(resolve(destination, table + '.csv'), [fields.join(','), ...rows].join('\r\n') + '\r\n', {
        mode: 0o600,
        flag: 'wx',
      })
    }
  } catch {
    await rm(destination, { recursive: true, force: true })
    throw new Error('CSVの保存に失敗しました。')
  }
}
