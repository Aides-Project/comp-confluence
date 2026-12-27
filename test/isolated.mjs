// Explicit integration test for an unsigned local ZIP and a disposable debug workspace.
// No connection credentials, browser flow, models, Confluence requests or existing user profile.
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const { AIDES_COMPONENT_CLI: cli, AIDES_DEBUG_SERVER: server } = process.env
const zip = process.argv[2]
assert(zip && isAbsolute(cli) && isAbsolute(server))
const {
  manageRequest, checkServer, checkInstallation, planWidgetPlacement, checkWidgetPlacement
} = await import(new URL('./lib/isolated.mts', pathToFileURL(cli)))
const run = (...args) => JSON.parse(execFileSync(process.execPath, [cli, ...args]))
assert.equal(run('verify', zip, zip + '.sha256').ok, true)
const { manifest, hostRequirements } = run('inspect', zip)
assert.equal(manifest.id, 'confluence')
assert.deepEqual(hostRequirements, { service: 1, ecosystemServices: 2, serviceGroups: 1, widgetPresentation: 1 })

const listener = createServer().listen(0, '127.0.0.1')
await once(listener, 'listening')
const port = listener.address().port
listener.close()
await once(listener, 'close')
const home = realpathSync(mkdtempSync(join(tmpdir(), 'confluence-check-')))
const data = join(home, 'workspace')
const env = {
  PATH: '/usr/bin:/bin:/usr/sbin:/sbin', HOME: home, TMPDIR: home,
  AIDES_DATA_DIR: data, AIDES_TEST_COMPONENT_ROOT: data, AIDES_MODEL_CACHE_DIR: join(home, 'models'),
  AIDES_HOST: '127.0.0.1', AIDES_PORT: String(port)
}
const child = spawn(server, ['serve'], { cwd: home, env, stdio: 'ignore' })
const stopped = once(child, 'exit').catch(() => {})
const interrupt = () => child.kill('SIGTERM')
process.once('SIGINT', interrupt)
process.once('SIGTERM', interrupt)
let token
async function call(route, body, denied = false) {
  const reply = await fetch('http://127.0.0.1:' + port + '/api/v1/' + route, {
    method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined
  })
  const context = [route, body?.action, reply.status].join(' ')
  if (denied) {
    assert.ok([400, 403, 409, 422].includes(reply.status), context)
    return reply.status
  }
  assert.ok(reply.ok, context)
  return reply.json()
}

