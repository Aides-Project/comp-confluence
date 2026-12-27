import { test } from 'node:test'
import assert from 'node:assert/strict'
import page from '../component/views/confluence.json' with {type: 'json'}
import connector from '../component/connectors/confluence.json' with {type: 'json'}
import fixtures from './fixtures/contracts.json' with {type: 'json'}

const flatten = nodes => nodes.flatMap(node => [node, ...flatten(node.children ?? [])])
const nodes = flatten(page.layout)
const buttons = nodes.filter(x => x.type === 'button')
const actions = Object.fromEntries(page.actions.map(x => [x.id, x]))
const results = Object.fromEntries(nodes.filter(x => x.type === 'result').map(x => [x.action, x]))
const reads = ['tree', 'recent', 'search', 'detail', 'diff', 'draft']
const cases = fixtures.filter(x => x.expect === 'accept' && x.caller === 'view' && x.output)
const resource = cases.find(x => x.operation === 'tree').input.resource

function parameters(id, state) {
  const fields = {...page.state, ...state}
  return Object.fromEntries(Object.entries(actions[id].input).map(([key, path]) => {
    assert.match(path, /^\$state\.[a-z]+$/)
    const name = path.slice('$state.'.length)
    assert.ok(Object.hasOwn(page.state, name))
    return [key, fields[name]]
  }))
}

function project(row) {
  const {fields, itemsKey} = results[row.operation]
  return row.output[itemsKey].map(item =>
    Object.fromEntries(fields.filter(key => key in item).map(key => [key, item[key]])))
}

test('The native page has six explicit reads, no automatic fetch, sharing or editable server state', () => {
  assert.equal(page.presentationVersion, 4)
  for (const key of ['chat','refresh','dataSources','target','configuration','navigation','editor']) {
    assert.ok(!Object.hasOwn(page, key), key)
  }
  assert.deepEqual(buttons.map(x => x.action), reads)
  assert.deepEqual(nodes.filter(x => x.id).map(x => x.id), ['resource','page','parent','query','id','version'])
  assert.deepEqual(nodes.filter(x => x.required).map(x => x.id), ['resource','query','id'])
  for (const x of nodes) {
    assert.ok(['binding','form','input','text','search','row','button','result'].includes(x.type))
    for (const key of ['reference','source','target','documents','createAction','initialField']) {
      assert.ok(!Object.hasOwn(x, key), key)
    }
    if (x.action && x.type !== 'result') assert.ok(reads.includes(x.action), x.action)
  }
  assert.equal(nodes.find(x => x.id === 'query').action, 'search')
  assert.equal(nodes.find(x => x.id === 'id').action, 'detail')
})

test('Inputs and projections follow the installed connector and request links only on eligible reads', () => {
  assert.equal(page.actions.length, Object.keys(actions).length)
  assert.equal(nodes.filter(x => x.type === 'result').length, page.actions.length)
  for (const {id, operation, name, input} of page.actions) {
    const op = connector.operations.find(x => x.id === id)
    assert.equal(operation, id)
    assert.match(name, /^@l10n:page\./)
    assert.ok(op.availability.includes('view'))
    assert.deepEqual(Object.keys(input).sort(), Object.keys(op.input.properties).sort())
    const result = results[id]
    assert.equal(result.itemsKey, 'items')
    assert.deepEqual(Object.keys(result.columns), result.fields)
    for (const key of result.fields) {
      assert.ok(key in op.output.properties.items.items.properties, id + '.' + key)
      assert.match(result.columns[key].label, /^@l10n:page\./)
    }
    assert.equal('link' in result.columns, ['tree','search','recent','detail','diff'].includes(id))
    if (reads.includes(id)) {
      assert.equal(result.columns.updated.format, 'dateTime')
      assert.equal(result.columns.updated.timeZone, 'local')
    }
  }
})

test('Root, parent and page are independent. Only selected fields go to the service', () => {
  assert.deepEqual(parameters('tree', {resource}), {resource, id:'', page:'1'})
  const other = resource.replace('.22.', '.23.')
  for (const root of [resource, other, other.replace('.33','.34'), other.replace('aaaa','bbbb')]) {
    const state = {resource:root, query:'复盘 Review', parent:'33', page:'2', id:'44',
      version:'1', title:'Private', body:'My own notes', url:'https://example.invalid'}
    assert.deepEqual(parameters('tree', state), {resource:root, id:'33', page:'2'})
    assert.deepEqual(parameters('recent', state), {resource:root, page:'2'})
    assert.deepEqual(parameters('search', state), {resource:root, query:state.query, page:'2'})
    assert.deepEqual(parameters('detail', state), {resource:root, id:'44', version:'1'})
    assert.deepEqual(parameters('draft', state), {resource:root, id:'44'})
  }
})

