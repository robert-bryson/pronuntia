import { execFileSync } from 'node:child_process'
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { identity, testIdentity } from '../src/extension/identity.ts'
import { maxBytes, providers, sampleRate } from '../src/audio/cloud.ts'
import { chunkBytes } from '../src/extension/native.ts'
import pkg from '../package.json' with { type: 'json' }

export const macSource = 'companion/macos'
export const macArch = process.arch === 'arm64' ? 'arm64' : 'x86_64'
export function compileMac(directory: string, mode: 'app' | 'fixture' | 'tests' | 'coverage') {
  if (process.platform !== 'darwin') throw Error('Build the companion on macOS with Xcode Command Line Tools.')
  const ids = mode === 'app' ? identity : testIdentity
  const sources = mode === 'fixture' ? ['Core.swift', 'Host.swift', 'Registration.swift', 'tests/Fixture.swift'] :
    readdirSync(macSource).filter(f => f.endsWith('.swift') && (mode === 'app' || f !== 'App.swift'))
  if (mode === 'tests' || mode === 'coverage') sources.push('tests/Tests.swift')
  mkdirSync(directory, { recursive: true })
  const config = join(directory, 'Build.swift')
  const voices = Object.entries(providers).map(([key, value]) => JSON.stringify(key) + ': ' + JSON.stringify(value.voices))
  writeFileSync(config, [
    'enum Build {',
    '  static let host = ' + JSON.stringify(ids.host),
    '  static let extensionID = ' + JSON.stringify(ids.extension),
    '  static let voices = [' + voices.join(', ') + ']',
    '  static let maxBytes = ' + maxBytes,
    '  static let sampleRate = ' + sampleRate,
    '  static let chunkBytes = ' + chunkBytes,
    '}'
  ].join('\n'))
  const binary = resolve(directory, 'Pronuntia')
  execFileSync('/usr/bin/xcrun', ['swiftc', '-target', macArch + '-apple-macosx13.0', '-parse-as-library',
    '-module-name', 'Pronuntia', '-swift-version', '5', '-warnings-as-errors',
    ...(mode === 'fixture' ? [] : ['-import-objc-header', join(macSource, 'KeychainAccess.h')]),
    ...(mode === 'coverage' ? ['-profile-generate', '-profile-coverage-mapping'] : []),
    ...(mode === 'app' ? ['-O', '-whole-module-optimization'] : []),
    ...sources.map(f => join(macSource, f)), config, '-o', binary], { stdio: 'inherit' })
  return binary
}

export const version = pkg.version
