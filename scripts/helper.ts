import { readFileSync } from 'node:fs'
import { isBuiltin } from 'node:module'
import { build } from 'esbuild'

export function verifyHelperImports(imports: readonly { path: string }[]) {
  for (const { path } of imports) {
    if (!isBuiltin(path)) throw Error('Unexpected runtime dependency in OpenAI helper: ' + path)
  }
}

// A release user needs only Node. Keep the helper and ws out of both extensions.
export async function buildHelper() {
  const licenses = ['LICENSE', 'node_modules/ws/LICENSE'].map(file => readFileSync(file, 'utf8'))
  const result = await build({
    entryPoints: ['tools/openai/main.ts'], bundle: true, platform: 'node', format: 'esm', target: 'node24',
    write: false, metafile: true, minifySyntax: true,
    // Use the pure JS implementation even when optional native packages are installed.
    define: { 'process.env.WS_NO_BUFFER_UTIL': 'true', 'process.env.WS_NO_UTF_8_VALIDATE': 'true' },
    banner: { js: '/*\n' + licenses.join('\n') + '*/\n' +
      'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' }
  })
  for (const output of Object.values(result.metafile.outputs)) verifyHelperImports(output.imports)
  return Buffer.from(result.outputFiles[0]!.contents)
}
