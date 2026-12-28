import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { compareStacks, readStack, summary, decodeUTF8, fileLimit } from '../stack.mjs'
import { models } from '../catalog.mjs'

const root = fileURLToPath(new URL('../',import.meta.url))
const example = name => readFileSync(root + 'examples/' + name + '.json','utf8')
const source = example('clear-copy')
const read = update => readStack(JSON.stringify({...JSON.parse(source), ...update}))
const pair = (id, version=1) => ({id,version})
const link = str => '#stack=' + Buffer.from(str).toString('base64url')
const sha = s => createHash('sha256').update(s)
const exec = (...args) => spawnSync(process.execPath,args,{cwd:root,encoding:'utf8'})

for (const [name, model, count, limit] of [
  ['clear-copy','Chat',2,1024],['decision-room','Think',2,4096],['release-desk','Pocket',6,512]
]) test(name + ' reads as a file, fragment and full URL',async () => {
  const data = example(name)
  const full = await readStack(data)
  assert.deepEqual(full.issues,[])
  assert.equal(full.privateText,false)
  assert.equal(full.stack.base.id,model)
  assert.equal(full.stack.limit,limit)
  assert.equal(full.stack.mods.length,count)
  assert.deepEqual(await readStack(link(data)),full)
  assert.deepEqual(await readStack('https://openlatent.net/app/' + link(data)), full)
})

