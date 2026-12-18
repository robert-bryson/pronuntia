import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { zipSync } from 'fflate'

// ZIP stores a local calendar date. Fix it for reproducible archives across time zones.
export function archive(files: Record<string, Buffer>) {
  return zipSync(files, { level: 9, mtime: new Date(2020, 0, 1) })
}

export function writeAssets(directory: string, files: ReadonlyMap<string, Uint8Array>) {
  mkdirSync(directory, { recursive: true })
  const sums: string[] = []
  for (const [name, bytes] of files) {
    const path = join(directory, name)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, bytes)
    sums.push(createHash('sha256').update(bytes).digest('hex') + '  ' + name)
  }
  writeFileSync(join(directory, 'SHA256SUMS'), sums.join('\n') + '\n')
}