test('Follow a search page, then replace its rows on an empty result', () => {
  const searches = cases.filter(x => x.operation === 'search')
  const first = searches.find(x => x.output.next)
  const next = searches.find(x => x.input.page === first.output.next)
  assert.deepEqual(parameters('search',{...first.input, page:first.output.next}), next.input)
  const [hit] = project(next)
  assert.notEqual(hit.id, project(first)[0].id)
  assert.equal(new URL(hit.link).searchParams.get('pageId'), hit.id)
  assert.deepEqual(parameters('detail',{resource, id:hit.id}), {resource, id:hit.id, version:''})
  assert.deepEqual(project(searches.find(x => x.output.status === 'empty')), [])
})

test('A historical citation and comparison use the same root, page and numbered paragraph', () => {
  const earlier = cases.find(x => x.operation === 'detail' && x.input.version)
  const [old] = project(earlier)
  const change = cases.find(x => x.operation === 'diff')
  assert.deepEqual(parameters('diff',{resource, id:old.id, version:old.version}), change.input)
  const [now] = project(change)
  assert.notEqual(now.version, old.version)
  assert.equal(new URL(old.link).searchParams.get('pageVersion'), old.version)
  for (const row of [old, now]) {
    assert.ok(row.citation.includes(earlier.output.space))
    assert.ok(row.citation.includes(row.title + ' · v' + row.version + ' · ¶1–2 · ' + row.link))
    assert.ok(now.changes.includes(row.paragraphs.split('\n')[1]))
  }
})

const writes = ['save','publish','update']
const preflight = mode => cases.find(row => row.operation === 'review' && row.input.mode === mode)
const verified = id => cases.find(row => row.operation === id)

test('Only the trusted panel can collect a change and request a matching review', () => {
  assert.deepEqual(Object.keys(actions).sort(), [...reads, 'review', ...writes].sort())
  assert.equal(page.state.mode, 'save')
  for (const field of ['title','body','review','visibility']) assert.equal(page.state[field], '')
  for (const mode of writes) {
    const request = verified(mode).input
    const review = preflight(mode)
    assert.deepEqual(parameters('review',{...request, mode}), review.input)
    const [{id, version, visibility, review:ticket}] = review.output.items
    const state = {resource, id, version, visibility, review:ticket, title:request.title, body:request.body,
      query:'unrelated', parent:'999', mode}
    assert.deepEqual(parameters(mode, state), request)
    for (const key of ['id','version','visibility','review']) {
      const missing = parameters(mode, {...state, [key]:''})
      assert.equal(missing[key], '')
      const field = connector.operations.find(x => x.id === mode).input.properties[key]
      assert.ok(field.minLength > missing[key].length)
    }
  }
})

test('The page never adopts a server revision or draft as local input after a conflict', () => {
  const current = verified('update').output.items[0]
  const original = verified('update').input
  const form = {...original, result:current, server:current, row:current}
  assert.notEqual(current.version, original.version)
  assert.notEqual(current.body, original.body)
  assert.deepEqual(parameters('update',form), original)
  assert.deepEqual(parameters('detail',{...form,version:''}), {resource,id:current.id,version:''})
  assert.deepEqual(parameters('diff',form), {resource,id:current.id,version:original.version})
  assert.deepEqual(parameters('draft',form), {resource,id:current.id})
  for (const id of ['review', ...writes]) {
    for (const value of Object.values(actions[id].input)) assert.match(value, /^\$state\./)
    assert.ok(!nodes.some(x => x.type !== 'result' && x.action === id))
  }
})

test('Review and receipt rows distinguish unpublished, published and appended versions without review values', () => {
  for (const row of cases.filter(x => ['review', ...writes].includes(x.operation))) {
    const {id,title,version,state} = row.output.items[0]
    assert.deepEqual(project(row), [{id,title,version,state}])
  }
  const [saved, published, appended] = writes.map(id => project(verified(id))[0])
  assert.equal(saved.state, 'draft')
  assert.equal(published.state, 'current')
  assert.equal(published.id, saved.id)
  assert.equal(appended.id, published.id)
  assert.equal(Number(appended.version), Number(published.version) + 1)
})
