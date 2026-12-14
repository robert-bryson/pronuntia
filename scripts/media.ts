import { createHash } from 'node:crypto'
import { lstatSync, readFileSync, realpathSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Clip } from '../src/core/resolve.ts'

export type AuthoredClip = Clip & { bytes: number; durationMs: number; sha256: string }

export function readAudio(file: string) {
  const path = resolve('catalog', file)
  const stat = lstatSync(path)
  if (!stat.isFile() || realpathSync(path) !== path || stat.size > 1048576) throw new Error('Unsafe clip ' + file)
  return readFileSync(path)
}

// The pilot accepts canonical 44-byte PCM headers only. Extra metadata,
// compressed formats and trailing data are deliberately outside the allowlist.
export function verify(clip: AuthoredClip, data: Buffer): Clip {
  const { file, attribution, creator, source, license, edits } = clip
  if (data.length !== clip.bytes || createHash('sha256').update(data).digest('hex') !== clip.sha256) {
    throw new Error('Length or digest mismatch for ' + file)
  }
  const rate = data.readUInt32LE(24)
  const size = data.length - 44
  if (data.toString('latin1', 0, 4) !== 'RIFF' || data.readUInt32LE(4) !== data.length - 8 ||
    data.toString('latin1', 8, 16) !== 'WAVEfmt ' || data.readUInt32LE(16) !== 16 ||
    data.readUInt16LE(20) !== 1 || data.readUInt16LE(22) !== 1 || rate < 8000 || rate > 48000 ||
    data.readUInt32LE(28) !== rate * 2 || data.readUInt16LE(32) !== 2 || data.readUInt16LE(34) !== 16 ||
    data.toString('latin1', 36, 40) !== 'data' || data.readUInt32LE(40) !== size || size % 2 ||
    Math.round(size * 500 / rate) !== clip.durationMs) {
    throw new Error('Unexpected audio format or duration for ' + file)
  }
  return { file, attribution, creator, source, license, edits }
}
