const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const fs = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')
const { vector } = require('@electric-sql/pglite-pgvector')

let db, upgradeFixture, publicationUpgradeDraft
const uid = () => randomUUID()
const scalar = async (sql, args = []) => (await db.query(sql, args)).rows[0]
const event = (stage = 'announced') => ({
  subject: 'RWS',
  action: 'acquisition',
  object: 'Acolad',
  stage,
  event_date: '2026-11-13',
  headline: `RWS ${stage} an acquisition of Acolad.`,
  entities: ['rws', 'acolad']
})
async function source(trusted = false) {
  const id = uid()
  await db.query('insert into rss_sources(id,name,auto_publish) values($1,$2,$3)', [
    id,
    'Publisher',
    trusted
  ])
  return id
}
async function candidate(sourceId, extra = {}) {
  const id = uid()
  await db.query(
    `insert into source_candidates(id,title,source_url,source_feed_id,extracted_facts,quality,allow_auto_publish,source_name)
    values($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      id,
      extra.title || 'A source title',
      `https://example.org/${id}`,
      sourceId,
      extra.facts || 'A sourced fact sheet',
      extra.quality || 'full',
      extra.allow_auto_publish !== false,
      'Publisher'
    ]
  )
  return id
}
async function record(
  candidateId,
  key = uid(),
  eventId = null,
  relation = 'new',
  auto = true,
  descriptor = event()
) {
  return (
    await scalar('select record_candidate_event($1,$2,$3,$4,$5,$6) as id', [
      candidateId,
      eventId,
      key,
      JSON.stringify(descriptor),
      relation,
      auto
    ])
  ).id
}
before(async () => {
  db = new PGlite({ extensions: { vector } })
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create table rss_sources(id uuid primary key default gen_random_uuid(),name text,kind text default 'feed',active boolean default true,auto_publish boolean default false);
    create table settings(key text primary key,value text);
    create table drafts(id uuid primary key default gen_random_uuid(),title text,slug text unique,content text,excerpt text,source_url text,
      source_feed_id uuid references rss_sources(id),source_published_at timestamptz,extracted_facts text,status text default 'pending',created_at timestamptz default now(),updated_at timestamptz default now());
    create table articles(id uuid primary key default gen_random_uuid(),title text,slug text unique,content text,excerpt text,source_url text,publisher text,
      image_url text,image_alt text,draft_id uuid references drafts(id),article_type text,author text,impact_score integer,time_horizon text,
      signal_ids text[],business_implications jsonb,affected_segments text[],published_at timestamptz default now(),updated_at timestamptz default now());`)
  await db.exec(fs.readFileSync('supabase/migrations/20260624_create_facts.sql', 'utf8'))
  await db.exec(`insert into articles(id,title) values('00000000-0000-4000-8000-000000000001','Legacy article');
    insert into facts(content,article_id) values('Already public','00000000-0000-4000-8000-000000000001');
    insert into facts(content) values('Private pending fact');`)
  await db.exec(`insert into drafts(id,title,slug,content,source_url,extracted_facts) values
    ('00000000-0000-4000-8000-000000000002','Legacy source','legacy-source','Generated prose is not original evidence','https://legacy.example/news','Original extracted facts');
    insert into facts(content,draft_id) values('Old parked headline','00000000-0000-4000-8000-000000000002');`)
  await db.exec(fs.readFileSync('supabase/migrations/20261113_research_publications.sql', 'utf8'))
  const retained = await candidate(await source()), other = await candidate(await source()), comp = uid()
  await db.query('select reserve_composition($1,$2,$3)', [comp, [retained, other], uid()])
  upgradeFixture = { retained, other, comp }
  await db.exec(fs.readFileSync('supabase/migrations/20261114_single_source_articles.sql', 'utf8'))
  publicationUpgradeDraft = uid()
  await db.query('insert into drafts(id,title,content) values($1,$2,$3)', [publicationUpgradeDraft, 'Blocked draft', 'Article'])
  await assert.rejects(db.query('select publish_editorial_draft($1,$2)', [publicationUpgradeDraft,
    JSON.stringify({ title: 'Blocked draft', slug: 'blocked-draft', content: 'Article', business_implications: ['Buyer impact'] })
  ]), /business_implications.*jsonb.*text\[\]/)
  await db.exec(fs.readFileSync('supabase/migrations/20261115_publication_metadata_types.sql', 'utf8'))
  await db.exec(fs.readFileSync('supabase/migrations/20261115_publication_metadata_types.sql', 'utf8'))
  await db.exec(fs.readFileSync('supabase/migrations/20261117_candidate_evidence_pool.sql', 'utf8'))
  await db.exec(fs.readFileSync('supabase/migrations/20261118_editorial_pitches.sql', 'utf8'))
  await db.exec(fs.readFileSync('supabase/migrations/20261118_editorial_pitches.sql', 'utf8'))
  await db.exec(fs.readFileSync('supabase/migrations/20261119_autopublish_snippet_facts.sql', 'utf8'))
  await db.exec(fs.readFileSync('supabase/migrations/20261121_monthly_report_drafts.sql', 'utf8'))
  await db.exec(fs.readFileSync('supabase/migrations/20261121_monthly_report_drafts.sql', 'utf8'))
  await db.exec(fs.readFileSync('supabase/migrations/20261123_monthly_report_date_range.sql', 'utf8'))
  await db.exec(fs.readFileSync('supabase/migrations/20261123_monthly_report_date_range.sql', 'utf8'))
  await db.exec(`insert into articles(slug,title,article_type,content,source_url,business_implications,published_at) values
    ('2026/10/01/old-news','Historical copy','industry',repeat('news ',220),'https://publisher.example/news','["First takeaway","Second takeaway"]','2026-10-01'),
    ('old-news','Canonical news','industry',repeat('news ',220),'https://publisher.example/news','["First takeaway","Second takeaway"]','2026-10-02'),
    ('long-form','Long-form analysis','industry',repeat('analysis ',650),'https://publisher.example/analysis','["First takeaway","Second takeaway"]','2026-10-03'),
    ('the-2026-slator-','Alias with older short copy','industry',repeat('news ',220),'https://publisher.example/news','["First takeaway","Second takeaway"]','2026-10-03'),
    ('the-2026-slator-index','The index analysis','industry',repeat('analysis ',650),'https://publisher.example/analysis',null,'2026-10-04'),
    ('monthly-report-november-2025','November 2025 report','monthly-summary','Briefing evidence',null,null,'2025-12-02');`)
  await db.exec(fs.readFileSync('supabase/migrations/20261130_content_taxonomy.sql', 'utf8'))
  await db.exec(fs.readFileSync('supabase/migrations/20261201_editorial_topics.sql', 'utf8'))
  await db.exec(fs.readFileSync('supabase/migrations/20261201_editorial_topics.sql', 'utf8'))
  await db.exec(fs.readFileSync('supabase/migrations/20261203_story_group_subjects.sql', 'utf8'))
  await db.exec(fs.readFileSync('supabase/migrations/20261203_story_group_subjects.sql', 'utf8'))
  await db.exec(fs.readFileSync('supabase/migrations/20261230_claim_first_compositions.sql', 'utf8'))
  await db.exec(fs.readFileSync('supabase/migrations/20261230_claim_first_compositions.sql', 'utf8'))
  await db.exec(
    'grant usage on schema public to anon,authenticated,service_role;grant select on all tables in schema public to anon,authenticated;grant all on all tables in schema public to service_role;'
  )
})
after(async () => {
  if (db) await db.close()
})

test('taxonomy classifies and deduplicates historical publications while preserving slugs', async () => {
  const { rows } = await db.query(
    `select content_slug, content_type, slug from public_article_index
     where content_slug in ('old-news','long-form','november-2025-localization-industry-report','the-2026-slator-index')
     order by content_slug`
  )
  assert.deepEqual(rows, [
    { content_slug: 'long-form', content_type: 'analysis', slug: 'long-form' },
    { content_slug: 'november-2025-localization-industry-report', content_type: 'report', slug: 'monthly-report-november-2025' },
    { content_slug: 'old-news', content_type: 'brief', slug: 'old-news' },
    { content_slug: 'the-2026-slator-index', content_type: 'analysis', slug: 'the-2026-slator-index' },
  ])
  assert.equal((await scalar("select content_type from articles where slug='2026/10/01/old-news'")).content_type, 'brief')
  assert.equal((await scalar("insert into articles(slug,article_type) values('compatible-writer','industry') returning content_type")).content_type, 'analysis')
  await assert.rejects(db.query("insert into articles(slug,content_type) values('invalid-type','news')"), /invalid input value for enum/)
  await db.exec('set role anon')
  try {
    assert.equal((await scalar("select title from public_article_index where content_slug='old-news'")).title, 'Canonical news')
    await assert.rejects(db.query('select publish_editorial_draft($1,$2)', [uid(), '{}']), /permission denied/)
  } finally {
    await db.exec('reset role')
  }
})

test('editorial approval persists the selected type atomically', async () => {
  const draft = uid()
  await db.query('insert into drafts(id,title,content) values($1,$2,$3)', [draft, 'Industry news', 'Draft body'])
  const payload = JSON.stringify({ title: 'Industry news', slug: 'published-brief', content: 'Draft body', content_type: 'brief' })
  const { id } = await scalar('select publish_editorial_draft($1,$2) as id', [draft, payload])
  assert.deepEqual(await scalar('select content_type,content_slug from public_article_index where id=$1', [id]),
    { content_type: 'brief', content_slug: 'published-brief' })
  assert.deepEqual(await scalar('select status,content_type from drafts where id=$1', [draft]),
    { status: 'approved', content_type: 'brief' })
  assert.equal((await scalar('select publish_editorial_draft($1,$2) as id', [draft, payload])).id, id)
})

test('migration preserves public facts and keeps parked facts private', async () => {
  assert.equal(
    (await scalar("select status from facts where content='Already public'")).status,
    'published'
  )
  assert.equal(
    (await scalar("select status from facts where content='Private pending fact'")).status,
    'pending'
  )
  const imported = await scalar(
    "select extracted_facts,allow_auto_publish from source_candidates where source_url='https://legacy.example/news'"
  )
  assert.equal(imported.extracted_facts, 'Original extracted facts')
  assert.equal(imported.allow_auto_publish, false)
  assert.equal(
    (await scalar("select research_only from drafts where slug='legacy-source'")).research_only,
    true
  )
  assert.equal(
    (await scalar("select status from facts where content='Old parked headline'")).status,
    'rejected'
  )
  await db.exec('set role anon')
  try {
    assert.equal((await scalar('select count(*)::int as n from facts')).n, 1)
    assert.equal((await scalar('select count(*)::int as n from source_candidates')).n, 0)
    await assert.rejects(db.query('select claim_research_lock($1)', [uid()]), /permission denied/)
  } finally {
    await db.exec('reset role')
  }
})

test('multiple trusted sources and concurrent retries produce one public event fact', async () => {
  const s = await source(true),
    a = await candidate(s),
    b = await candidate(s),
    key = uid()
  const ids = await Promise.all([record(a, key), record(b, key)])
  assert.equal(ids[0], ids[1])
  const fact = await scalar('select id,content,published_at from facts where event_id=$1', [ids[0]])
  await record(b, key, ids[0], 'same')
  const later = await scalar('select id,content,published_at from facts where event_id=$1', [
    ids[0]
  ])
  assert.deepEqual(later, fact)
  assert.equal(
    (await scalar('select count(*)::int n from event_sources where event_id=$1', [ids[0]])).n,
    2
  )
})

test('untrusted facts await review; trusted corroboration publishes without duplicating', async () => {
  const a = await candidate(await source()),
    eid = await record(a)
  assert.equal(
    (await scalar('select status from facts where event_id=$1', [eid])).status,
    'pending'
  )
  const b = await candidate(await source(true))
  await record(b, uid(), eid, 'same')
  assert.equal(
    (await scalar('select status from facts where event_id=$1', [eid])).status,
    'published'
  )
})

test('trusted snippets auto-publish, while untrusted snippets and imported backlog stay pending', async () => {
  const trusted = await source(true), untrusted = await source(false)
  const published = await record(await candidate(trusted, { quality: 'snippet' }))
  const row = await scalar('select status,source_url,content,published_at from facts where event_id=$1', [published])
  assert.equal(row.status, 'published')
  assert.ok(row.source_url && row.content && row.published_at)
  for (const [feed, extra] of [
    [untrusted, { quality: 'snippet' }], [trusted, { quality: 'snippet', allow_auto_publish: false }]
  ]) {
    const eid = await record(await candidate(feed, extra))
    assert.equal((await scalar('select status from facts where event_id=$1', [eid])).status, 'pending')
  }
})

test('snippet publication still requires eligible, unambiguous events and deduplicates corroboration', async () => {
  const feed = await source(true), first = await candidate(feed, { quality: 'snippet' })
  const eid = await record(first, uid(), null, 'new', false)
  assert.equal((await scalar('select status from facts where event_id=$1', [eid])).status, 'pending')
  await record(await candidate(feed, { quality: 'snippet' }), uid(), eid, 'same')
  assert.equal((await scalar('select status from facts where event_id=$1', [eid])).status, 'published')
  assert.equal(Number((await scalar('select count(*) from facts where event_id=$1', [eid])).count), 1)
  const uncertain = await candidate(feed, { quality: 'snippet' })
  assert.equal(await record(uncertain, uid(), eid, 'uncertain'), null)
  assert.equal((await scalar('select event_id from source_candidates where id=$1', [uncertain])).event_id, null)
})

test('migration requeues only clean pending trusted snippet facts for processing', async () => {
  const feed = await source(true), id = await candidate(feed, { quality: 'snippet' })
  await record(id, uid(), null, 'new', false)
  const dismissed = await candidate(feed, { quality: 'snippet' })
  await record(dismissed, uid(), null, 'new', false)
  await db.query("update source_candidates set status='dismissed' where id=$1", [dismissed])
  const imported = await candidate(feed, { quality: 'snippet', allow_auto_publish: false })
  await record(imported)
  await db.exec(fs.readFileSync('supabase/migrations/20261119_autopublish_snippet_facts.sql', 'utf8'))
  assert.equal((await scalar('select processing_status from source_candidates where id=$1', [id])).processing_status, 'pending')
  for (const retained of [dismissed, imported]) {
    assert.equal((await scalar('select processing_status from source_candidates where id=$1', [retained])).processing_status, 'ready')
  }
})

test('conflicts do not rewrite the headline or count as supporting evidence', async () => {
  const s = await source(true),
    eid = await record(await candidate(s))
  const old = await scalar('select content,published_at from facts where event_id=$1', [eid])
  const c = await candidate(s)
  await record(c, uid(), eid, 'conflict')
  assert.deepEqual(
    await scalar('select content,published_at from facts where event_id=$1', [eid]),
    old
  )
  assert.equal(
    (await scalar('select confirmed from event_sources where candidate_id=$1', [c])).confirmed,
    false
  )
  assert.equal(
    (await scalar('select review_required from industry_events where id=$1', [eid]))
      .review_required,
    true
  )
})

test('uncertain matches are held without creating a second event or fact', async () => {
  const s = await source(true),
    eid = await record(await candidate(s)),
    c = await candidate(s)
  assert.equal(await record(c, uid(), eid, 'uncertain'), null)
  const row = await scalar(
    'select event_id,suggested_event_id,review_reason,status,processing_status from source_candidates where id=$1',
    [c]
  )
  assert.equal(row.event_id, null)
  assert.equal(row.suggested_event_id, eid)
  assert.match(row.review_reason, /Uncertain/)
  assert.equal(row.status, 'available', 'uncertain matches remain in the article evidence pool')
  assert.equal(row.processing_status, 'ready', 'uncertain matches remain eligible for article suggestions')
})

test('compositions reserve evidence atomically; failed overlapping reservations leave no orphan', async () => {
  const s = await source(),
    a = await candidate(s),
    b = await candidate(s),
    c = await candidate(s),
    comp = uid(),
    bad = uid()
  await db.query('select reserve_composition($1,$2,$3)', [comp, [a, b], uid()])
  await assert.rejects(
    db.query('select reserve_composition($1,$2,$3)', [bad, [b, c], uid()]),
    /unavailable/
  )
  assert.equal((await scalar('select count(*)::int n from compositions where id=$1', [bad])).n, 0)
  await db.query('select abandon_composition($1)', [comp])
  assert.equal(
    (await scalar('select status from source_candidates where id=$1', [a])).status,
    'available'
  )
})

test('single-source migration preserves existing reservations and private function permissions', async () => {
  const { comp, retained, other } = upgradeFixture
  assert.equal((await scalar('select count(*)::int n from composition_sources where composition_id=$1', [comp])).n, 2)
  for (const id of [retained, other]) {
    assert.equal((await scalar('select reserved_by from source_candidates where id=$1', [id])).reserved_by, comp)
  }
  for (const fn of ['reserve_composition(uuid,uuid[],uuid)', 'replace_composition_sources(uuid,uuid[])']) {
    for (const role of ['anon', 'authenticated', 'service_role']) {
      assert.equal((await scalar('select has_function_privilege($1,$2,$3) as allowed', [role, fn, 'EXECUTE'])).allowed, role === 'service_role')
    }
  }
})

test('single-source articles retain evidence, create pending drafts and publish only on explicit approval', async () => {
  const a = await candidate(await source(true)), eid = await record(a), comp = uid(), request = uid()
  const countBefore = (await scalar('select count(*)::int n from articles')).n
  await db.query('select reserve_composition($1,$2,$3)', [comp, [a], uid()])
  const snapshot = await scalar('select snapshot from composition_sources where composition_id=$1', [comp])
  assert.equal(snapshot.snapshot.id, a)
  assert.equal(snapshot.snapshot.extracted_facts, 'A sourced fact sheet')
  assert.equal((await scalar('select claim_composition_generation($1,$2) as ok', [comp, request])).ok, true)
  const url = snapshot.snapshot.source_url
  const { id: draft } = await scalar('select finish_composition_generation($1,$2,$3,$4,$5,$6) as id', [
    comp, request, 'Focused article', `An attributed article: [Publisher](${url}).`, 'single-' + comp, [url]
  ])
  assert.equal((await scalar('select status from drafts where id=$1', [draft])).status, 'pending')
  assert.equal((await scalar('select count(*)::int n from articles')).n, countBefore)
  const body = JSON.stringify({ title: 'Focused article', slug: 'single-' + comp, content: 'Article', covered_urls: [url] })
  const { id: article } = await scalar('select publish_editorial_draft($1,$2) as id', [draft, body])
  assert.equal((await scalar('select publish_editorial_draft($1,$2) as id', [draft, body])).id, article)
  assert.equal((await scalar('select status from source_candidates where id=$1', [a])).status, 'used')
  assert.equal((await scalar('select count(*)::int n from fact_article_links where fact_id in(select id from facts where event_id=$1) and article_id=$2', [eid, article])).n, 1)
})

test('compositions can change between multiple sources and one source without publishing a stale draft', async () => {
  const a = await candidate(await source()), b = await candidate(await source()), comp = uid(), request = uid()
  await db.query('select reserve_composition($1,$2,$3)', [comp, [a, b], uid()])
  await db.query('select claim_composition_generation($1,$2)', [comp, request])
  const { id: draft } = await scalar('select finish_composition_generation($1,$2,$3,$4,$5,$6) as id', [
    comp, request, 'Original', 'Body', 'replace-single-' + comp, []
  ])
  await db.query('select replace_composition_sources($1,$2)', [comp, [a]])
  assert.equal((await scalar('select count(*)::int n from composition_sources where composition_id=$1', [comp])).n, 1)
  assert.equal((await scalar('select status from source_candidates where id=$1', [b])).status, 'available')
  await assert.rejects(db.query('select publish_editorial_draft($1,$2)', [draft, JSON.stringify({ title: 'Stale', slug: 'stale-single-' + comp, content: 'Old' })]), /not ready/)
  await db.query('select replace_composition_sources($1,$2)', [comp, [a, b]])
  assert.equal((await scalar('select count(*)::int n from composition_sources where composition_id=$1', [comp])).n, 2)
  assert.equal((await scalar('select reserved_by from source_candidates where id=$1', [b])).reserved_by, comp)
})

test('source selection still rejects null, excessive and duplicated source selections atomically', async () => {
  const a = await candidate(await source()), comp = uid()
  for (const ids of [null, Array.from({ length: 9 }, uid), [a, a]]) {
    const bad = uid()
    await assert.rejects(db.query('select reserve_composition($1,$2,$3)', [bad, ids, uid()]), /Select at most 8|no longer exist/)
    assert.equal((await scalar('select count(*)::int n from compositions where id=$1', [bad])).n, 0)
  }
  await db.query('select reserve_composition($1,$2,$3)', [comp, [a], uid()])
  for (const ids of [null, Array.from({ length: 9 }, uid)]) {
    await assert.rejects(db.query('select replace_composition_sources($1,$2)', [comp, ids]), /Select at most 8/)
  }
  assert.equal((await scalar('select count(*)::int n from composition_sources where composition_id=$1', [comp])).n, 1)
})

test('manual generation and publication preserve source snapshots and are idempotent', async () => {
  const s = await source(true),
    a = await candidate(s),
    b = await candidate(s),
    e = await record(a),
    comp = uid(),
    request = uid()
  await db.query('select reserve_composition($1,$2,$3)', [comp, [a, b], uid()])
  const claims = await Promise.all([
    db.query('select claim_composition_generation($1,$2) as ok', [comp, request]),
    db.query('select claim_composition_generation($1,$2) as ok', [comp, request])
  ])
  assert.deepEqual(
    claims.map((r) => r.rows[0].ok),
    [true, false]
  )
  const url = (await scalar('select source_url from source_candidates where id=$1', [a])).source_url
  await assert.rejects(
    db.query('select finish_composition_generation($1,$2,$3,$4,$5,$6)', [
      comp,
      uid(),
      'Title',
      'Content',
      'wrong-token',
      [url]
    ]),
    /not generating/
  )
  const did = (
    await scalar('select finish_composition_generation($1,$2,$3,$4,$5,$6) as id', [
      comp,
      request,
      'Combined title',
      'Article content',
      'combined-' + comp,
      [url]
    ])
  ).id
  assert.equal((await scalar('select status from drafts where id=$1', [did])).status, 'pending')
  const body = JSON.stringify({
    title: 'Combined title',
    slug: 'published-' + comp,
    content: 'Article',
    covered_urls: [url],
    signal_ids: [],
    business_implications: [],
    affected_segments: []
  })
  const publications = await Promise.all([
    db.query('select publish_editorial_draft($1,$2) as id', [did, body]),
    db.query('select publish_editorial_draft($1,$2) as id', [did, body])
  ])
  const aid = publications[0].rows[0].id
  assert.equal(aid, publications[1].rows[0].id)
  assert.equal(
    (await scalar('select status from compositions where id=$1', [comp])).status,
    'published'
  )
  assert.equal(
    (await scalar('select status from source_candidates where id=$1', [a])).status,
    'used'
  )
  assert.equal(
    (await scalar('select count(*)::int n from fact_article_links where article_id=$1', [aid])).n,
    1
  )
  await db.query('delete from articles where id=$1', [aid])
  assert.equal(
    (await scalar('select status,article_id from facts where event_id=$1', [e])).status,
    'published'
  )
  assert.equal(
    (await scalar('select article_id from facts where event_id=$1', [e])).article_id,
    null
  )
})

test('merging duplicate events retains evidence and withdraws the duplicate permalink', async () => {
  const s = await source(true),
    a = await candidate(s),
    b = await candidate(s),
    from = await record(a),
    into = await record(b)
  await db.query('select merge_industry_events($1,$2)', [from, into])
  assert.equal(
    (await scalar('select count(*)::int n from event_sources where event_id=$1', [into])).n,
    2
  )
  assert.equal(
    (
      await scalar('select count(*)::int n from facts where event_id=$1 and status=$2', [
        into,
        'published'
      ])
    ).n,
    1
  )
  assert.equal(
    (await scalar('select event_id from source_candidates where id=$1', [a])).event_id,
    into
  )
})

test('changing evidence requires regeneration, releases removed inputs and preserves snapshots', async () => {
  const s = await source(),
    a = await candidate(s),
    b = await candidate(s),
    c = await candidate(s),
    comp = uid(),
    req = uid()
  await db.query('select reserve_composition($1,$2,$3)', [comp, [a, b], uid()])
  await db.query('select claim_composition_generation($1,$2)', [comp, req])
  const did = (
    await scalar('select finish_composition_generation($1,$2,$3,$4,$5,$6) as id', [
      comp,
      req,
      'Analysis',
      'Body',
      'change-' + comp,
      []
    ])
  ).id
  await db.query('update source_candidates set extracted_facts=$1 where id=$2', [
    'Later edited facts',
    a
  ])
  await db.query('select replace_composition_sources($1,$2)', [comp, [a, c]])
  assert.equal(
    (await scalar('select status from compositions where id=$1', [comp])).status,
    'editing'
  )
  assert.equal(
    (await scalar('select status from source_candidates where id=$1', [b])).status,
    'available'
  )
  assert.equal(
    (
      await scalar(
        "select snapshot->>'extracted_facts' as facts from composition_sources where composition_id=$1 and candidate_id=$2",
        [comp, a]
      )
    ).facts,
    'A sourced fact sheet'
  )
  await assert.rejects(
    db.query('select publish_editorial_draft($1,$2)', [
      did,
      JSON.stringify({ title: 'Stale', slug: 'stale-' + comp, content: 'Body' })
    ]),
    /not ready/
  )
})

test('a late-published fact gains existing analysis links without another article or fact', async () => {
  const s = await source(),
    a = await candidate(s),
    b = await candidate(s),
    eid = await record(a),
    comp = uid(),
    req = uid()
  await db.query('select reserve_composition($1,$2,$3)', [comp, [a, b], uid()])
  await db.query('select claim_composition_generation($1,$2)', [comp, req])
  const url = (await scalar('select source_url from source_candidates where id=$1', [a])).source_url
  const did = (
    await scalar('select finish_composition_generation($1,$2,$3,$4,$5,$6) as id', [
      comp,
      req,
      'Analysis',
      'Body',
      'late-' + comp,
      [url]
    ])
  ).id
  const article = await scalar('select publish_editorial_draft($1,$2) as id', [
    did,
    JSON.stringify({
      title: 'Analysis',
      slug: 'late-published-' + comp,
      content: 'Body',
      covered_urls: [url]
    })
  ])
  assert.equal(
    (
      await scalar('select count(*)::int n from fact_article_links where article_id=$1', [
        article.id
      ])
    ).n,
    0
  )
  await db.query("update facts set status='published',published_at=now() where event_id=$1", [eid])
  assert.equal(
    (
      await scalar('select count(*)::int n from fact_article_links where article_id=$1', [
        article.id
      ])
    ).n,
    1
  )
  await db.exec('set role authenticated')
  try {
    await assert.rejects(
      db.query('select claim_composition_generation($1,$2)', [comp, uid()]),
      /permission denied/
    )
  } finally {
    await db.exec('reset role')
  }
})

test('fresh coverage adopts an existing legacy fact without republishing or resetting its time', async () => {
  const legacyId = uid(),
    s = await source(true),
    c = await candidate(s),
    key = uid()
  await db.query(
    "insert into facts(id,content,source_url,status,published_at) values($1,$2,$3,'published','2026-11-12T09:00:00Z')",
    [legacyId, 'The previously published acquisition fact.', 'https://primary.example/deal']
  )
  const before = await scalar('select content,published_at from facts where id=$1', [legacyId])
  const eid = (
    await scalar('select record_candidate_event($1,null,$2,$3,$4,true,$5) as id', [
      c,
      key,
      JSON.stringify(event()),
      'same',
      legacyId
    ])
  ).id
  assert.deepEqual(
    await scalar('select content,published_at from facts where id=$1', [legacyId]),
    before
  )
  assert.equal((await scalar('select count(*)::int n from facts where event_id=$1', [eid])).n, 1)
  assert.equal((await scalar('select event_id from facts where id=$1', [legacyId])).event_id, eid)
})

for (const type of ['jsonb', 'text[]']) {
  test(`publication retains classification arrays with ${type} metadata columns`, async () => {
    await db.exec('begin')
    try {
      for (const column of ['business_implications', 'affected_segments']) {
        await db.exec(`alter table articles alter column ${column} type ${type} using ${type === 'jsonb' ? `to_jsonb(${column})` : "'{}'::text[]"}`)
      }
      for (const values of [
        { signal_ids: ['ai-mt'], business_implications: ['Buyer costs fall', 'Editor\'s workflow improves'], affected_segments: ['LSPs'] },
        {},
        { signal_ids: null, business_implications: null, affected_segments: null }
      ]) {
        const draft = uid()
        await db.query('insert into drafts(id,title,content) values($1,$2,$3)', [draft, 'Publish test', 'Article'])
        const body = { ...values, title: 'Publish test', slug: 'types-' + draft, content: 'Article' }
        const { id } = await scalar('select publish_editorial_draft($1,$2) as id', [draft, JSON.stringify(body)])
        const stored = await scalar('select signal_ids,business_implications,affected_segments from articles where id=$1', [id])
        assert.deepEqual(stored, Object.fromEntries(['signal_ids', 'business_implications', 'affected_segments'].map(key => [key, values[key] || []])))
        assert.equal((await scalar('select status from drafts where id=$1', [draft])).status, 'approved')
      }
    } finally {
      await db.exec('rollback')
    }
  })
}

test('metadata repair lets the previously blocked draft publish without regeneration', async () => {
  assert.equal((await scalar('select status from drafts where id=$1', [publicationUpgradeDraft])).status, 'pending')
  const body = JSON.stringify({ title: 'Blocked draft', slug: 'blocked-draft', content: 'Article', business_implications: ['Buyer impact'] })
  const { id } = await scalar('select publish_editorial_draft($1,$2) as id', [publicationUpgradeDraft, body])
  assert.deepEqual((await scalar('select business_implications from articles where id=$1', [id])).business_implications, ['Buyer impact'])
  assert.equal((await scalar('select publish_editorial_draft($1,$2) as id', [publicationUpgradeDraft, body])).id, id)
})


test('semantic suggestions keep older uncertain evidence eligible', async () => {
  const feed = await source(), first = await candidate(feed), second = await candidate(feed)
  const embedding = JSON.stringify([1, ...Array(1535).fill(0)])
  await db.query(`update source_candidates set created_at=now()-interval '90 days',
    processing_status='ready', review_reason='Uncertain event match: review before publishing',
    embedding=$1::vector where id=any($2::uuid[])`, [embedding, [first, second]])
  const edges = (await db.query('select * from candidate_group_edges()')).rows
  assert.ok(edges.some(edge => edge.source_id === first && edge.related_id === second))
  assert.ok(edges.some(edge => edge.source_id === second && edge.related_id === first))
})


test('monthly reports stay private drafts until explicit publication and retain their report period/type', async () => {
  const id = uid(), factsBefore = (await scalar('select count(*) from facts')).count
  await db.query(`insert into drafts(id,title,content,article_type,monthly_period,status)
    values($1,'October briefing','Reviewed analysis','monthly-summary','2026-10','pending')`, [id])
  assert.equal(Number((await scalar('select count(*) from articles where draft_id=$1', [id])).count), 0)
  await assert.rejects(db.query(`insert into drafts(id,title,article_type,monthly_period,status)
    values($1,'Concurrent draft','monthly-summary','2026-10','pending')`, [uid()]), /monthly_report_range_pending_draft/)
  const aid = (await scalar('select publish_editorial_draft($1,$2) as id', [id, JSON.stringify({
    title: 'Reviewed October briefing', slug: 'reviewed-october-briefing', content: 'Reviewed analysis',
    article_type: 'industry', author: 'LocReport Editorial Desk'
  })])).id
  const row = await scalar('select article_type,monthly_period,content from articles where id=$1', [aid])
  assert.equal(row.article_type, 'monthly-summary', 'report identity comes from the saved draft, not caller metadata')
  assert.equal(row.monthly_period, '2026-10')
  assert.equal(row.content, 'Reviewed analysis')
  assert.equal((await scalar('select status from drafts where id=$1', [id])).status, 'approved')
  assert.equal((await scalar('select count(*) from facts')).count, factsBefore)
  const repeated = (await scalar('select publish_editorial_draft($1,$2) as id', [id, '{}'])).id
  assert.equal(repeated, aid)
})

test('publication-first upgrade requeues held available evidence without restoring excluded sources', async () => {
  const feed = await source(true)
  const retry = await candidate(feed)
  const excluded = await candidate(feed, { allow_auto_publish: false })
  const dismissed = await candidate(feed)
  for (const id of [retry, excluded, dismissed]) {
    await db.query("update source_candidates set processing_status='ready', review_reason='Uncertain event match: review before publishing' where id=$1", [id])
  }
  await db.query("update source_candidates set status='dismissed' where id=$1", [dismissed])
  await db.exec(fs.readFileSync('supabase/migrations/20261122_retry_uncertain_fact_matches.sql', 'utf8'))
  assert.equal((await scalar('select processing_status from source_candidates where id=$1', [retry])).processing_status, 'pending')
  for (const id of [excluded, dismissed]) {
    assert.equal((await scalar('select processing_status from source_candidates where id=$1', [id])).processing_status, 'ready')
  }
})

test('distinct report ranges coexist, identical ranges conflict and publication preserves dates', async () => {
  const first = uid(), full = uid()
  await db.query(`insert into drafts(id,title,article_type,monthly_period,report_start_date,report_end_date,status)
    values($1,'Half November','monthly-summary','2026-11','2026-11-01','2026-11-15','pending'),
    ($2,'Full November','monthly-summary','2026-11','2026-11-01','2026-11-30','pending')`, [first, full])
  await assert.rejects(db.query(`insert into drafts(id,title,article_type,monthly_period,report_start_date,report_end_date,status)
    values($1,'Duplicate half','monthly-summary','2026-11','2026-11-01','2026-11-15','pending')`, [uid()]), /monthly_report_range_pending_draft/)
  await assert.rejects(db.query(`insert into drafts(id,title,article_type,monthly_period,report_start_date,report_end_date)
    values($1,'Reversed','monthly-summary','2026-11','2026-11-15','2026-11-01')`, [uid()]), /drafts_report_date_range/)
  const aid = (await scalar('select publish_editorial_draft($1,$2) as id', [first, JSON.stringify({
    title: 'November 1–15 briefing', slug: 'november-half-range-test', content: 'Reviewed analysis'
  })])).id
  const row = await scalar('select report_start_date::text,report_end_date::text,monthly_period from articles where id=$1', [aid])
  assert.deepEqual(row, { report_start_date: '2026-11-01', report_end_date: '2026-11-15', monthly_period: '2026-11' })
})

test('monthly report slug migration renames existing editions in place and can be rerun', async () => {
  const reportId = uid()
  const unrelatedId = uid()
  await db.query(`insert into articles(id,title,slug,article_type,published_at) values
    ($1,'Monthly Report — September 2026','2026/10/01/monthly-report-september-2026','monthly-summary','2026-10-01T10:00:00Z'),
    ($2,'Unrelated','monthly-report-january-2026','industry','2026-01-28T10:00:00Z')`, [reportId, unrelatedId])
  const migration = fs.readFileSync('supabase/migrations/20261128_canonical_monthly_report_slugs.sql', 'utf8')
  await db.exec(migration)
  await db.exec(migration)
  const report = (await db.query('select title,slug,published_at from articles where id=$1', [reportId])).rows[0]
  assert.equal(report.title, 'September 2026 Localization Industry Report')
  assert.equal(report.slug, 'september-2026-localization-industry-report')
  assert.equal(report.published_at.toISOString(), '2026-10-01T10:00:00.000Z')
  const unrelated = (await db.query('select title,slug from articles where id=$1', [unrelatedId])).rows[0]
  assert.deepEqual(unrelated, { title: 'Unrelated', slug: 'monthly-report-january-2026' })
})

async function publishComposition(ids) {
  const comp = uid(), request = uid()
  await db.query('select reserve_composition($1,$2,$3)', [comp, ids, uid()])
  await db.query('select claim_composition_generation($1,$2)', [comp, request])
  const { id: draft } = await scalar('select finish_composition_generation($1,$2,$3,$4,$5,$6) as id', [
    comp, request, 'Published once', 'Body', 'published-once-' + comp, []
  ])
  await db.query('select publish_editorial_draft($1,$2)', [draft, JSON.stringify({ title: 'Published once', slug: 'published-once-' + comp, content: 'Body' })])
  return comp
}

test('sources used in a published article can back further articles and keep their used history', async () => {
  const used = await candidate(await source()), fresh = await candidate(await source())
  await publishComposition([used])
  assert.equal((await scalar('select status from source_candidates where id=$1', [used])).status, 'used')
  // Reserving a used source no longer needs the manual "reuse" step.
  const second = uid()
  await db.query('select reserve_composition($1,$2,$3)', [second, [used, fresh], uid()])
  assert.equal((await scalar('select reserved_by from source_candidates where id=$1', [used])).reserved_by, second)
  // A source held by an unfinished composition is still exclusive.
  await assert.rejects(db.query('select reserve_composition($1,$2,$3)', [uid(), [used], uid()]), /unavailable/)
  // Releasing restores each source to what it was: used stays used, fresh becomes available again.
  await db.query('select replace_composition_sources($1,$2)', [second, [fresh]])
  assert.equal((await scalar('select status from source_candidates where id=$1', [used])).status, 'used')
  await db.query('select abandon_composition($1)', [second])
  assert.equal((await scalar('select status from source_candidates where id=$1', [fresh])).status, 'available')
  for (const fn of ['released_candidate_status(uuid)', 'topic_shortlist(uuid,double precision,integer)', 'abandon_composition(uuid)']) {
    for (const role of ['anon', 'authenticated', 'service_role']) {
      assert.equal((await scalar('select has_function_privilege($1,$2,$3) as allowed', [role, fn, 'EXECUTE'])).allowed, role === 'service_role', `${role} ${fn}`)
    }
  }
})

test('topic shortlists rank unjudged evidence across every non-set-aside status and honour key terms', async () => {
  const vec = (x, y) => `[${[x, y, ...Array(1534).fill(0)].join(',')}]`
  const s = await source()
  const close = await candidate(s, { title: 'Post-editing rates fall', facts: 'MTPE rates fell 20 percent' })
  const partial = await candidate(s, { title: 'Buyer survey', facts: 'Buyers adopt LLM workflows' })
  const far = await candidate(s, { title: 'Unrelated', facts: 'A conference schedule' })
  const setAside = await candidate(s, { title: 'Set aside', facts: 'MTPE rates again' })
  const used = await candidate(s, { title: 'Earlier MTPE report', facts: 'MTPE baseline from last year' })
  const rows = [[close, vec(1, 0)], [partial, vec(0.6, 0.8)], [far, vec(0, 1)], [setAside, vec(1, 0)], [used, vec(0.9, 0.1)]]
  for (const [id, embedding] of rows) await db.query(`update source_candidates set embedding=$2, processing_status='ready' where id=$1`, [id, embedding])
  await db.query(`update source_candidates set status='dismissed' where id=$1`, [setAside])
  await db.query(`update source_candidates set status='used' where id=$1`, [used])
  const topic = uid()
  await db.query(`insert into editorial_topics(id,title,brief) values($1,'MTPE rates','Are post-editing rates collapsing?')`, [topic])
  await db.query(`insert into editorial_topic_probes(topic_id,position,description,embedding) values($1,0,'An LSP reports MTPE rates',$2)`, [topic, vec(1, 0)])
  const shortlist = async (min = 0.4) => (await db.query('select candidate_id from topic_shortlist($1,$2,$3)', [topic, min, 12])).rows.map(r => r.candidate_id)
  assert.deepEqual(await shortlist(), [close, used, partial], 'ranked by similarity; set-aside and dissimilar sources excluded, used sources kept')
  await db.query(`insert into topic_matches(topic_id,candidate_id,similarity,relevance,role,judged_version) values($1,$2,1,3,'supports',1)`, [topic, close])
  assert.deepEqual(await shortlist(), [used, partial], 'a judged source is not judged again')
  await db.query(`update editorial_topics set required_terms='{mtpe}' where id=$1`, [topic])
  assert.deepEqual(await shortlist(), [used], 'key terms are matched case-insensitively against the evidence')
  await assert.rejects(db.query(`insert into topic_matches(topic_id,candidate_id,similarity,relevance,role,judged_version) values($1,$2,1,4,'supports',1)`, [topic, far]), /check/)
  await db.query('delete from editorial_topics where id=$1', [topic])
  assert.equal((await scalar('select count(*)::int n from topic_matches where topic_id=$1', [topic])).n, 0, 'deleting a topic removes its judgements, not the sources')
  assert.equal((await scalar('select count(*)::int n from source_candidates where id=$1', [close])).n, 1)
})

test('an article can start with no source, gain and lose sources, and publish on the editor\'s own evidence', async () => {
  const comp = uid(), request = uid(), added = await candidate(await source())
  await db.query('select reserve_composition($1,$2,$3)', [comp, [], uid()])
  assert.deepEqual(await scalar('select claim,counterargument,own_evidence,status from compositions where id=$1', [comp]),
    { claim: '', counterargument: '', own_evidence: '', status: 'editing' })
  await db.query('select replace_composition_sources($1,$2)', [comp, [added]])
  assert.equal((await scalar('select status from source_candidates where id=$1', [added])).status, 'reserved')
  await db.query('select replace_composition_sources($1,$2)', [comp, []])
  assert.equal((await scalar('select status from source_candidates where id=$1', [added])).status, 'available')
  await db.query('select claim_composition_generation($1,$2)', [comp, request])
  const { id: draft } = await scalar('select finish_composition_generation($1,$2,$3,$4,$5,$6) as id', [comp, request, 'Own claim', 'Body', 'own-claim-' + comp, []])
  // Saving again without changing sources keeps the finished draft publishable.
  await db.query('select replace_composition_sources($1,$2)', [comp, []])
  assert.equal((await scalar('select status from compositions where id=$1', [comp])).status, 'ready')
  await db.query('select publish_editorial_draft($1,$2)', [draft, JSON.stringify({ title: 'Own claim', slug: 'own-claim-' + comp, content: 'Body' })])
  assert.equal((await scalar('select status from compositions where id=$1', [comp])).status, 'published')
})
