import { mkdir, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

export { csvExports } from './research-csv-schema.mjs'

import { formatExport } from './research-csv-format.mjs'
export { formatExport }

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