test('UTF-8 and file length are checked in bytes', async () => {
  assert.equal(decodeUTF8(Buffer.from('🌊')),'🌊')
  assert.throws(() => decodeUTF8(Uint8Array.of(0xf0,0x9f)))
  assert.throws(() => decodeUTF8(new Uint8Array(fileLimit+1)))
  assert.throws(() => decodeUTF8('text'))
  assert.equal((await readStack(source.padEnd(fileLimit))).stack.name,'Clear Copy')
  await assert.rejects(readStack(source.padEnd(fileLimit-1) + '🖊'),/60,000/)
})
test('links use an exact prefix and up to 4,000 bytes',async () => {
  await readStack(link(source.padEnd(4000)))
  await assert.rejects(readStack(link(source.padEnd(4001))),/4,000/)
  for (const s of ['#stack=', '#stack=a','#stack=bb','#stack=abcd=', 'https://example.org/' + link(source),
    'https://openlatent.net.example.org/app/' + link(source), '#stack=_w']) await assert.rejects(readStack(s))
})
test('unknown top-level or nested fields fail', async () => {
  await assert.rejects(read({callback:'https://example.org/'}))
  await assert.rejects(read({base:{...JSON.parse(source).base,filename:'model'}}))
  await assert.rejects(read({mods:[{...pair('plain'),path:'data'}]}))
  await assert.rejects(read({grants:['network']}))
  await assert.rejects(read({grants:null}))
  await assert.rejects(read({format:'latent-stack/3'}))
})
test('duplicate keys, including escaped equivalents, fail',async () => {
  await assert.rejects(readStack(source.replace('"name"', '"na\\u006de":"Other","name"')),/twice/)
  await assert.rejects(readStack(source.replace('"sha256"', '"id":"Think","sha256"')),/twice/)
  const job = 'Show { "name": "A" } and a quote " and two slashes \\\\'
  assert.equal((await read({job})).stack.job, job)
  await assert.rejects(readStack('['.repeat(10)+'0'+']'.repeat(10)),/nested/)
})
test('settings and older reply budgets',async () => {
  for (const limit of [96,192,384,512,1024,4096]) await read({limit})
  for (const limit of [0,15,'512',1.25,100000]) await assert.rejects(read({limit}))
  for (const temperature of [0,.3,.7,1]) await read({temperature})
  await assert.rejects(read({temperature:.5}))
  await assert.rejects(read({name:'   '}))
  await assert.rejects(read({name:'\u202eformat'}))
})
test('model and agent references are compared to known entries only',async () => {
  for (const [id,sha256] of Object.entries(models)) assert.equal((await read({base:{id,sha256}})).issues.length,0)
  const r = await read({base:{id:'toString',sha256:models.Chat},agent:'__proto__'})
  assert.equal(r.issues.length,2)
  assert.equal(summary(r).model,null)
  assert.equal(summary(r).agent,null)
  assert.match((await read({base:{id:'Think',sha256:models.Chat}})).issues[0],/fingerprint/)
  await assert.rejects(read({base:{id:'Think',sha256:[models.Chat]}}))
})
test('unavailable Mods and inconsistent selections',async () => {
  for (const ids of [['numbers'], ['watchfive'],['trim','split'],['chainpulse'],['not-here'],['custom-abc']])
    assert.ok((await read({mods:ids.map(id=>pair(id))})).issues.length)
  assert.equal((await read({mods:[pair('sources'),pair('numbers')]})).issues.length,0)
  assert.ok((await read({mods:[pair('plain',2)]})).issues.length)
  await assert.rejects(read({mods:[pair('plain'),pair('plain')]}))
  await assert.rejects(read({mods:[pair('voice',0)]}))
})
test('version 2 requires the project fields', async () => {
  const project={title:'Demo',description:'',symbol:'',customName:'',chainId:'',precision:'',threshold:'',chain:'choose',tone:'ice'}
  const format='latent-stack/2'
  assert.equal((await read({project,format,mods:[pair('chainpulse')]})).issues.length,0)
  await assert.rejects(read({format}))
  await assert.rejects(read({project}))
  await assert.rejects(read({project:{...project,title:'a'.repeat(49)},format}))
  await assert.rejects(read({project:{...project,chainId:'private'},format}))
  assert.equal((await read({project:{...project,chain:'unknown'},format})).issues.length,1)
})
test('creator references bind the name, prompt and source',async () => {
  const mod = {name:'Example',prompt:'Do something',source:'Test'}
  const id = 'custom-' + sha(JSON.stringify(mod)).digest('hex').slice(0,32)
  const custom = [mod]
  const ok = await read({custom,mods:[pair(id)]})
  assert.equal(ok.privateText,true)
  assert.deepEqual(ok.issues,[])
  const wrong = await read({custom:[{...mod,prompt:'Changed'}],mods:[pair(id)]})
  assert.ok(wrong.issues.length)
  assert.deepEqual(compareStacks(ok,wrong).changed,['custom'])
  await assert.rejects(read({custom:[mod,mod]}))
})
test('summary and comparison omit user-entered strings',async () => {
  const marker = 'example-private-phrase'
  const a=await read({name:marker,job:marker,base:{id:marker,sha256:models.Pocket},agent:marker,mods:[pair(marker)]})
  const b=await read({})
  assert.ok(!JSON.stringify([summary(a),compareStacks(a,b)]).includes(marker))
  assert.equal(compareStacks(a,b).removed,1)
  assert.equal(compareStacks(a,b).added,2)
  assert.deepEqual(compareStacks(b,b),{changed:[],added:0,removed:0})
  assert.deepEqual(compareStacks(b,await read({mods:[...b.stack.mods].reverse()})).changed,['mods'])
})
test('CLI accepts one or two examples and omits file paths from errors', () => {
  const ok=exec('check.mjs','examples/clear-copy.json','examples/release-desk.json')
  assert.equal(ok.status,0)
  assert.equal(JSON.parse(ok.stdout).comparison.added,5)
  const failed=exec('check.mjs','absent-private-path.json')
  assert.equal(failed.status,1)
  assert.equal(failed.stderr.includes('absent-private-path'),false)
  assert.equal(exec('check.mjs').status,1)
})
test('standalone HTML matches the inputs and both allowed digests', () => {
  assert.equal(exec('build.mjs','--check').status,0)
  const html=readFileSync(root+'lens.html','utf8')
  assert.ok(html.includes("default-src 'none'"))
  for (const tag of ['script','style']) {
    const body=html.split('<'+tag+'>')[1].split('</'+tag+'>')[0]
    assert.ok(html.includes("'sha256-"+sha(body).digest('base64')+"'"))
  }
})
