const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript')
function load(file, dependencies = {}) {
  const m = { exports: {} }
  new Function('exports', 'require', 'module', ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
  }).outputText)(m.exports, id => dependencies[id] || require(id), m)
  return m.exports
}
const unauthorized = () => new Response('{}', { status: 401 })
const touched = () => { throw new Error('the database was reached without an admin session') }
const dependencies = {
  '@/lib/adminAuth': { requireAdmin: async () => null, unauthorized },
  '@/lib/supabase/server': { createClient: touched, createServiceClient: touched },
  '@/lib/feedUrl': {}, '@/lib/directory': {}, '@/lib/directoryFeatured': {}, '@/lib/directoryFeaturedStore': {}, '@/lib/data/directory': { DIRECTORY: [] }, '@/lib/revalidate': {}
}
const guarded = {
  'app/api/scraped-sources/route.ts': ['GET', 'POST'],
  'app/api/scraped-sources/[id]/route.ts': ['GET', 'PATCH', 'DELETE'],
  'app/api/directory/route.ts': ['POST'],
  'app/api/directory/[slug]/route.ts': ['PATCH', 'DELETE'],
  'app/api/admin/featured-companies/route.ts': ['GET', 'POST'],
  'app/api/admin/fix-vozo-article/route.ts': ['POST']
}
for (const [file, methods] of Object.entries(guarded)) {
  test(`${file} answers 401 without an admin session`, async () => {
    const route = load(file, dependencies)
    for (const method of methods) {
      const response = await route[method](new Request('http://localhost/', { method: method === 'GET' ? 'GET' : 'POST', body: method === 'GET' ? undefined : '{}' }), { params: Promise.resolve({ id: 'x', slug: 'x' }) })
      assert.equal(response.status, 401, method)
    }
  })
}
// Visitors use these without an account; everything else that writes needs a check.
const PUBLIC_WRITES = ['app/api/contact/route.ts', 'app/api/subscribe/route.ts',
  'app/api/subscribe/preferences/route.ts', 'app/api/subscribe/unsubscribe/route.ts']
test('every other route that writes checks who is calling', () => {
  const routes = fs.readdirSync('app/api', { recursive: true }).map(f => path.posix.join('app/api', String(f))).filter(f => f.endsWith('route.ts'))
  const open = routes.filter(f => {
    const code = fs.readFileSync(f, 'utf8')
    return /export (async )?(function|const) (POST|PUT|PATCH|DELETE)\b/.test(code) && !/requireAdmin\(|isCronRequest\(|CRON_SECRET|getUser\(/.test(code)
  })
  assert.deepEqual(open.sort(), [...PUBLIC_WRITES].sort())
})
