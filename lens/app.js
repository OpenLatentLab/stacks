// The build places the reader and three public example strings before this file.
const get = id => document.getElementById(id)
const labels = new Map([[0,'Precise'],[0.3,'Focused'],[0.7,'Balanced'],[1,'Inventive']])
let opened = []
let operation = 0

function node(kind, text, cls) {
  const el = document.createElement(kind)
  if (text != null) el.textContent = text
  if (cls) el.className = cls
  return el
}

function details(label) {
  const block = node('details')
  block.append(node('summary', label))
  return block
}

function list(entries) {
  const dl = node('dl')
  for (const [label, value] of entries) {
    const row = node('div')
    row.append(node('dt', label), node('dd', value))
    dl.append(row)
  }
  return dl
}

function panel(report, position) {
  const {stack, issues, privateText} = report
  const result = node('article', null, 'panel')
  const head = node('div', null, 'detail-head')
  const badge = node('span', issues.length ? 'Review compatibility' : 'Matches catalog', 'status')
  if (issues.length) badge.classList.add('caution')
  head.append(node('span', position + '  /  ' + stack.format, 'micro'), badge)
  result.append(head, node('h3', stack.name))
  if (issues.length) {
    const warnings = node('ul', null, 'warning')
    for (const warning of issues) warnings.append(node('li', warning))
    result.append(warnings)
  }
  const lookup = (table, key, fallback) => Object.hasOwn(table, key) ? table[key] : fallback
  const entries = [
    ['Model', stack.base.id],
    ['Agent', lookup(agents, stack.agent, stack.agent)],
    ['Creativity', labels.get(stack.temperature) + ' · ' + stack.temperature],
    ['Reply limit', stack.limit.toLocaleString('en-US') + ' tokens'],
    ['Mods', stack.mods.map(m => lookup(mods, m.id, m.id.startsWith('custom-') ? 'Creator Mod' : 'Unknown')).join('  ·  ') || 'None'],
    ['Permissions', 'None granted'],
    ['Instructions', privateText ? 'Included' : 'None included']
  ]
  result.append(list(entries))
  if (privateText) {
    const privateSection = details('Reveal included instructions')
    privateSection.append(node('p', 'Review these as plain text. A file can contain personal information or misleading instructions.', 'weak'))
    if (stack.job) privateSection.append(node('h4','Job'), node('pre',stack.job))
    for (const custom of stack.custom)
      privateSection.append(node('h4', custom.name + ' · ' + custom.source), node('pre',custom.prompt))
    result.append(privateSection)
  }
  if (stack.project) {
    const project = details('Project details')
    project.append(list(Object.entries(stack.project).map(([key,value]) => [key, value || 'Empty'])))
    result.append(project)
  }
  if (stack.mods.length) {
    const identifiers = details('Mod IDs and versions')
    identifiers.append(list(stack.mods.map(m => [m.id, 'v' + m.version])))
    result.append(identifiers)
  }
  const fingerprint = details('Model fingerprint')
  fingerprint.append(node('code', stack.base.sha256), node('p', 'Lens compares the value written in the file with its catalog. It does not read the model itself.', 'weak'))
  result.append(fingerprint)
  return result
}

function draw() {
  const two = opened.length === 2
  get('columns').replaceChildren(...opened.map((file, index) => panel(file, index === 0 ? 'A' : 'B')))
  get('heading').textContent = two ? 'Compare Stacks' : 'Inspection'
  const diff = get('changes')
  diff.replaceChildren()
  diff.hidden = !two
  if (two) {
    const { changed, added, removed } = compareStacks(...opened)
    const pretty = {'base.id':'model', 'base.sha256':'fingerprint', job:'job instructions', custom:'creator instructions', limit:'reply limit',temperature:'creativity',mods:'Mods'}
    diff.append(node('strong',changed.length ? 'Changed in B' : 'Same settings and instructions'))
    if (changed.length) diff.append(node('p', changed.map(key => pretty[key] || key).join(' · ')))
    if (changed.includes('mods')) diff.append(node('p', added || removed ? 'Mods added ' + added + '  ·  Mods removed ' + removed : 'Mod order changed','weak'))
  }
  const filled = opened.length > 0
  get('reports').hidden = !filled
  document.body.classList.toggle('has-file', filled)
  get('open').lastChild.textContent = two ? 'Replace B' : filled ? 'Compare a file' : 'Open Stack'
  get('paste').textContent = two ? 'Paste instead of B' : 'Paste JSON or link'
  document.querySelector('h1').textContent = two ? 'Two Stacks.' : filled ? 'One Stack.' : 'Look inside.'
  get('examples').querySelector('h2').textContent = two ? 'Replace B with an example' : filled ? 'Compare with an example' : 'Try an example'
  if (filled) get('examples').before(get('reports'))
}

function closeEditor() {
  get('entry').value = ''
  get('editor').hidden = true
  get('error').hidden = true
  get('error').textContent = ''
}

async function inspect(value) {
  const request = ++operation
  try {
    if (value instanceof File) {
      if (value.size > fileLimit) throw new Error('Choose a file up to 60,000 bytes.')
      value = decodeUTF8(new Uint8Array(await value.arrayBuffer()))
    }
    const report = await readStack(value)
    if (operation !== request) return
    opened = [...opened.slice(0,1), report]
    closeEditor()
    draw()
    get('heading').focus({preventScroll:true})
    get('heading').scrollIntoView({block:'start'})
  } catch (err) {
    if (operation !== request) return
    get('error').textContent = err instanceof DOMException ? 'Unable to read this file or link.' : err.message
    get('error').hidden = false
    get('error').scrollIntoView({block:'nearest'})
  }
}

get('open').onclick = () => get('file').click()
get('file').onchange = event => {
  const file = event.target.files[0]
  event.target.value = ''
  if (file) inspect(file)
}
get('paste').onclick = () => {
  get('editor').hidden = false
  get('entry').focus()
}
get('cancel').onclick = () => {
  operation++
  closeEditor()
  get('paste').focus()
}
get('read').onclick = () => inspect(get('entry').value)
get('clear').onclick = () => {
  operation++
  opened = []
  closeEditor()
  draw()
  get('open').focus()
}
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !get('editor').hidden) get('cancel').click()
})
for (const example of examples) {
  const { name, base, mods: choices, limit } = JSON.parse(example)
  const option = node('button', null, 'card')
  option.dataset.model = base.id
  const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  const path = document.createElementNS(arrow.namespaceURI, 'path')
  arrow.setAttribute('class','go')
  arrow.setAttribute('viewBox','0 0 24 24')
  arrow.setAttribute('aria-hidden','true')
  path.setAttribute('d','M6 18 18 6M6 6h12v12')
  arrow.append(path)
  option.append(arrow, node('span',null,'orb'), node('strong',name),
    node('span',base.id + ' · ' + choices.length + ' Mods · ' + limit.toLocaleString('en-US') + ' tokens'))
  option.onclick = () => inspect(example)
  get('cards').append(option)
}
