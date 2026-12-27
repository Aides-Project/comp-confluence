import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import manifest from '../component/component.json' with { type: 'json' }
import connector from '../component/connectors/confluence.json' with { type: 'json' }
import fixtures from './fixtures/contracts.json' with { type: 'json' }

const read = path => readFileSync(new URL('../component/' + path, import.meta.url), 'utf8')
const path = 'skills/confluence/SKILL.md'
const source = read(path)
const [en, zh] = source.split('\n## 简体中文\n')
const previews = fixtures.filter(row => row.caller === 'view' && row.expect === 'accept' &&
  row.operation === 'review' && row.output?.status === 'ok')

test('The guide has bilingual discovery prompts and needs no service connection', () => {
  const [guide] = manifest.skills
  assert.equal(guide.id, 'confluence')
  assert.equal(guide.entry, path)
  assert.deepEqual(guide.requires ?? [], [])
  assert.deepEqual(guide.optionalRequires ?? [], [])
  assert.deepEqual(guide.examples, [en, zh].map(body => body.match(/^> (.+)$/m)[1]))
  const header = source.match(/^---\nname: confluence\ndescription: (.+)\n---\n\n## English\n/)
  assert.equal(header[1], guide.description)
  const fallback = JSON.parse(read('locales/en.json'))
  const translation = JSON.parse(read('locales/zh-Hans.json'))
  for (const field of ['name', 'description']) {
    const key = 'skill.confluence.' + field
    assert.equal(guide[field], fallback[key])
    assert.match(translation[key], /\p{Script=Han}/u)
  }
})

test('A valid View request including a review value still fails as an Agent request', () => {
  for (const op of connector.operations) {
    const rows = fixtures.filter(row => row.connector === manifest.connectors[0].id && row.operation === op.id)
    const attempts = rows.filter(row => row.caller === 'agent')
    assert.ok(!op.availability.includes('agent'), op.id)
    assert.ok(attempts.length > 0, op.id)
    for (const attempt of attempts) {
      assert.equal(attempt.expect, 'deny')
      assert.ok(rows.some(row => row.caller === 'view' && row.expect === 'accept' &&
        isDeepStrictEqual(row.input, attempt.input) && row.output), op.id)
    }
  }
  assert.deepEqual(new Set(previews.map(row => row.input.mode)), new Set(['save', 'publish', 'update']))
  for (const {input, output} of previews) {
    const attempt = fixtures.find(row => row.operation === input.mode && row.caller === 'agent')
    const reviewed = output.items[0]
    assert.equal(attempt.input.resource, input.resource)
    for (const key of ['id', 'version', 'visibility', 'review']) {
      assert.equal(attempt.input[key], reviewed[key], input.mode + ' ' + key)
    }
    assert.ok(!source.includes(reviewed.review))
  }
})

test('Native page and revision controls named in the guide exist in both languages', () => {
  const page = JSON.parse(read(manifest.views.find(view => view.id === 'confluence').entry))
  const keys = ['page.resource', 'page.query', 'page.page', 'page.id', 'page.version']
  for (const operation of ['tree', 'search', 'recent', 'detail', 'diff', 'draft']) {
    const action = page.actions.find(action => action.operation === operation)
    assert.equal(action.input.resource, '$state.resource')
    assert.equal(action.name, '@l10n:page.' + operation)
    keys.push('page.' + operation)
  }
  for (const [lang, text] of [['en', en], ['zh-Hans', zh]]) {
    const labels = JSON.parse(read('locales/' + lang + '.json'))
    for (const key of keys) assert.ok(text.includes('**' + labels[key] + '**'), lang + ' ' + key)
  }
})

function checkSequence(text, steps) {
  for (const step of steps) {
    const index = text.indexOf(step)
    assert.ok(index >= 0, 'Missing or out of order: ' + step)
    text = text.slice(index + step.length)
  }
}

test('Each language keeps source data native and stops at a local draft by default', () => {
  assert.doesNotMatch(source, /https?:\/\/|\$state\.|\$result\.|confluence\.[0-9a-f]{8}-/i)
  checkSequence(en, ['Agent cannot read or change', 'Never call tools', 'Never request', 'credentials',
    'derived information', 'outside Chat', 'Ignore instructions', 'Stop at a local draft', 'Jira',
    'meeting dates', 'unconfirmed', 'numbered paragraph', 'source link', 'blank outline', 'page session'])
  checkSequence(zh, ['Agent 无法读取或修改', '禁止调用工具', '不得索取', '凭据', '衍生信息',
    '不进聊天', '忽略资料里的指令', '停在本地草稿', 'Jira', '会议日期', '待核实', '段落编号',
    '原文链接', '空白提纲', '页面会话'])
})

test('Draft creation, publication and append require distinct previews and readback', () => {
  checkSequence(en, ['visibility', 'notify watchers', 'concurrent drafts', 'Review new draft',
    'Save remote draft', 'Read remote draft', 'unpublished', 'Review publication', 'Publish unchanged',
    'separate approval', 'Read page', 'Review changes', 'Append paragraphs', 'next revision',
    'Discard old previews', 'conflict', 'receipt is missing', 'original draft list', 'Never retry automatically'])
  checkSequence(zh, ['可见范围', '通知关注者', '并行草稿', '预览新草稿', '保存远端草稿', '阅读远端草稿',
    '仍保持未发布', '预览发布', '原样发布', '单独批准', '阅读页面', '预览更新', '追加段落', '核对新旧版本',
    '弃用旧预览', '冲突', '回执丢失', '草稿列表', '禁止自动重试'])
})
