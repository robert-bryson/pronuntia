import { lstatSync, readFileSync, rmSync, writeFileSync } from 'node:fs'

// A native manifest lives outside the disposable Firefox profile. Install
// cleanup before starting Firefox, which can stall before it returns a runner.
export function registerFixture(path: string, manifest: string) {
  writeFileSync(path, manifest, { flag: 'wx', mode: 0o600 })
  const owned = lstatSync(path)
  function interrupt() { process.exit(130) }
  function terminate() { process.exit(143) }
  function cleanup() {
    process.off('exit', cleanup)
    process.off('SIGINT', interrupt)
    process.off('SIGTERM', terminate)
    const file = lstatSync(path, { throwIfNoEntry: false })
    if (file?.isFile() && owned.ino === file.ino && owned.dev === file.dev &&
        readFileSync(path, 'utf8') === manifest) rmSync(path)
  }
  process.once('exit', cleanup)
  process.once('SIGINT', interrupt)
  process.once('SIGTERM', terminate)
  return cleanup
}