try {
  for (let i = 0; ; i++) {
    assert(i < 100 && child.pid && child.exitCode === null && child.signalCode === null)
    if (await call('health').then(v => v.status === 'ok', () => false)) break
    await delay(100)
  }
  const code = execFileSync(server, ['invite'], { env, cwd: home, encoding: 'utf8' }).trim()
  token = (await call('pair', { name: 'Confluence offline test', code })).token
  assert(token)
  const area = randomUUID().toUpperCase()
  await call('areas', { name: 'Synthetic retrospective', icon: 'book', id: area })
  const api = (action, fields, denied) =>
    call('components/manage', manageRequest(action, fields, hostRequirements), denied)
  const catalog = () => api('catalog', { area, localeCapability: 3 })
  const change = async (action, fields, denied) => api(action, { revision: (await catalog()).revision, ...fields }, denied)
  const initial = await catalog()
  checkServer(initial, hostRequirements)
  const { workspaceID } = initial
  assert.equal(initial.installations.length, 0)
  const install = manageRequest('install', { revision: initial.revision, zip: readFileSync(zip).toString('base64') }, hostRequirements)
  const legacy = structuredClone(install)
  delete legacy.hostCapabilities.serviceGroups
  const incompatible = await call('components/manage', legacy, true)
  assert.equal((await catalog()).installations.length, 0)
  // Widget previews are optional for clients that support all service operations.
  const oldInstall = structuredClone(install)
  delete oldInstall.hostCapabilities.widgetPresentation
  const { installation, generation } = await call('components/manage', oldInstall)
  const oldRequest = structuredClone(manageRequest('catalog', { area, localeCapability: 3 }, hostRequirements))
  delete oldRequest.hostCapabilities.widgetPresentation
  const oldCatalog = await call('components/manage', oldRequest)
  checkInstallation(oldCatalog, { service: 1, ecosystemServices: 2, serviceGroups: 1 }, installation, generation)
  const [oldPackage] = oldCatalog.installations
  assert.ok(!('widgetTemplates' in oldPackage))
  assert.deepEqual(oldPackage.manifest.widgets, manifest.widgets)
  assert.equal(oldPackage.presentations['widget.confluence'], 4)
  checkInstallation(await catalog(), hostRequirements, installation, generation)
  const membership = { area, installation, generation, workspaceID }
  await change('join', membership)
  const entry = 'confluence'
  const [installed] = (await catalog()).installations
  const operations = ['tree','search','recent','detail','diff','draft','review','save','publish','update']
  const purposes = installed.connectors[entry].purposeUses
  assert.deepEqual(new Set(Object.keys(purposes)), new Set(operations))
  for (const uses of Object.values(purposes)) assert.deepEqual(uses, ['display'])
  const auth = await api('oauthProfiles', { workspaceID, installation, entry })
  assert.ok(['missingReview','untrustedComponent','unregistered'].includes(auth.availability), auth.availability)
  assert.ok(!auth.profiles.some(item => item.declaration === entry || item.origin === 'https://api.atlassian.com'))
  assert.equal(auth.manualScopes?.length ?? 0, 0)
  const resource = 'confluence.aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa.22.33'
  const binding = { area, installation, kind: 'connector', entry, enabled: true,
    operations: operations.slice(0, 7), resources: [resource], dataPurposes: ['display'] }
  const unknown = await change('bind', { binding: { ...binding, connection: randomUUID().toUpperCase() } }, true)
  assert.equal(unknown, 403)
  assert.equal((await catalog()).bindings.length, 0)
  // Retain the selection before sign-in. This must never grant an account or a write.
  await change('bind', { binding })
  const [connector] = (await catalog()).bindings
  assert.equal(connector.kind, 'connector')
  assert.ok(!connector.connection)
  assert.deepEqual(new Set(connector.operations), new Set(binding.operations))
  const checks = { incompatible, legacyProjection: true, unknown, availability: auth.availability }
  for (const group of ['views','widgets','skills']) {
    assert.deepEqual(manifest[group].map(item => item.id), [entry])
  }
  assert.deepEqual(installed.languages, ['en','zh-Hans'])
  assert.equal(installed.widgetTemplates[entry].widgetPresentation.version, 1)
  assert.notEqual(oldPackage.localeStamp, installed.localeStamp)
  for (const lang of installed.languages) {
    const names = JSON.parse(readFileSync(new URL('../component/locales/' + lang + '.json', import.meta.url)))
    for (const group of ['connectors','views','widgets','skills']) {
      for (const item of manifest[group] ?? []) {
        const key = group.slice(0,-1) + '.' + item.id + '.name'
        assert.equal(installed.locales[lang][key], names[key])
      }
    }
    const oldLabels = oldPackage.locales[lang]
    assert.equal(oldLabels['widget.confluence.name'], names['widget.confluence.name'])
    const sampleKeys = Object.keys(names).filter(key => key.startsWith('tile.sample.'))
    assert.ok(sampleKeys.length)
    for (const key of sampleKeys) {
      assert.ok(!(key in oldLabels))
      assert.equal(installed.locales[lang][key], names[key])
    }
    const hint = installed.locales[lang]['connector.confluence.resourceHint']
    assert.equal(hint, names['connector.confluence.resourceHint'])
    assert.match(hint, /confluence\./)
  }
  const fixtures = JSON.parse(readFileSync(new URL('fixtures/contracts.json', import.meta.url)))
  for (const kind of ['view','widget']) {
    const item = manifest[kind + 's']?.[0]
    const widget = kind === 'widget'
    const page = JSON.parse(readFileSync(new URL('../component/' + item.entry, import.meta.url)))
    const configuration = widget ? {resource} : undefined
    await change('bind', {binding: {area, installation, kind, entry, enabled:true, connector:connector.id, configuration}})
    const active = await catalog()
    const bound = active.bindings.find(row => row.kind === kind)
    const scope = {area, binding:bound.id, version:bound.version, presentationVersion:4}
    if (widget) {
      const placement = planWidgetPlacement(active, bound, randomUUID().toUpperCase())
      if (placement) {
        const hidden = await api('page', scope, true)
        assert.equal(hidden, 403)
        const receipt = await api('widgetLayout', placement)
        checkWidgetPlacement(await catalog(), placement, receipt)
        checks.placement = { hidden, verified: true }
      }
    }
    const { widgetPresentation, ...livePage } = page
    assert.equal(widgetPresentation?.version, widget ? 1 : undefined)
    assert.deepEqual((await api('page',scope)).page, livePage)
    const references = widget ? page.dataSources : page.actions
    assert.deepEqual(new Set(references.map(row => row.operation)), new Set(widget ? ['recent'] : operations))
    const denials = {}
    for (const ref of references) {
      const {input} = fixtures.find(row => row.operation === ref.operation && row.caller === kind &&
        row.output && row.expect === 'accept')
      assert.equal(input.resource, resource)
      const denied = await api('invoke', { ...scope, operation:ref.operation, source:ref.id, input,
        ...(widget ? {readOnly:true} : {}), requestID:randomUUID(), timeZone:'UTC', locale:widget ? 'zh-Hans' : 'en' }, true)
      assert.equal(denied,403,ref.operation)
      denials[ref.operation] = denied
    }
    await change('remove',{binding:bound.id})
    const removed = await api('page',scope,true)
    assert.equal(removed,403)
    checks[kind] = {denials, removed}
  }
  await change('remove', { binding: connector.id })
  await change('bind', { binding: { area, installation, kind:'skill', entry, enabled:true } })
  assert.deepEqual((await catalog()).bindings.map(row => row.kind), ['skill'])
  checks.guidance = true
  await change('leave', membership)
  await change('uninstall', { installation })
  const final = await catalog()
  assert.equal(final.installations.length, 0)
  assert.equal(final.bindings.length, 0)
  console.log({ id:entry, ...checks, uninstalled:true })
} finally {
  if (child.exitCode === null && child.signalCode === null && child.pid) {
    child.kill('SIGTERM')
    const timer = setTimeout(() => child.kill('SIGKILL'), 5000)
    await stopped
    clearTimeout(timer)
  }
  rmSync(home, { recursive: true, force: true })
}
