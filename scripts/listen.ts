import { mkdirSync, writeFileSync } from 'node:fs'
import { listeningPage } from './listening-page.ts'

mkdirSync('local', { recursive: true })
writeFileSync('local/listening.html', await listeningPage())
console.log('Open local/listening.html in a browser with a local English voice.')
