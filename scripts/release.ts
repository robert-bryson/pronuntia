import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import pkg from '../package.json' with { type: 'json' }

type Release = {
  tag_name: string
  draft: boolean
  assets: { name: string; state: string; digest: string | null }[]
}

const tag = 'v' + pkg.version

export function release(mode: 'verify' | 'publish', directory: string, env: NodeJS.ProcessEnv,
  gh: (args: string[]) => string) {
  const repo = env.GITHUB_REPOSITORY
  if (!repo) throw Error('Missing GITHUB_REPOSITORY')
  const tagPush = env.GITHUB_EVENT_NAME === 'push' && env.GITHUB_REF === 'refs/tags/' + tag
  if (mode === 'publish' && (!tagPush || !env.GITHUB_SHA)) {
    throw Error('Publication requires a tag push for ' + tag)
  }
  const files = readdirSync(directory)
  if (!files.includes('SHA256SUMS')) throw Error('Missing local SHA256SUMS')

  function verifyExisting() {
    // A successful, empty lookup is distinct from a failed request. Include drafts
    // visible to the publishing token so we never create a second copy of one.
    const result = gh(['api', '--paginate', 'repos/' + repo + '/releases?per_page=100',
      '--jq', '.[] | select(.tag_name == ' + JSON.stringify(tag) + ')'])
    if (!result.trim()) return false
    const existing: Release = JSON.parse(result)
    if (existing.tag_name !== tag) throw Error('Unexpected release for ' + tag)
    if (existing.draft !== false) throw Error('The release for ' + tag + ' is still a draft')

    // A maintainer may have added a Mac kit or other files after publication.
    for (const name of files) {
      const asset = existing.assets.find(item => item.name === name)
      const digest = 'sha256:' + createHash('sha256').update(readFileSync(join(directory, name))).digest('hex')
      if (asset?.state !== 'uploaded' || asset.digest !== digest) {
        throw Error('Missing, incomplete or mismatched release asset for ' + tag + ': ' + name)
      }
    }
    console.log('Verified ' + files.length + ' files on ' + tag + '. The release is unchanged.')
    return true
  }

  if (verifyExisting()) return
  if (mode === 'verify') throw Error('No published release for ' + tag)
  try {
    console.log(gh(['release', 'create', tag, ...files.map(name => join(directory, name)),
      '--repo', repo, '--verify-tag', '--target', env.GITHUB_SHA!, '--title', 'Pronuntia ' + tag,
      '--notes-file', 'docs/RELEASE.md']).trim())
  } catch (error) {
    // Another publisher can win the race between the lookup and creation.
    if (!verifyExisting()) throw error
  }
}

if (import.meta.main) {
  const mode = process.argv[2]
  if (mode !== 'verify' && mode !== 'publish') throw Error('Expected verify or publish')
  release(mode, 'dist/release', process.env, args => execFileSync('gh', args, { encoding: 'utf8' }))
}
