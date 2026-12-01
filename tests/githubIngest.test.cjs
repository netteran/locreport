const { test } = require('node:test')
const assert = require('node:assert/strict')
const ts = require('typescript')
const fs = require('node:fs')
const mod = { exports: {} }
new Function('exports', 'require', 'module', ts.transpileModule(fs.readFileSync('lib/githubIngest.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS }
}).outputText)(mod.exports, require, mod)
const { githubIngestConfig, sourcesInput, findDispatchedRun, describeRun, newRequestId } = mod.exports

test('no token means the button falls back to the browser run', () => {
  assert.equal(githubIngestConfig({}), null)
  assert.equal(githubIngestConfig({ GITHUB_WORKFLOW_TOKEN: '  ' }), null)
  assert.deepEqual(githubIngestConfig({ GITHUB_WORKFLOW_TOKEN: 't' }), { token: 't', repo: 'netteran/locreport', ref: 'main' })
})

test('only source UUIDs can reach the workflow input', () => {
  const id = '70000000-0000-4000-8000-000000000001'
  assert.equal(sourcesInput(undefined), '')
  assert.equal(sourcesInput([]), '')
  assert.equal(sourcesInput([id, id]), `${id},${id}`)
  assert.throws(() => sourcesInput(['x; rm -rf /']))
  assert.throws(() => sourcesInput('abc'))
})

test('follows only the run carrying this dispatch\'s request id', () => {
  const run = (id, display_title, event = 'workflow_dispatch') => ({ id, display_title, event, created_at: '2026-12-01T21:00:00Z', status: 'queued', conclusion: null, html_url: `https://github.com/r/${id}` })
  const runs = [run(3, 'Ingest otherrequest1'), run(2, 'Ingest abc123def456'), run(9, 'Ingest abc123def456', 'schedule'), run(1, 'Ingest')]
  assert.equal(findDispatchedRun(runs, 'abc123def456').id, 2)
  assert.equal(findDispatchedRun(runs, 'missing00000'), null)
  assert.equal(findDispatchedRun(runs, 'Ingest'), null)
  assert.match(newRequestId(), /^[a-z0-9]{8,40}$/)
})

test('describes each run state in plain words', () => {
  assert.match(describeRun(null), /Starting/)
  assert.match(describeRun({ status: 'queued', done: false }), /Queued/)
  assert.match(describeRun({ status: 'in_progress', done: false }), /close this page/)
  assert.equal(describeRun({ status: 'completed', conclusion: 'success', done: true }), 'GitHub run finished')
  assert.match(describeRun({ status: 'completed', conclusion: 'failure', done: true }), /errors/)
})
