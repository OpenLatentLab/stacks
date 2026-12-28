// A small, read-only reader for LATENT Stack exports. Input stays in memory.
import { models, agents, mods, networks } from './catalog.mjs'

export const fileLimit = 60_000
const encoder = new TextEncoder()
const tag = 'https://openlatent.net/app/#stack='
const dapp = new Set(['chainpulse', 'walletlens', 'txreceipt', 'watchfive', 'balancefloor', 'readout'])
const pairs = { numbers: 'sources', links: 'sources', balancefloor: 'walletlens', watchfive: 'walletlens' }

function requireField(ok, message) {
  if (!ok) throw new Error(message)
}

function object(value, names, field) {
  requireField(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === names.length && names.every(key => Object.hasOwn(value, key)),
    'Check the fields in ' + field + '.')
}

function validText(s, size, multiline = false, optional = false) {
  return typeof s === 'string' && s.length <= size && (optional || s.trim() !== '') &&
    !/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(s) &&
    (multiline || !/[\r\n\t]/.test(s))
}

// JSON.parse resolves duplicate keys silently. Do a second, string-aware pass
// after syntax validation so two readers cannot disagree over which value won.
function checkKeys(text) {
  const frames = []
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === '{' || c === '[') {
      requireField(frames.length < 8, 'This JSON is too deeply nested for a Stack.')
      frames.push(new Set())
    } else if (c === '}' || c === ']') frames.pop()
    else if (c === '"') {
      const start = i++
      for (; text[i] !== '"'; i++) if (text[i] === '\\') i++
      let k = i + 1
      while (k < text.length && /\s/.test(text[k])) k++
      if (text[k] !== ':') continue
      const key = JSON.parse(text.slice(start, i + 1))
      const seen = frames.at(-1)
      requireField(!seen.has(key), 'A field appears twice in one object.')
      seen.add(key)
    }
  }
}

export function decodeUTF8(bytes) {
  requireField(bytes instanceof Uint8Array && bytes.byteLength <= fileLimit, 'Choose a file up to 60,000 bytes.')
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new Error('Use a UTF-8 text file.')
  }
}

function unpack(input) {
  requireField(typeof input === 'string' && input.length <= fileLimit &&
    encoder.encode(input).length <= fileLimit, 'Use Stack JSON or a share link up to 60,000 bytes.')
  let text = input.trim()
  if (text.startsWith(tag) || text.startsWith('#stack=')) {
    const part = text.slice(text.startsWith(tag) ? tag.length : 7)
    requireField(/^[a-zA-Z0-9_-]{1,5400}$/.test(part) && part.length % 4 !== 1, 'Check the Stack link.')
    const raw = atob(part.replaceAll('-', '+').replaceAll('_', '/'))
    requireField(btoa(raw).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '') === part, 'Check the Stack link.')
    requireField(raw.length <= 4000, 'Use a Stack file for more than 4,000 bytes.')
    text = decodeUTF8(Uint8Array.from(raw, ch => ch.charCodeAt(0)))
  }
  let entry
  try {
    entry = JSON.parse(text)
  } catch {
    throw new Error('Choose Stack JSON or a complete openlatent.net Stack link.')
  }
  checkKeys(text)
  return entry
}

function projectFields(p) {
  const limits = { title: 48, description: 120, customName: 32 }
  const fields = { symbol: /^[a-zA-Z0-9]{0,10}$/, chainId: /^\d{0,18}$/, precision: /^\d{0,2}$/,
    threshold: /^\d{0,18}(?:\.\d{0,24})?$/ }
  object(p, ['tone', 'chain', ...Object.keys(limits), ...Object.keys(fields)], 'project')
  requireField(Object.values(p).every(value => typeof value === 'string' &&
    !/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(value)), 'Invalid project text.')
  for (const [key, limit] of Object.entries(limits))
    requireField(p[key].length <= limit, 'Check project.' + key + '.')
  for (const [key, pattern] of Object.entries(fields))
    requireField(pattern.test(p[key]), 'Check project.' + key + '.')
  requireField(['ice', 'pearl', 'night'].includes(p.tone), 'Unknown project tone.')
}

// Version 1 creator identifiers are bound to the trimmed fields in this order.
async function creatorId(entry) {
  const bytes = encoder.encode(JSON.stringify({
    name: entry.name.trim(), prompt: entry.prompt.trim(), source: entry.source.trim()
  }))
  requireField(globalThis.crypto?.subtle, 'Creator IDs need Web Crypto. Open Lens locally or use Node.js 22+.')
  const digest = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes))
  return 'custom-' + Array.from(digest.subarray(0, 16), n => n.toString(16).padStart(2, '0')).join('')
}

/**
 * Throws for malformed input. A well-formed file can still have compatibility issues.
 * Keep the returned stack private. It contains any included instructions in plain text.
 */
