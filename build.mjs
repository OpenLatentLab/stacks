// Fresh builds use only these tracked files. No install step or internet access.
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { readStack } from './stack.mjs'

const file = path => new URL(path, import.meta.url)
const read = path => readFileSync(file(path), 'utf8').replaceAll('\r\n', '\n')
const digest = text => createHash('sha256').update(text).digest('base64')
const js = path => read(path).replace(/^import [^\n]+$/gm,'').replace(/^export /gm,'')
const examples = ['clear-copy','release-desk','decision-room'].map(name => read('examples/' + name + '.json'))
for (const example of examples) {
  const { stack, privateText, issues } = await readStack(example)
  if (privateText || stack.project || issues.length) throw Error('Check the included examples.')
}
const script = [
  "(() => {\n'use strict'",
  js('catalog.mjs'), js('stack.mjs'),
  'const examples = ' + JSON.stringify(examples).replaceAll('<','\\u003c'),
  read('lens/app.js'), '})()'
].join('\n')
const css = read('lens/style.css')
const parts = {
  JS: digest(script), CSS: digest(css), ART: read('assets/layers.svg'),
  WORDMARK: read('assets/wordmark.svg'), STYLE: css, SCRIPT: script
}
const html = read('lens/template.html').replace(/__([A-Z]+)__/g, (_,key) => {
  if (!Object.hasOwn(parts, key)) throw new Error('Unknown template part')
  return parts[key]
})
if (process.argv.includes('--check')) {
  if (html !== read('lens.html')) throw Error('Rebuild lens.html with node build.mjs')
} else writeFileSync(file('lens.html'),html)
