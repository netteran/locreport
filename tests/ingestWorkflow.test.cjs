const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs'), os = require('node:os'), path = require('node:path')
const { spawnSync } = require('node:child_process')
const workflow = fs.readFileSync('.github/workflows/ingest.yml', 'utf8')
function step(name) {
  const start = workflow.indexOf('      - name: ' + name + '\n')
  assert.ok(start >= 0, 'missing workflow step: ' + name)
  const end = workflow.indexOf('\n      - name:', start + 1)
  return workflow.slice(start, end < 0 ? undefined : end)
}
function execute(name, response, extraEnv = {}) {
  const script = step(name).split('        run: |\n')[1].split('\n').filter(line => line.startsWith('          ') || !line.trim()).map(line => line.slice(10)).join('\n')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ingest-workflow-'))
  try {
    fs.writeFileSync(path.join(dir, 'curl'), '#!/usr/bin/env node\nprocess.stdout.write(process.env.INGEST_TEST_RESPONSE)\n', { mode: 0o755 })
    return spawnSync('bash', ['-e', '-o', 'pipefail', '-c', script], { encoding: 'utf8', env: { ...process.env,
      PATH: dir + path.delimiter + process.env.PATH, CRON_SECRET: 'fixture-cron', VERCEL_AUTOMATION_SECRET: 'fixture-automation',
      INGEST_TEST_RESPONSE: typeof response === 'string' ? response : JSON.stringify(response), ...extraEnv } })
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
}
test('a partial feed-generation response makes the workflow fail visibly', () => {
  const result = execute('Refresh generated feeds', { processed: 2, succeeded: 1, failed: 1, results: [{ name: 'Good', status: 'success', itemCount: 5 }, { name: 'Broken', status: 'error' }] })
  assert.equal(result.status, 1)
  assert.match(result.stdout, /::error::1 generated feed/)
})
test('collection errors cannot pass as a green zero-result job', () => {
  const failed = execute('Run ingest', { processed: 0, skipped: 0, errors: ['Publisher: HTTP 403'], source_results: [] })
  assert.equal(failed.status, 1)
  assert.match(failed.stdout, /::error::1 collection error/)
  const quiet = execute('Run ingest', { processed: 0, skipped: 2, errors: [], complete: true })
  assert.equal(quiet.status, 0, quiet.stderr)
})
test('deferred work warns without treating ordinary extraction limits as failures', () => {
  const result = execute('Run ingest', { processed: 15, skipped: 0, errors: [], complete: false })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /::warning::Some feed entries were deferred/)
})
test('hosting security HTML still fails before the JSON response is trusted', () => {
  const result = execute('Run ingest', '<html>Security checkpoint</html>')
  assert.equal(result.status, 1)
  assert.match(result.stdout + result.stderr, /Expected a JSON object/)
})
test('downstream stages continue despite feed and collection failures', () => {
  for (const name of ['Run ingest', 'Match events and publish trusted Fact Flow items', 'Refresh suggested articles (never generate or publish articles)']) {
    assert.match(step(name), /if: \$\{\{ !cancelled\(\) && steps\.dst\.outputs\.proceed == 'true' \}\}/)
  }
})

test('a manual run for chosen sources collects and matches only those sources', () => {
  const ids = '70000000-0000-4000-8000-000000000001,70000000-0000-4000-8000-000000000002'
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ingest-args-'))
  try {
    const log = path.join(dir, 'args.log')
    const run = (name, response) => {
      const script = step(name).split('        run: |\n')[1].split('\n').filter(line => line.startsWith('          ') || !line.trim()).map(line => line.slice(10)).join('\n')
      fs.writeFileSync(path.join(dir, 'curl'), '#!/usr/bin/env node\nrequire("fs").appendFileSync(process.env.ARGS_LOG, JSON.stringify(process.argv.slice(2)) + "\\n")\nprocess.stdout.write(process.env.INGEST_TEST_RESPONSE)\n', { mode: 0o755 })
      return spawnSync('bash', ['-e', '-o', 'pipefail', '-c', script], { encoding: 'utf8', env: { ...process.env,
        PATH: dir + path.delimiter + process.env.PATH, CRON_SECRET: 'c', VERCEL_AUTOMATION_SECRET: 'v', SOURCES: ids, ARGS_LOG: log,
        INGEST_TEST_RESPONSE: JSON.stringify(response) } })
    }
    assert.equal(run('Run ingest', { processed: 1, skipped: 0, errors: [] }).status, 0)
    assert.equal(run('Match events and publish trusted Fact Flow items', { action: 'idle', processed: 0, errors: [] }).status, 0)
    const calls = fs.readFileSync(log, 'utf8').trim().split('\n').map(line => JSON.parse(line))
    assert.ok(calls[0].includes('https://locreport.com/api/ingest?sources=' + ids))
    const body = calls[1][calls[1].indexOf('-d') + 1]
    assert.deepEqual(JSON.parse(body), { source_ids: ids.split(',') })
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})
test('a scoped manual run skips the all-source feed refresh and podcast steps', () => {
  assert.match(step('Refresh generated feeds'), /env\.SOURCES == ''/)
  assert.match(step('Podcasts (auto)'), /if: \$\{\{ !cancelled\(\) && steps\.dst\.outputs\.proceed == 'true' && env\.SOURCES == '' \}\}/)
  assert.match(step('Check DST offset'), /sources input must be comma-separated source UUIDs/)
})

test('with the runner secrets set, jobs run their route code on the runner instead of calling Vercel', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ingest-runner-'))
  try {
    const log = path.join(dir, 'args.log')
    const fake = '#!/usr/bin/env node\nrequire("fs").appendFileSync(process.env.ARGS_LOG, JSON.stringify([require("path").basename(process.argv[1]), ...process.argv.slice(2)]) + "\\n")\nprocess.stdout.write(process.env.INGEST_TEST_RESPONSE)\n'
    fs.writeFileSync(path.join(dir, 'npx'), fake, { mode: 0o755 })
    fs.writeFileSync(path.join(dir, 'curl'), fake, { mode: 0o755 })
    const script = step('Match events and publish trusted Fact Flow items').split('        run: |\n')[1].split('\n').filter(line => line.startsWith('          ') || !line.trim()).map(line => line.slice(10)).join('\n')
    const result = spawnSync('bash', ['-e', '-o', 'pipefail', '-c', script], { encoding: 'utf8', env: { ...process.env,
      PATH: dir + path.delimiter + process.env.PATH, CRON_SECRET: 'c', RUN_ON_RUNNER: '1', ARGS_LOG: log,
      INGEST_TEST_RESPONSE: JSON.stringify({ action: 'idle', processed: 0, errors: [] }) } })
    assert.equal(result.status, 0, result.stderr)
    const calls = fs.readFileSync(log, 'utf8').trim().split('\n').map(line => JSON.parse(line))
    assert.deepEqual(calls, [['npx', '--no-install', 'tsx', 'scripts/run-route.ts', '/api/research/process', '{}']])
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})
