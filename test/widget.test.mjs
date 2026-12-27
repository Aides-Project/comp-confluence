import { test } from 'node:test'
import assert from 'node:assert/strict'
import widget from '../component/widgets/confluence.json' with { type: 'json' }
import connector from '../component/connectors/confluence.json' with { type: 'json' }
import cases from './fixtures/contracts.json' with { type: 'json' }
import en from '../component/locales/en.json' with { type: 'json' }
import zh from '../component/locales/zh-Hans.json' with { type: 'json' }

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

test('Rows preserve page identity and revision while hiding bodies, links and private fields', () => {
  const lists = nodes.filter(node => node.type === 'list')
  assert.equal(lists.length, 1)
  const [list] = lists
  assert.deepEqual(list.fields, ['title', 'updated', 'id', 'version'])
  assert.deepEqual(Object.keys(list.columns), list.fields)
  assert.deepEqual(list.fields.filter(key => list.columns[key].detail), ['id', 'version'])
  assert.deepEqual(list.columns.updated, { label: '@l10n:tile.updated', format: 'dateTime', timeZone: 'local' })
  for (const key of list.fields) {
    assert.ok(recent.output.properties.items.items.required.includes(key))
    assert.match(list.columns[key].label, /^@l10n:tile\./)
  }
  const [page] = ok.output.items
  const denied = samples.find(row => row.expect === 'deny' && row.output?.items[0]?.body).output.items[0]
  const visible = row => Object.fromEntries(list.fields.map(key => [key, row[key]]))
  assert.deepEqual(visible(denied), visible(page))
  const second = { ...page, id: '9007199254740993', version: '1' }
  assert.deepEqual([page, second].map(visible).map(({ title, id, version }) => [title, id, version]), [
    [page.title, page.id, page.version], [page.title, '9007199254740993', '1']
  ])
})

test('Only current response metadata supplies the site, space, root, check time and delay', () => {
  const fields = nodes.filter(node => node.source && node.type !== 'list')
  assert.deepEqual(fields.map(node => node.fields), [['site'], ['space'], ['root'], ['asOf'], ['retryAfter']])
  for (const node of fields) {
    const [key] = node.fields
    assert.equal(node.type, 'text')
    assert.deepEqual(Object.keys(node.columns), [key])
    assert.ok(recent.output.properties[key])
    assert.ok(nodes.some(label => label.text === node.columns[key].label))
    assert.ok(!(key in recent.output.properties.items.items.properties))
  }
  assert.deepEqual(fields[3].columns.asOf, { label: '@l10n:tile.checked', format: 'dateTime', timeZone: 'local' })
  assert.deepEqual(fields[4].columns.retryAfter, {
    label: '@l10n:tile.retry', format: 'decimal', scale: 0, unit: '@l10n:tile.seconds'
  })
  // The native account panel interprets status and suppresses the empty message on warnings.
  assert.deepEqual(recent.output.properties.status.enum.toSorted(), ['empty', 'offline', 'ok', 'partial', 'rateLimited'])
  assert.equal(widget.emptyState, '@l10n:tile.empty')
  assert.equal(widget.errorState, '@l10n:tile.error')
  for (const status of ['offline', 'rateLimited']) {
    const { output } = samples.find(row => row.expect === 'accept' && row.output?.status === status)
    assert.deepEqual(output.items, [])
    assert.equal(output.retryAfter > 0, status === 'rateLimited')
    for (const key of ['site', 'space', 'root', 'asOf']) assert.ok(!(key in output))
  }
})

test('The three preview sizes show fictional revisions in newest-first order in both languages', () => {
  const { version, variants, sample } = widget.widgetPresentation
  assert.equal(version, 1)
  assert.equal(widget.size, 'medium')
  assert.deepEqual(variants, { small: { maxRows: 1 }, medium: { maxRows: 3 }, large: { maxRows: 6 } })
  assert.equal(sample.rows.length, 4)
  for (const locale of [en, zh]) {
    const titles = new Set()
    let previous = '24:00'
    for (const row of sample.rows) {
      assert.deepEqual(Object.keys(row).sort(), ['detail', 'title', 'value'])
      const text = field => {
        assert.match(row[field], /^@l10n:tile\.sample\./)
        return locale[row[field].slice('@l10n:'.length)]
      }
      assert.match(text('title'), locale === en ? /[A-Za-z]/ : /\p{Script=Han}/u)
      titles.add(text('title'))
      assert.match(text('value'), /^(?:[01]\d|2[0-3]):[0-5]\d$/)
      assert.ok(text('value') < previous)
      previous = text('value')
      assert.match(text('detail'), locale === en ? /^Version [1-9]\d*$/ : /^第 [1-9]\d* 版$/)
    }
    assert.equal(titles.size, sample.rows.length)
  }
})
