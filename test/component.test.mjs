import { test } from 'node:test'
import assert from 'node:assert/strict'
import manifest from '../component/component.json' with { type: 'json' }
import connector from '../component/connectors/confluence.json' with { type: 'json' }
import cases from './fixtures/contracts.json' with { type: 'json' }

const operations = Object.fromEntries(connector.operations.map(op => [op.id, op]))
const lists = ['tree', 'search', 'recent']
const reads = [...lists, 'detail', 'diff', 'draft', 'review']
const writes = ['save', 'publish', 'update']
const accepted = cases.filter(row => row.expect === 'accept' && row.output)
const response = (id, mode) => accepted.find(row => row.operation === id && row.input.mode === mode)

test('Only the approved Confluence host profile receives scoped, closed requests', () => {
  assert.equal(manifest.id, 'confluence')
  assert.equal(manifest.version, '1.0.0')
  assert.equal(manifest.minAidesVersion, '0.8.6')
  assert.deepEqual(manifest.connectors, [{ id: 'confluence', name: 'Confluence Cloud', entry: 'connectors/confluence.json' }])
  assert.deepEqual(connector.connections, [{id: 'confluence', origin: 'https://api.atlassian.com'}])
  assert.deepEqual(connector.resources, [{id: 'resource', type: 'resource'}])
  assert.equal(connector.datasets, undefined)
  assert.deepEqual(connector.operations.map(op => op.id), [...reads, ...writes])
  for (const op of connector.operations) {
    const action = reads.includes(op.id) ? 'read' : op.id === 'save' ? 'create' : 'update'
    assert.deepEqual(op.execution, {adapter: 'host', version: 1, capability: 'service', action, profile: {id: 'confluence'}})
    assert.deepEqual(op.effects, [action, 'outbound'])
    assert.deepEqual(op.availability, op.id === 'recent' ? ['view', 'widget'] : ['view'])
    assert.equal(op.connection, 'confluence')
    assert.deepEqual(op.resources, ['resource'])
    assert.ok(op.input.required.includes('resource'))
    assert.equal(op.input.properties.resource.format, 'resource')
    assert.ok(Object.values(op.input.properties).every(field => field.type === 'string'))
    for (const spec of [op.input, op.output, op.output.properties.items.items]) {
      assert.equal(spec.additionalProperties, false)
    }
  }
})

test('Contract cases cover caller boundaries, destination overrides and unapproved fields', () => {
  for (const op of connector.operations) {
    const rows = cases.filter(row => row.operation === op.id && row.connector === 'confluence')
    for (const caller of ['view', 'widget', 'agent', 'automation']) {
      const expect = op.availability.includes(caller) ? 'accept' : 'deny'
      assert.ok(rows.some(row => row.caller === caller && row.expect === expect), op.id + ' ' + caller)
    }
    assert.ok(rows.some(row => row.input.url && row.caller === 'view' && row.expect === 'deny'))
    for (const expect of ['accept', 'deny']) {
      assert.ok(rows.some(row => row.output && row.expect === expect), op.id + ' output ' + expect)
    }
  }
})

test('Lists and the widget are limited to current page metadata', () => {
  for (const id of lists) {
    const rows = operations[id].output.properties.items
    assert.equal(rows.maxItems, 10)
    assert.deepEqual(rows.items.properties.state.enum, ['current'])
    assert.deepEqual(Object.keys(rows.items.properties).sort(), ['id','link','parent','state','title','updated','version'])
  }
  const widget = accepted.filter(row => row.caller === 'widget')
  assert.ok(widget.every(row => row.operation === 'recent' && row.output.items.length <= 5))
  assert.deepEqual(new Set(widget.map(row => row.output.status)), new Set(['ok','offline','rateLimited']))
  assert.ok(cases.some(row => row.caller === 'widget' && row.output?.items[0]?.body && row.expect === 'deny'))
})

test('Pagination, historical citations and a comparison retain source, revision and paragraph', () => {
  const first = accepted.find(row => row.operation === 'search' && row.output.next)
  const next = accepted.find(row => row.operation === 'search' && row.input.page === first.output.next)
  assert.equal(first.input.resource, next.input.resource)
  assert.equal(first.input.query, next.input.query)
  assert.notEqual(first.output.items[0].id, next.output.items[0].id)
  const previous = accepted.find(row => row.operation === 'detail' && row.input.version)
  const current = response('detail').output.items[0]
  const diff = response('diff')
  const old = previous.output.items[0]
  assert.equal(old.state, 'historical')
  assert.equal(diff.input.version, old.version)
  assert.equal(diff.input.id, current.id)
  assert.equal(diff.output.items[0].version, current.version)
  assert.equal(new URL(old.link).searchParams.get('pageVersion'), old.version)
  for (const page of [old, current]) {
    assert.ok(page.citation.includes(previous.output.space))
    assert.ok(page.citation.includes('v' + page.version + ' · ¶1–2 · ' + page.link))
    assert.ok(diff.output.items[0].changes.includes(page.paragraphs.split('\n')[1]))
  }
})

test('Each write requires its own review, target, audience and verification result', () => {
  assert.deepEqual(operations.review.input.properties.mode.enum, writes)
  const reviews = new Set()
  for (const mode of writes) {
    const op = operations[mode]
    assert.deepEqual(op.input.required, ['resource','id','version','visibility','review','title','body'])
    assert.deepEqual(op.input.properties.review, {type: 'string', minLength: 64, maxLength: 64})
    assert.equal(op.output.properties.items.minItems, 1)
    assert.equal(op.output.properties.items.maxItems, 1)
    assert.deepEqual(op.output.properties.status.enum, ['ok'])
    const preview = response('review', mode)
    const {input, output} = response(mode)
    assert.equal(input.resource, preview.input.resource)
    assert.equal(input.resource, output.resource)
    assert.equal(input.id, preview.input.id)
    const reviewed = preview.output.items[0]
    for (const key of ['id', 'version', 'review', 'visibility']) {
      assert.equal(input[key], reviewed[key])
      assert.ok(cases.some(row => row.operation === mode && row.caller === 'view' && !(key in row.input) && row.expect === 'deny'))
    }
    reviews.add(input.review)
    assert.equal(output.items[0].title, input.title)
  }
  assert.equal(reviews.size, 3)
})

test('Draft readback stays unpublished until separate review, then append preserves the original', () => {
  const saved = response('save')
  const draft = saved.output.items[0]
  assert.equal(draft.state, 'draft')
  assert.equal(draft.parent, saved.input.id)
  assert.notEqual(draft.id, draft.parent)
  assert.deepEqual(draft, response('draft').output.items[0])
  const published = response('publish')
  assert.equal(published.input.id, draft.id)
  assert.equal(published.input.body, draft.body)
  assert.deepEqual(published.output.items[0], {...draft, state: 'current'})
  const update = response('update')
  const changed = update.output.items[0]
  assert.equal(changed.id, draft.id)
  assert.equal(changed.version, String(Number(published.output.items[0].version) + 1))
  assert.equal(changed.body, draft.body + '\n' + update.input.body)
})
