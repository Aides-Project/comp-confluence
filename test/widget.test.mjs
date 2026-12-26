import { test } from 'node:test'
import assert from 'node:assert/strict'
import widget from '../component/widgets/confluence.json' with { type: 'json' }
import connector from '../component/connector/confluence.json' with { type: 'json' }
import cases from './fixtures/contracts.json' with { type: 'json' }

const recent = connector.operations.find(op => op.id === 'recent')
const nodes = widget.layout.flatMap(node => [node, ...(node.children ?? [])])
const samples = cases.filter(row => row.caller === 'widget' && row.operation === 'recent')
const ok = samples.find(row => row.expect === 'accept' && row.output?.status === 'ok')

test('One authorized root is required and only the first recent page is requested', () => {
  const { properties, required, additionalProperties } = widget.configuration
  assert.equal(additionalProperties, false)
  assert.deepEqual(required, ['resource'])
  assert.deepEqual(Object.keys(properties), required)
  const { title, description, ...shape } = properties.resource
  assert.equal(title, '@l10n:tile.resource')
  assert.equal(description, '@l10n:tile.hint')
  assert.deepEqual(shape, recent.input.properties.resource)
  assert.deepEqual(widget.dataSources, [{
    id: 'recent', operation: 'recent', name: '@l10n:tile.recent', input: { resource: '$state.resource' }
  }])
  assert.equal(recent.connection, widget.target)
  assert.equal(recent.execution.action, 'read')
  assert.deepEqual(recent.effects, ['read', 'outbound'])
  assert.deepEqual(recent.availability, ['view', 'widget'])
})

test('The heading opens Confluence without passing a row, a request or an external link', () => {
  assert.equal(widget.presentationVersion, 4)
  assert.equal(widget.target, 'confluence')
  assert.equal(widget.title, '@l10n:widget.confluence.name')
  assert.equal(widget.accessibility, '@l10n:tile.access')
  for (const key of ['actions', 'refresh', 'state', 'chat']) assert.ok(!(key in widget))
  for (const node of nodes) {
    assert.ok(['text', 'row', 'list'].includes(node.type))
    for (const key of ['action', 'target', 'reference', 'documents', 'arguments', 'asset']) assert.ok(!(key in node))
    if (node.source) assert.equal(node.source, 'recent')
    if (node.text) assert.match(node.text, /^@l10n:tile\./)
  }
  assert.ok(nodes.some(node => node.text === '@l10n:tile.read'))
})