export async function readStack(input) {
  const stack = unpack(input)
  const v2 = stack?.format === 'latent-stack/2'
  requireField(v2 || stack?.format === 'latent-stack/1', 'Expected latent-stack/1 or latent-stack/2.')
  object(stack, ['format', 'name', 'base', 'agent', 'temperature', 'limit', 'job', 'mods',
    'custom', 'grants', ...(v2 ? ['project'] : [])], 'the Stack')
  object(stack.base, ['id', 'sha256'], 'base')
  requireField(Array.isArray(stack.grants) && !stack.grants.length, 'Permission grants must be empty.')
  requireField(validText(stack.name, 60), 'Choose a one-line Stack name up to 60 characters.')
  requireField(validText(stack.base.id, 100) && typeof stack.base.sha256 === 'string' &&
    /^[a-f0-9]{64}$/.test(stack.base.sha256), 'Check the model ID and its SHA-256 fingerprint.')
  requireField(validText(stack.agent, 60), 'Check the agent ID.')
  requireField([0, 0.3, 0.7, 1].includes(stack.temperature), 'Unsupported temperature.')
  requireField([96, 192, 384, 512, 1024, 4096].includes(stack.limit), 'Unsupported token limit.')
  requireField(validText(stack.job, 700, true, true), 'Check the job instructions.')
  requireField(Array.isArray(stack.mods) && stack.mods.length <= Object.keys(mods).length + 12,
    'Check the Mods list.')
  requireField(Array.isArray(stack.custom) && stack.custom.length <= 12, 'Use up to 12 creator instructions.')
  if (v2) projectFields(stack.project)

  const issues = []
  const { id, sha256 } = stack.base
  if (!Object.hasOwn(models, id)) issues.push('Model ID absent from this catalog.')
  else if (models[id] !== sha256) issues.push('Model fingerprint differs from this catalog.')
  if (!Object.hasOwn(agents, stack.agent)) issues.push('Agent ID absent from this catalog.')
  if (v2 && !networks.includes(stack.project.chain)) issues.push('Unknown network preset.')

  const referenced = new Set()
  for (const [index, mod] of stack.mods.entries()) {
    object(mod, ['id', 'version'], 'mods[' + index + ']')
    requireField(typeof mod.id === 'string' && /^[a-z0-9_-]{1,80}$/.test(mod.id), 'Invalid Mod ID.')
    requireField(Number.isSafeInteger(mod.version) && mod.version > 0, 'Invalid Mod version.')
    requireField(!referenced.has(mod.id), 'A Mod is selected twice.')
    referenced.add(mod.id)
    if (mod.version !== 1) issues.push('Unsupported version at mods[' + index + '].')
    if (!Object.hasOwn(mods, mod.id) && !mod.id.startsWith('custom-'))
      issues.push('Unknown Mod at mods[' + index + '].')
    if (dapp.has(mod.id) && !v2) issues.push('A dApp Mod requires a version 2 project.')
  }
  for (const [feature, need] of Object.entries(pairs))
    if (referenced.has(feature) && !referenced.has(need))
      issues.push(mods[feature] + ' requires ' + mods[need] + '.')
  if (referenced.has('trim') && referenced.has('split'))
    issues.push('Short post and Thread cannot be combined.')

  const names = new Set()
  const creators = new Set()
  for (const entry of stack.custom) {
    object(entry, ['name', 'prompt', 'source'], 'a creator instruction')
    requireField(validText(entry.name, 45) && validText(entry.prompt, 600, true) &&
      validText(entry.source, 40) && entry.source.trim().toLowerCase() !== 'latent',
      'Check the creator name, source and instruction.')
    const name = entry.name.trim().toLowerCase()
    requireField(!names.has(name), 'Creator names must be unique.')
    names.add(name)
    if (Object.values(mods).some(label => label.toLowerCase() === name))
      issues.push('A creator name overlaps a built-in Mod. Review it in the app.')
    const key = await creatorId(entry)
    creators.add(key)
    if (!referenced.has(key)) issues.push('Creator entry has no matching Mod ID.')
  }
  for (const key of referenced)
    if (key.startsWith('custom-') && !creators.has(key)) issues.push('Missing or changed creator instruction.')

  const privateText = Boolean(stack.job || stack.custom.length)
  return { stack, issues: [...new Set(issues)], privateText }
}

// Public summaries deliberately omit file names, free text, URLs and raw user IDs.
export function summary(report) {
  const { stack, issues, privateText } = report
  return {
    format: stack.format,
    model: Object.hasOwn(models, stack.base.id) ? stack.base.id : null,
    agent: Object.hasOwn(agents, stack.agent) ? stack.agent : null,
    mods: stack.mods.length,
    temperature: stack.temperature,
    limit: stack.limit,
    privateText,
    project: Boolean(stack.project),
    issues
  }
}

// Only return the names of changed fields and counts. Callers can choose what to reveal.
export function compareStacks(left, right) {
  const before = left.stack, after = right.stack
  const changed = []
  for (const key of ['name', 'format', 'agent', 'temperature', 'limit', 'job'])
    if (before[key] !== after[key]) changed.push(key)
  for (const key of ['id', 'sha256'])
    if (before.base[key] !== after.base[key]) changed.push('base.' + key)
  const keys = new Set([...Object.keys(before.project ?? {}), ...Object.keys(after.project ?? {})])
  for (const key of keys)
    if (before.project?.[key] !== after.project?.[key]) changed.push('project.' + key)
  const versions = x => x.mods.map(m => m.id + '@' + m.version)
  const oldMods = versions(before), newMods = versions(after)
  const added = newMods.filter(value => !oldMods.includes(value)).length
  const removed = oldMods.filter(value => !newMods.includes(value)).length
  if (added || removed || oldMods.join(',') !== newMods.join(',')) changed.push('mods')
  const instructions = x => x.custom.map(m => [m.name, m.prompt, m.source])
  if (JSON.stringify(instructions(before)) !== JSON.stringify(instructions(after))) changed.push('custom')
  return { changed, added, removed }
}
