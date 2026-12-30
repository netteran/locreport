# LocReport — AI Development Guide

> **For AI engines only.** This file is the authoritative structural reference for AI agents working on this codebase. It is blocked from web crawlers via `robots.txt`. Start here before reading any source file.

---

## What This Is

**LocReport** is a Next.js 15 (App Router) content intelligence platform for the language services industry. It ingests RSS feeds three times each workday, uses OpenAI to generate draft articles, routes them through an admin approval workflow, and publishes them with impact scoring and signal tagging.

**Live domain:** `https://locreport.com`
**Repository:** `netteran/locreport`
**Deployment:** Vercel (auto-deploy from main)

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 15.3.3, App Router, TypeScript 5 strict |
| Styling | TailwindCSS 4 + PostCSS, custom CSS vars (`assets/css/style.css`) |
| Database | Supabase (PostgreSQL + pgvector) — SSR + browser clients |
| AI | OpenAI GPT-4o/4o-mini (content generation, classification) + text-embedding-3-small (semantic search). Google Gemini (`@google/genai`) for podcast sources only |
| Charts | Recharts 3 (Intelligence dashboard, LocStock + LLM pricing visualizations) |
| Market data | Yahoo Finance 2 (LocStock tickers) |
| Email | Resend (contact form + digest subscriptions with double opt-in) |
| Analytics | Google Analytics 4 (G-1KQKEEP1PL) |
| Deployment | Vercel (no cron jobs — every scheduled task runs from GitHub Actions and calls a `CRON_SECRET`-authenticated route; see Scheduled Jobs) |

---

## Repository Layout

```
app/
  (public)/              — All public-facing pages (see Route Map below), including admin and login
  (public)/login/        — Supabase email/password login. Lives under (public), not a separate
                           (auth) group, so it renders inside the normal Nav + footer chrome like
                           every other page (including /admin/*)
  api/                   — API routes (REST handlers + admin utilities)
  layout.tsx             — Root layout: global metadata, GA4 scripts, next/font, pre-paint theme script
  globals.css            — Tailwind imports

components/
  ui/                    — Primitive UI components (Button, Card, Input, Badge, Textarea, Label)
  Nav.tsx                — Site header with dropdown nav + search + theme toggle. ≤640px: logo · search ·
                           theme · hamburger (rightmost, via CSS order — DOM keeps toggle before its menu);
                           the menu is a compact right-aligned dropdown card styled like the Admin menu
                           (plain text rows, section children indented, hairlines between groups, current
                           page highlighted; Esc/outside tap/route change close it, body scroll locked;
                           last row "Get The Weekly" opens DigestPopup)
  DigestPopup.tsx        — The site's ONLY digest signup. Modal rendered once from
                           (public)/layout.tsx; auto-opens once per visitor, reopenable forever
                           from the footer trigger or the bottom-left launcher it keeps docked
                           (closing shrinks the modal into it). See Digest Signup below
  DigestPopupTrigger.tsx — Footer button that reopens DigestPopup via a window event
  SignalSparkline.tsx    — Tiny weekly-volume area chart (signals index/detail + MomentumStrip; Recharts, client)
  MomentumStrip.tsx      — Homepage strip: 4 signals by coverage momentum + sparklines
  BackfillEmbeddingsButton.tsx — Admin one-click embeddings backfill loop
  ArticleCard.tsx        — Article preview row; currently unrendered (the homepage inlines its own rows)
  ArticleEditor.tsx      — Markdown editor (admin only)
  ImageDropzone.tsx      — Drag/drop/paste lead-image field (admin); uploads to Supabase Storage
  ImageLibrary.tsx       — "Choose from library" thumbnail picker under ImageDropzone + duplicate-upload check
  DraftCard.tsx          — Draft management card
  ShareButton.tsx        — Social share button on article pages
  ReadingProgress.tsx    — Scroll progress indicator
  BackToTop.tsx          — Scroll-to-top button (rendered in (public)/layout.tsx)
  CoffeeWidget.tsx       — Buy Me a Coffee button, bottom-right under BackToTop (see No advertising below)
  IngestButton.tsx       — Manual RSS ingest trigger button (admin)
  SourceForm.tsx         — Compact add-source form (feed or podcast), behind the "+ Add" button on /admin/sources
  PodcastEpisodes.tsx    — Episodes panel under a podcast row on /admin/sources: list + confirm-to-generate-draft (admin)
  RunFeedButton.tsx      — Manual trigger for /api/scraped-sources/run (one source or all active; admin)
  ScrapedFeedForm.tsx    — Form for adding a generated feed (name, type, URL, ingest keywords, JSON config)

lib/
  supabase/server.ts     — SSR Supabase client (use in Server Components/API routes)
  supabase/client.ts     — Browser Supabase client (use in Client Components)
  types.ts               — Core TypeScript types: Article, Draft, RssSource
  signals.ts             — 13 hardcoded industry signals + SIGNAL_MAP (id → signal)
  openai.ts              — OpenAI client singleton (GPT-4o-mini)
  gemini.ts              — Google Gemini client singleton (GEMINI_API_KEY) — podcast sources only
  embeddings.ts          — EMBEDDING_MODEL constant + embedText/embedAndStoreArticle (text-embedding-3-small)
  intelligence.ts        — Signal time-series bucketing + coverage-momentum computation for dashboard charts
  facts.ts               — Fact types/labels + parseHeadlineFact(): pulls the one headline fact out of a
                           distillation, tolerating numbered/bullet/bare-prose formatting drift
  factFlow.ts            — ensureArticleFact(): the one-fact-per-article guarantee every publish path calls.
                           See Fact Flow below
  podcast.ts             — Podcast sources (manual-only): episode listing, Gemini notes (from the YouTube video,
                           audio or a pasted transcript) + write-up, link allow-listing. See Podcasts below
  podcastConfig.ts       — PodcastConfig type, validation and the Signal Room template (client-safe)
  podcastRun.ts          — The two podcast steps (notes draft, write-up) shared by the manual routes and
                           autoStep(), the one-unit-at-a-time runner behind /api/podcasts/auto
  publish.ts             — approveDraft(): draft → article, the one place that logic lives. Called by the
                           manual approve branch of /api/drafts/[id] and by /api/ingest for sources with
                           rss_sources.auto_publish. See Auto-Publish below
  reports.ts             — ANNUAL_REPORTS (the static annual report pages) + reportImageKey(): annual-report
                           lead images live in `settings` as `report_image:<slug>` → JSON {url, alt} (client-safe)
  reportImage.ts         — getReportImage(slug): server-side reader for that setting; degrades to null
  topics.ts              — Topic definitions (signals + keywords) shared by /articles filters and badges
  email/
    templates.ts         — Inline-styled HTML email builders (confirm + digest)
    digest.ts            — Pure issue composition: composeIssue() builds the ONE issue every
                           subscriber gets (top story, Company of the week, all-13-signal
                           movement vs a 4-week baseline, Fact Flow, LocStock brief, new directory companies, every
                           other article); summarizeMarket() decides if the market moved enough
    issue.ts             — buildIssue(): the DB fetches behind composeIssue(), shared by
                           /api/digest/send and /api/digest/preview
    period.ts            — currentPeriod() + fetchPeriodArticles(): the rolling 7-day window and its
                           article query, shared by /api/digest/send and /api/digest/preview so the
                           two can't disagree on what "the current issue" contains
    send.ts              — Resend client helper, SITE_URL, digest from-address
  prompts.ts             — LLM system prompts (also editable in DB settings table) + todayLine(): real
                           current-date line injected at call time on every extractor/Fact Flow call,
                           so recency judgments use the actual date, not training-data instinct
  classify.ts            — Article classification logic (impact, signals, segments, implications)
  rss.ts                 — RSS parsing, HTML-to-text, Google News redirect resolution
  feedGenerator.ts       — Feed generator: scrapes an HTML listing page (cheerio + CSS selectors) or
                           re-filters an existing feed by keyword, for scraped_sources rows; builds the
                           RSS XML served at /api/feeds/[name]. Replaces the external
                           aparasion/rss-generator for all but one feed — see scraped_sources
  scrapedSourceConfig.ts — camelCase JSON (config.json-shaped) ↔ scraped_sources column mapping, shared by
                           ScrapedFeedForm and the /admin/scraped-feeds inline editor
  feedUrl.ts             — feedUrl(name) → the canonical https://locreport.com/api/feeds/<name>. Shared by the
                           generator's atom:link and the admin "Add to Sources" button so they cannot disagree
  companyLinks.ts        — linkifyCompanyMentions(): at write time (approveDraft, ingest, rerun, direct, /api/articles,
                           podcasts) links the first case-sensitive whole-word mention of each directory company in an
                           article body to /directory/<slug>. Articles published before 2026-07-13 predate it
  companyArticles.ts     — getCompanyArticles(): the reverse direction, for the profile page. Same case-sensitive
                           whole-word rule, split into `coverage` (name in title/excerpt) and `mentions` (body only).
                           Monthly reports excluded. Degrades to empty lists on error
  slugify.ts             — URL-safe slug generation
  storage.ts             — Supabase Storage constants for article images (bucket name, size/MIME limits, object key builder)
  articleHtml.ts         — enhanceArticleHtml(): wraps rendered tables in a scroll box (.post-table) and marks box-drawing
                           code blocks as diagrams (.post-diagram, shrink-to-fit on phones). Used by PublicArticle and the draft preview
  utils.ts               — articleHref(), extractTeaser(), cn() (Tailwind merge), escapeXml() (shared by every RSS-emitting route)
  revalidate.ts          — revalidateArticleSurfaces()/revalidateFactSurfaces(): on-demand cache
                           invalidation every article/fact write path calls, so a publish appears at once
                           instead of waiting out the page's ISR window. See ISR Revalidation below
  data/
    directory.ts         — 31 localization tech vendors (hardcoded) + DIRECTORY_RENAMES: old/new-name pairs of the same
                           company (Acrolinx → Markup AI). Both profiles stay up and each shows a note linking the
                           other. A map, not a DirectoryEntry field, because a `directory` row replaces its static entry
    locstock.ts          — LocStock company list (ticker → symbol/name/category); used by /locstock
                           and The Weekly's market brief
    llm-pricing.ts       — LLM provider pricing (22 models tracked across 9 providers incl. OpenAI, Anthropic, Google, Meta, DeepSeek, Moonshot AI/Kimi, xAI, Alibaba/Qwen, Mistral); static values are the seed/fallback, overlaid at render time with live data from `llm_pricing_quotes`/`llm_pricing_history` (see `/api/llm-pricing`)

assets/
  css/style.css          — Design system: indigo-blue palette, Space Grotesk + Inter fonts
  data/market_quotes.json — Cached ticker prices for LocStock (updated by /api/market-quotes)

public/
  favicon.ico, icon.png  — Favicons
  logolight.png          — Logo for light mode
  logodark.png           — Logo for dark mode
  og-image.jpg           — OG image (1200×630)

vercel.json              — Build config + 301 redirects. No `crons` key: scheduling lives in GitHub Actions
```

---

## Route Map

### Public Routes (`app/(public)/`)

| Path | File | Notes |
|---|---|---|
| `/` | `page.tsx` | Filter tabs → rotating lead stories beside a Fact Flow panel → scrolling sources ticker → "More stories" grid (via `components/ContentFeed.tsx`) → The Weekly signup → Monthly Report + Tools. Styled by `app/(public)/homepage.css` on the reader palette in `public-theme.css` — see Design System below. |
| `/articles` | `articles/page.tsx` | All articles — server-side filters + pagination via URL params (`topic`, `impact`, `category`, `from`, `to`, `sort`, `page`) |
| `/articles/[slug]` | `articles/[...slug]/page.tsx` | Article detail, 7-day ISR revalidation (see ISR write budget) |
| `/intelligence` | `intelligence/page.tsx` | Signals dashboard + stats |
| `/intelligence/signals` | `intelligence/signals/page.tsx` | All 13 active signals |
| `/intelligence/signals/[id]` | `intelligence/signals/[id]/page.tsx` | Signal detail + linked articles |
| `/intelligence/high-impact` | `intelligence/high-impact/page.tsx` | Articles with impact score ≥ 4 |
| `/reports` | `reports/page.tsx` | Reports hub (annual + monthly) |
| `/reports/2026-annual-global-market-report` | `reports/2026-annual.../page.tsx` | Hardcoded static annual report |
| `/reports/monthly` | `reports/monthly/page.tsx` | Dynamic monthly reports from DB |
| `/locstock` | `locstock/page.tsx` | Market index + Recharts |
| `/llm-pricing` | `llm-pricing/page.tsx` | Interactive LLM pricing simulator + history chart |
| `/directory` | `directory/page.tsx` | Two **featured places** on top, then search (plus category and sort selects) and every other company. The featured companies are ticked with **Feature on top** on `/admin/directory` (two at most) and stored as slugs in `settings` under `directory_featured` (`lib/directoryFeatured.ts`, `lib/directoryFeaturedStore.ts`); an empty place shows a placeholder card. A featured company is left out of the plain listing but still found by search and category. Styles: `directory/directory.css`. The page passes only card fields to the client, so the cached page stays small. No Clearbit logos: that API was shut down in Dec 2025, so a company without `logo_url` shows its initial |
| `/directory/[slug]` | `directory/[slug]/page.tsx` | Company profile (static array merged with the `directory` table), 1h ISR. Ends with **"<Company> in the news"** (every article naming it in title/excerpt) and **"Also mentioned in"** (body-only mentions, first 10 + a `/search` link) via `lib/companyArticles.ts` — the hub half of the article ↔ company link pair |
| `/fact-flow` | `fact-flow/page.tsx` | Day-grouped stream of published facts — one per article. Shows only facts with an `article_id`. Styled as a calm timeline (2026-11-26, owner's call): 720px column on plain paper, sticky UTC day headings, clock time per entry (relative only within 24 h), a gold dot per fact on a hairline rule, hover-only `#` permalink. Gold is spent only on the dots, the live dot and the `:target` flash (`fact-flow.css`) |
| `/fact-flow/feed.xml` | `fact-flow/feed.xml/route.ts` | Fact Flow RSS (latest 100 linked facts) |
| `/search` | `search/page.tsx` | Hybrid semantic + full-text search (`?q=...`), RRF-ranked via `hybrid_search_articles` RPC with keyword/ilike fallbacks |
| `/subscribe/confirm` | `subscribe/confirm/page.tsx` | Double-opt-in confirmation (`?token=`), noindex |
| `/subscribe/manage` | `subscribe/manage/page.tsx` | Tokenized subscription status: unsubscribe (always behind a confirmation; `?confirm=unsubscribe` opens straight on it), or re-subscribe an unsubscribed address, plus a "Got an idea to cover? We’d appreciate your suggestions!" button that opens `/contact?subject=Suggestion for The Weekly` (the contact page prefills its subject from `?subject=`). No preferences. noindex |
| `/subscribe/unsubscribed` | `subscribe/unsubscribed/page.tsx` | Post-unsubscribe confirmation, noindex |
| `/feed.xml` | `feed.xml/route.ts` | Articles RSS feed (latest 50) |
| `/about` | `about/page.tsx` | About page |
| `/contact` | `contact/page.tsx` | Contact form (uses Resend) |
| `/privacy` | `privacy/page.tsx` | Privacy policy |
| `/terms` | `terms/page.tsx` | Terms of service |
| `/login` | `login/page.tsx` | Supabase email/password sign-in — the only way into `/admin`. Blocked from crawlers via `robots.ts`, no in-page noindex meta |

> Note: `/language-science` no longer exists as a route — it redirects to `/articles` via vercel.json.

### Client Components (co-located with pages)

Several tools and other sections use co-located client components:
- `locstock/LocStockClient.tsx` + `LocStockChart.tsx`
- `llm-pricing/PricingClient.tsx` + `PricingHistoryChart.tsx`
- `directory/DirectoryClient.tsx` + `CompanyLogo.tsx`
- `search/SearchRefine.tsx`

### Admin Routes (`app/(public)/admin/`) — Auth-gated

| Path | Purpose |
|---|---|
| `/admin` | Dashboard: **Waiting for you**, the three ways to start an article, then a compact action list (`.admin-actions` in `style.css`). Each row is title + controls; the long description collapses behind the title toggle, while confirmation panels and result messages always render inline. Actions: ingest, embeddings backfill, monthly report, digest send (weekly, with a recipient dropdown — All subscribers or one address — a **View sample** button opening `/api/digest/preview` and a **Past sends →** link to `/admin/digest-history`), Fact Flow backfill (one slug, or **Backfill all** to walk every article still missing its fact), market quotes, LLM pricing. Below them, **Fresh to share** (`app/(public)/admin/FreshToShare.tsx`, 2026-12-10): four columns (Facts, Briefs, Analysis, Reports) of the latest 6 published items, each with the compact X / LinkedIn share pills. The old grid of area link cards was removed (the admin nav already links every area) |
| `/admin/articles` | Article list management. Checkbox per row + select-all for bulk delete; every delete (single or bulk, and `DELETE /api/articles/[id]`) goes through `lib/deleteArticles.ts`, which deletes the articles' Fact Flow facts with them |
| `/admin/articles/[id]` | Edit individual article |
| `/admin/reports` | Report lead images. Annual reports (static pages, no `articles` row) get an inline `ImageDropzone` + alt text saved via `/api/reports/image`; monthly reports are listed with their current thumbnail and an **Add/Change image** link to `/admin/articles/[id]` |
| `/admin/drafts` | Draft review queue (pending/approved/rejected) |
| `/admin/drafts/[id]` | Edit/approve/reject individual draft |
| `/admin/claims` | Compose from claim: start an article from your own claim, articles in progress, My topics |
| `/admin/compose` | Compose from material: paste text → check extracted facts → draft |
| `/admin/prompts` | Edit LLM system prompts stored in DB |
| `/admin/sources` | One compact, filterable table of every source (feeds + podcasts, active + disabled). Columns: **Batch** (active feeds grouped by 3 in creation order; podcasts/disabled show —), source (name · URL on one line), type, **Fetch** (last ingest fetch health — see `rss_sources`), keywords (podcasts: baseline date), drafts in 30 d, **Auto** checkbox, and xs action buttons (Ingest, Episodes for podcasts, Edit, Enable/Disable, ×). Filters: text, type, status (default Active), auto, batch — picking a batch shows an **Ingest batch N** button. Every column header sorts on click (ascending → descending → back to creation order; empty values sink). **Disable** sets `active=false` — kept, skipped by ingest, re-enable any time; **× Delete** removes the row, and `drafts.source_feed_id` is `ON DELETE SET NULL`, so its drafts/articles survive but lose the source link (30d count, podcast-style Re-run on pending podcast drafts, and the `LocReport Industry Desk` author that `approveDraft` gives sourced drafts). Edit and a podcast's Episodes open as a panel row under the source. The add form sits on top behind **+ Add**. See Auto-Publish and Podcasts below |
| `/admin/scraped-feeds` | Feed generator: generated **feeds** (HTML selectors or keyword-refiltered feeds) published at `/api/feeds/[name]`. Deliberately says "feeds", never "sources", so it is not confused with `/admin/sources` — the old `/admin/scraped-sources` path 301s here via `vercel.json`. Per-feed and run-all triggers, inline JSON config editor, an **Add to Sources** button per feed, and a badge showing whether ingest can see it (`in Sources` / `not in Sources` / `0 items`) |
| `/admin/direct` | Add finished article: saved as written, opens as a draft |
| `/admin/digest-history` | Read-only archive of every past Weekly send, grouped by issue (period) and newest first. Each row is one subscriber's copy (identical content since 2026-09-25, when per-subscriber preferences were removed) — subject, article count, and a **View** link that opens the exact stored HTML in a new tab via `/api/digest/history/[id]`. Rows from before the `subject`/`html` snapshot columns existed (`supabase/migrations/20260917_digest_sends_html.sql`) show with no View link rather than a reconstructed guess |
| `/admin/fact-flow` | Direct management of every `facts` row (`FactFlowAdmin.tsx`; 100 per page with **Load more**, badge totals counted by the database via `GET /api/facts?status=`): edit content inline, link/unlink to an article by slug, delete, or add a hand-written fact. The pending list has **Reject all pending** (with a confirm step; keeps `review_reason`, deletes nothing). **The link/add actions do not check whether the target article already has a fact** — using them on an article that already has one creates a second, both now public. This surface predates the one-fact-per-article guarantee and was never updated to respect it; be careful with it (see the duplicate-facts note under Fact Flow) |

**Data collection and Articles creation (2026-12-30, owner's call).** Two admin tabs, defined in `lib/adminNav.ts`,
because collected sources feed facts as well as articles. **Data collection**: Sources, Generated feeds, Evidence pool,
Duplicate events (`/admin/candidates?tab=events`). **Articles creation**: Compose from claim (`/admin/claims`: articles in
progress + My topics), Compose from material (`/admin/compose`), Add finished article (`/admin/direct`), Drafts, Published
articles. The claim editor stays at `/admin/candidates/compositions/[id]`; the old `?tab=topics|compositions` addresses
redirect in `next.config.ts`. Both writing forms save a draft and open it: title, slug, publisher, image, impact and
preview belong to the draft page, so don't add them to the forms again. Compose from material also stores the checked
facts (`drafts.extracted_facts`) and the outlet (`source_name`). The dashboard opens with **Waiting for you**
(`WaitingForYou.tsx`), which shows only non-zero counts.

### API Routes (`app/api/`)

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/ingest` | GET/POST | RSS fetch → draft creation |
| `/api/ingest/github` | GET/POST | Admin-only. POST starts `ingest.yml` on GitHub Actions via `workflow_dispatch` (`{source_ids?}` → the workflow's `sources` input); each dispatch carries a random `request_id` that `ingest.yml` puts in the run title (`run-name`); GET `?request_id=`/`?run_id=` reports that run's status. Answers **501 `{fallback:true}`** when `GITHUB_WORKFLOW_TOKEN` is unset, and the Ingest buttons then run in the browser as before. See Manual ingest on GitHub below |
| `/api/market-quotes` | GET/POST | POST: fetch ticker prices + history from Yahoo Finance, upsert to `market_quotes` table (admin session or CRON_SECRET). GET: read cached quotes |
| `/api/llm-pricing` | GET/POST | POST: fetch current per-token pricing from OpenRouter, upsert to `llm_pricing_quotes`/`llm_pricing_history` (admin session or CRON_SECRET). GET: read cached pricing + history |
| `/api/monthly-report` | POST | Generate monthly synthesis via OpenAI |
| `/api/drafts` | GET/POST | List/create drafts |
| `/api/drafts/[id]` | GET/PATCH/DELETE | Draft CRUD |
| `/api/drafts/[id]/rerun` | POST | Re-run Stage 2 only — reuses `drafts.extracted_facts` so the facts can't drift. Optional JSON body `{ instruction }` (≤2000 chars) is injected as a second system message that may reshape angle/structure/emphasis/length but not the facts. Responds with the updated draft plus `facts_reused` |
| `/api/articles` | GET/POST | List/create articles |
| `/api/articles/[id]` | GET/PATCH/DELETE | Article CRUD |
| `/api/reports/image` | POST | Admin-only: set (`{slug, image_url, image_alt}`) or clear (empty `image_url`) an annual report's lead image in `settings`, then revalidates the report page and `/reports` |
| `/api/compose` | POST | Publish manually-composed article |
| `/api/contact` | POST | Contact form → Resend email |
| `/api/me` | GET | Current user + admin status |
| `/api/settings` | GET/POST | App settings (prompts, admin prefs) |
| `/api/sources` | GET/POST | RSS source management |
| `/api/sources/[id]` | PATCH/DELETE | Single RSS source |
| `/api/scraped-sources` | GET/POST | Feed-generator scrape source management |
| `/api/scraped-sources/[id]` | GET/PATCH/DELETE | Single scrape source CRUD |
| `/api/scraped-sources/[id]/link` | POST | Admin-only: promotes a generated feed into an `rss_sources` row so ingest reads it, copying the feed's `keywords` across. Builds the URL server-side from `SITE_URL` (ingest fetches it from a serverless function, so a `window.location` origin would break outside production) and is idempotent — a second call returns the existing row with `already_linked: true` |
| `/api/scraped-sources/run` | GET/POST | Regenerates every active scrape source (or one, via `?id=`) and stores the resulting XML on the row (admin session or CRON_SECRET). Called by `ingest.yml` immediately before each ingest run, and by the `/admin/scraped-feeds` run buttons. Always answers 200 — per-source failures are reported in the body (`failed`, `results[]`), so one broken scrape never blocks ingest |
| `/api/feeds/[name]` | GET | Public: serves one scrape source's most recently generated RSS XML — this is the URL an `rss_sources` row points at |
| `/api/podcasts/[id]/episodes` | GET | Admin-only: lists a podcast source's episodes (feed read only, no tokens) with any existing draft/article |
| `/api/podcasts/[id]/ingest` | POST | Step 1 of 2. Admin session only — **never CRON_SECRET**. Gemini goes through one episode (`{episode_id, transcript?, youtube_url?, force?}`) and the notes are saved on a new **pending** draft (placeholder body); see Podcasts below |
| `/api/podcasts/[id]/write` | POST | Step 2 of 2. Admin session only. Writes the article into that draft from its stored notes (`{draft_id}`) — text-only, never re-sends the episode |
| `/api/podcasts/auto` | POST/GET | One unit of automatic podcast work per call (write up a notes-only draft and publish it if Auto, or take one new post-baseline episode through step 1); repeat until `{action:'idle'}`. CRON_SECRET → every active podcast with `auto_publish`; admin `?id=` → that source (the row's Ingest button) |
| `/api/compositions` | GET/POST | Admin-only. GET lists the editor's claim-first articles; POST starts one |
| `/api/topics` | GET/POST | Admin-only editor topics (**My topics**). GET: topics with matches + readiness; `?summary=1` → `{ready}` for the nav badge. POST: create, describe the evidence it needs, match the existing pool. See Editor Topics below |
| `/api/topics/[id]` | PATCH/DELETE | Admin-only. PATCH `{action}`: `update`, `status`, `decision` (accept/reject a match), `match` (find more now), `composition` (link the composition started from it) |
| `/api/stats` | GET | Dashboard stats: article/draft/source counts |
| `/api/seen-urls` | GET | Legacy Jekyll URLs (deduplication) |
| `/api/direct` | POST | Direct article submission |
| `/api/admin/backfill-authors` | POST | Admin utility: backfill article authors |
| `/api/admin/featured-companies` | GET/POST | Admin-only: which companies are featured on top of `/directory`. POST `{slug, featured}` ticks or unticks one; 409 when both places are taken |
| `/api/admin/reclassify` | POST | Admin utility: reclassify articles via LLM |
| `/api/facts` | GET/POST/PATCH | Admin. PATCH `{action:'reject_pending', through}`: reject every pending fact created up to `through`, the newest one the editor saw. GET: one page of facts (`?status=`, cursor `after` + `after_id`) plus real totals per status. POST: add a fact by hand, optionally linked to an article by slug |
| `/api/facts/[id]` | PATCH/DELETE | Edit a fact's text or article link; delete it |
| `/api/admin/backfill-facts` | POST | Gives articles their missing Fact Flow fact. `{slug}`/`{article_id}` does one; `{all:true, limit}` walks the next batch with no fact (newest first, monthly reports excluded) and returns `{created, skipped, processed, remaining}`. Never overwrites an article that already has one, and dates each fact to its article's `published_at` so a backfill slots into the stream in order instead of burying it |
| `/api/tweet-facts` | POST | Posts untweeted published facts to X (CRON_SECRET only). **Dormant — nothing calls it; see Fact Flow** |
| `/api/admin/backfill-embeddings` | POST | Embed articles with null embedding, batched; returns `{embedded, remaining}` (admin session or CRON_SECRET) |
| `/api/uploads/article-image` | GET/POST | Admin-only. POST validates type/size, ensures the `images` storage bucket exists, returns a signed upload URL + public URL (the bytes never pass through the route). GET lists every image in the bucket (root + `articles/<yyyy>/<mm>/`, walked recursively), newest first, each with its public URL, size and `usedBy` (articles whose `image_url` points at it) — the image library picker |
| `/api/subscribe` | POST | Digest signup → pending subscriber + Resend confirm email (double opt-in) |
| `/api/subscribe/preferences` | POST | Token-authenticated `{unsubscribe:true}` or `{resubscribe:true}` (the latter refused for never-confirmed `pending` rows). No preference fields any more |
| `/api/subscribe/unsubscribe` | GET/POST | GET (the Unsubscribe link in every issue, old ones included) no longer unsubscribes: it redirects to `/subscribe/manage?token=…&confirm=unsubscribe`, which opens on a **Yes, unsubscribe / Keep my subscription** confirmation — so a stray click or a mail scanner prefetching links can't end a subscription. POST stays immediate: it is the RFC 8058 `List-Unsubscribe=One-Click` target for the mail client's own button, and the spec requires no further step |
| `/api/digest/send` | POST | Compose + send the weekly issue — identical for every subscriber apart from the tokenized links. The footer carries one link, **Manage subscription** (`/subscribe/manage?token=…`, where unsubscribing lives); the `List-Unsubscribe` header still points at the one-click API route — via Resend batch (CRON_SECRET or admin). Always a 7-day period — there is no frequency parameter. `?dry=1` resolves the recipient list without emailing or recording a send — powers the admin dashboard's preview-then-confirm button. `?to=<subscriber id>` (admin only) sends to that one active subscriber — see "Sending to one subscriber" under `subscribers`. On a real send, each subscriber's exact `subject`/`html` is snapshotted onto its `digest_sends` row |
| `/api/digest/recipients` | GET | Admin-only: active subscribers (`id`, `email`) for the recipient dropdown on the `/admin` send row |
| `/api/digest/preview` | GET | Admin-only: renders the current period's issue exactly as subscribers get it, as `text/html`, for the dashboard's **View sample** button. Never sends mail or writes to the DB — `buildIssue` + `digestEmail` |
| `/api/digest/history/[id]` | GET | Admin-only: re-serves one past send's exact stored `html` as `text/html`, for the **View** link on `/admin/digest-history`. 404s if the row predates the snapshot columns |

---

## Database Schema (Supabase)

### `articles`
```
id uuid PK
title text
slug text UNIQUE
excerpt text
content text (markdown)
article_type 'industry' | 'theory' | 'monthly-summary'
author text
publisher text
source_url text
image_url text                 — optional lead image (hero on the article, thumbnail in listings)
image_alt text                 — optional alt text; falls back to the title
signal_ids text[]
signal_stance text
signal_confidence text
impact_score int (1–5)
time_horizon 'now' | '6months' | 'long-term'
affected_segments text[]
business_implications jsonb (JSON string array; some older installations use text[])
tags text[]
published_at timestamptz
updated_at timestamptz
draft_id uuid FK → drafts.id
embedding vector(1536)         — pgvector, HNSW-indexed; set on publish, backfillable
noindex boolean                — default false. true = page sends robots noindex,follow and is left out of the
                                 sitemap, but stays published (migration 20261202_article_noindex.sql). Toggle in
                                 /admin/articles/[id]; bulk review queries live in docs/seo-cleanup.sql
fts tsvector (generated)       — weighted full-text column (title A, excerpt B, content C), GIN-indexed
```

RPCs (in `supabase/migrations/20260708_pgvector_search.sql`): `hybrid_search_articles(query_text, query_embedding, match_count)` — Reciprocal Rank Fusion of vector + full-text rankings; `keyword_search_articles(query_text, match_count)` — full-text fallback; `match_articles(query_embedding, match_count, exclude_id)` — nearest neighbors for related reading.

### `drafts`
```
id uuid PK
title text
slug text
content text
source_url text
source_feed_id uuid FK → rss_sources.id
source_published_at timestamptz
image_url text             — optional lead image, carried onto the article on approval
image_alt text
status 'pending' | 'approved' | 'rejected' | 'rerunning' | 'rerun'
extracted_facts text       — raw Stage 1 fact sheet the draft was written from; re-runs reuse it verbatim
excerpt text               — optional summary (deck + meta description) used on approval; empty falls back to the
                             opening sentences (migration 20261209_draft_excerpt.sql). Editable as Summary on /admin/drafts/[id]
source_name text           — the outlet to credit when it is not the feed itself (Google News items); see below
created_at timestamptz
updated_at timestamptz
```

`extracted_facts` is set by ingest and reused by `/api/drafts/[id]/rerun`, so a re-run only re-profiles the
Stage 2 prose and never re-derives the facts. Null on drafts created before the column, or created outside
ingest (`/api/drafts` POST, `/admin/direct`) — the first re-run of such a draft extracts once and pins the
result, so every later re-run of it profiles the same facts.

### `facts`
```
id uuid PK
content text                   — the published sentence
category text                  — 'news' for everything the pipeline writes
source_url / source_name text
draft_id uuid FK → drafts.id   — set while the fact waits on an unapproved draft
article_id uuid FK → articles.id — set on approval; NULL means not public
tweeted_at timestamptz / tweet_id text — written only by /api/tweet-facts (dormant)
created_at timestamptz
```
Public read via RLS (`facts_public_read`); writes are service-role only. **`article_id` is what
publishes a fact** — and deleting the article deletes its fact (`ON DELETE CASCADE` since
migration `20261008_facts_article_cascade.sql`; it was `SET NULL`, which left orphans) — `/fact-flow`, its RSS feed and the homepage rail all filter on
`article_id is not null`, so a fact parked on a draft is invisible until that draft is approved.

### `rss_sources`
```
id uuid PK
url text
name text
active boolean
keywords text[]        — ingest-time relevance filter; empty = no filter (Google News sources rely on this,
                          not on Google's own query matching — see Google News keyword filtering below)
auto_publish boolean    — true skips /admin/drafts entirely; see Auto-Publish below. For kind='podcast' it also turns on
                          automatic generation of new episodes on the scheduled runs (see Podcasts)
kind text               — 'feed' (default) | 'podcast'. /api/ingest skips 'podcast' rows; see Podcasts below
podcast_config jsonb    — kind='podcast' only: show name, platform links, people + LinkedIn URLs, Gemini model id
last_fetch_at / last_fetch_error / last_fetch_items / last_fetch_newest_at
                        — written by /api/ingest on every run (migration 20260928); cleared by PATCH when the url changes
created_at timestamptz
```

**Dead feeds used to be invisible.** `fetchFeed` returns `[]` on any HTTP or parse error, so a broken
URL looked exactly like a quiet feed. `ATA Industry News` sat active from June to September 2026 with zero
drafts because its `/news/industry-news/feed/` path had stopped serving the section (articles had moved to
`/industry-news/…`). Ingest now calls `fetchFeedResult` and records the outcome on the row, and the
**Fetch** column on `/admin/sources` shows `error` (red), `empty` (amber — normal for a narrow Google News
query, suspect for a blog), or the age of the newest item (amber past 90 days — the feed parses but has
probably been abandoned). A header link counts active sources in error.

What the first run (2026-09-28) turned up, and what the errors mean:
- `HTTP 403` — bot protection refusing Vercel's servers (ATA, MultiLingual, thebigword). Not a URL problem:
  ATA's old and new URLs are both refused. A different URL on the same site won't help.
- WordPress **comments feeds**: `/<page>/feed/` on a WordPress *page* (not a category) is that page's
  comments feed — valid RSS with 0 items forever. `fetchFeedResult` now reports it as an error naming the
  fix (the site's `/feed/` or a `/category/<name>/feed/`).
- Malformed XML (Nimdzi: a bare HTML attribute in an item) — the strict parser rejects the whole feed, so
  `parseFeedXml` retries with a lenient parser before giving up.

**Google News sources need `keywords` populated, unlike ordinary feeds.** The ~17 `rss_sources` rows
named `Google News – *` point at `news.google.com/rss/search` queries built as `(topic OR terms) (business
OR qualifier)`. Google's own search does not reliably enforce that as a strict boolean AND — it has
surfaced items matching only the generic qualifier half (e.g. "acquisition", "startup funding") with zero
connection to language services (confirmed 2026-09-21: an M&A-feed draft about a fintech acquisition, a
Startups-feed draft about an Indian NBFC funding round). Every Google News source now carries `keywords`
set to its query's topic-specific terms — never the generic qualifier words — so `/api/ingest`'s existing
keyword filter (`matchesKeywords` in `app/api/ingest/route.ts`, checked against fetched title + full
article text) re-verifies relevance regardless of how loosely Google matched. Keep this populated on any
new Google News source; an empty `keywords` array on one of these is a live bug, not a neutral default.

**Google News sources are never the cited source.** A `Google News – *` name is our label for a search
query, not a publisher — articles used to say "As Google News – Platforms notes…" and 173 facts carried it as
`source_name`. Each Google News item names its real outlet in `<source>` (and as a " - Outlet" title
suffix); `lib/rss.ts` lifts it into `RssItem.sourceName` and strips the suffix from the title, ingest pins it
on `drafts.source_name` (migration `20261006_drafts_source_name.sql`), and every path that credits a source
— Stage 2, re-run, `approveDraft`'s fact, the facts backfill, hand-written draft facts — resolves the name
through `lib/sourceName.ts` → `draftSourceName()`. It returns the pinned outlet, else the feed name for an
ordinary feed, else **null** for an aggregator — never the Google News label. When null, `sourceNameLine()`
tells Stage 2 to use the outlet named in the facts if an optional citation is included. Drafts ingested before the
column carry no outlet, so their re-runs fall into that null case. An optional in-body link still points at the
`news.google.com/rss/articles/…` redirect, since that URL is also ingest's dedupe key.

### `scraped_sources`
```
id uuid PK
name text UNIQUE
type 'html' | 'rss'        — html: scrape a listing page via CSS selectors; rss: re-filter an existing feed
url text
active boolean
article_selector / title_selector / link_selector / description_selector / date_selector text  — html type only
link_pattern text           — substring a candidate link must contain
feed_title / feed_description text
content_filter jsonb        — { keywords: string[], minMatches?, checkFullContent?, maxScan? }; null = no filter — GENERATION-time filter
keywords text[]             — INGEST-time filter, copied to rss_sources.keywords by the Add to Sources button
classified_links jsonb      — per-article relevance memo so a content-filtered source isn't re-classified every run
generated_xml text          — most recent output; served as-is by GET /api/feeds/[name]
last_run_at / last_status ('success'|'error') / last_error / last_item_count
created_at / updated_at timestamptz
```
RLS enabled with no policies — service-role access only. Regenerated by `/api/scraped-sources/run` (lib/feedGenerator.ts). An `rss_sources` row consumes a generated feed by pointing its `url` at `/api/feeds/<name>` — created for you by the **Add to Sources** button on `/admin/scraped-feeds`.

**Naming:** the user-facing surface says **"feeds"** throughout (`/admin/scraped-feeds`, `ScrapedFeedForm`, "Add feed") so it is never mistaken for the `/admin/sources` section, while the table and API paths keep their original `scraped_sources` spelling. That split is deliberate — renaming the table and routes would buy nothing and would break the `ingest.yml` curl during a deploy window. Don't "fix" the inconsistency by half.

**This generator replaced the external `aparasion/rss-generator` on 2026-09-14.** Twelve active `rss_sources` rows now point at `/api/feeds/<name>`, and `/api/scraped-sources/run` is invoked by `ingest.yml` immediately before each ingest run, so the XML is always minutes old when read.

**The external generators are gone.** All 13 active `rss_sources` scrape rows now point at
`/api/feeds/<name>`; no row references `aparasion.gitlab.io` or `aparasion.github.io` any more, and the
GitLab project can be retired. The legacy `CSA Research Blog` row (GitHub Pages, long inactive, no drafts
referencing it) was deleted outright — nothing replaces it, so re-adding CSA Research means building a new
scrape source.

`DeepL-Press-Releases` and `LingopalAI` were switched over on the owner's call while both were still
extracting **0 items**, on the basis that neither site has published for a fortnight. Note the mechanism
does not actually support that reading: **the generator applies no date or recency filter anywhere** —
`collectHtmlCandidates` takes whatever the listing page shows and `buildFeedXml` emits all of it, so stale
posts still yield items. A 0-item HTML scrape means extraction matched nothing on the page, not that the
source is quiet. (The 30-day cutoff lives in `/api/ingest`, downstream of the feed.) Treat both as
unproven: when either site publishes again, a broken extractor and a quiet source look identical from here.
Their selectors are the first thing to re-check if new posts fail to appear.

DeepL's selectors (`article` / `h3` / `a[href*='/press-release/']` / `time`, pattern `/press-release/`) were
validated against the live markup and use **no class names at all** — the page is built from Tailwind
utilities and hashed CSS-module names (`richText-module__sMfSca__…`) that rotate on every frontend deploy.
Prefer semantic elements over classes on any source built this way. Its `<time>` carries no `datetime`
attribute, so the date comes from the element text ("September 1, 2026"), which `parseArticleDate` handles.
The listing URL is set to `https://www.deepl.com/en/press-release`; an earlier run against
`https://www.deepl.com/en/press` returned HTTP 200 but contained no `/press-release/` href anywhere, not
even via the anchor fallback.

**Selector-miss fallback (Lokalise incident, 2026-10-08).** When `article_selector` matches nothing,
`collectHtmlCandidates` falls back to JSON-LD + every on-origin anchor and still reports `success`. With no
`link_pattern`, that used to mean the site's nav menu: `lokalise-blog`'s `[class*='BlogCard-module']` selector
stopped matching, the feed filled with `/product/*` and `/solutions/*` links, and 12 product pages
auto-published as articles. The selector itself was fine — the live markup still carried the class, and
the 08:11 UTC run that day matched it. lokalise.com served the 11:05 run a page without its blog cards.
Two fixes: (1) **a configured `article_selector` that matches nothing is now an error**, not a fallback —
the run route keeps the previous `generated_xml`, and the message shows on `/admin/scraped-feeds`. The
JSON-LD/anchor fallback only runs for a source with no `article_selector`, and there its anchors must sit
below the listing path unless `link_pattern` is set. (2) `lokalise-blog` now selects on Lokalise's
`data-test-id` attributes (`article[data-test-id='blog-card']`, `a[data-test-id='blog-card-link']`), which
survive their frontend deploys, unlike the hashed `BlogCard-module__…` classes. When this change shipped,
`RWS-Blog` looked fallback-fed (items included `/fr/blog/`, `/it/blog/`) and is expected to start
reporting this error until its selector is fixed.

`DATAmundi-Newsroom` was removed on 2026-09-14: datamundi.ai answers `HTTP 403` to the scraper, which is bot protection rather than a selector problem. One older `aparasion.github.io` row also survives, inactive.

A `/api/feeds/<name>` row only works if the scrape source is `active` **and** has non-empty `generated_xml` — otherwise the route 404s. When adding one, run the generator first and confirm `last_status='success'` **and a non-zero `last_item_count`** (see the silent-empty-feed trap above).

Known weak scrapes as of 2026-09-14, all reporting `success`:

| Source | Items | Filter? | Read as |
|---|---|---|---|
| `LingopalAI` | 0 | no | Extracting nothing from `lingopal.ai/industrynews-blog`; now on `/api/feeds` regardless. Needs new selectors |
| `DeepL-Press-Releases` | 0 | no | Extracting nothing yet; URL retried at `/en/press-release` |
| `PRNewswire-L10N` | 0 | yes | Suspect — the keyword filter could legitimately exclude everything, but not at PR Newswire's volume |
| `XTM-Blog` | 1 | no | Suspect — a blog index should yield more than one |
| `OpenAI-News-L10N` | 0 | yes | Plausible; narrow keywords over a low-volume feed |
| `Cohere-Newsroom-L10N` | 1 | yes | Plausible |

Compare a suspect source against its still-live GitLab counterpart (`https://aparasion.gitlab.io/rss-generator/rss/<Name>.xml`) to decide whether to fix the selectors or revert the row.

### `settings`
```
key text PK
value text
```
Stores: `DEFAULT_INDUSTRY_PROMPT`, `DEFAULT_EXTRACTOR_PROMPT`, `DEFAULT_MONTHLY_PROMPT`, `DEFAULT_THEORY_PROMPT`, admin preferences.

### `seen_urls`
```
url text PK
```
Populated from legacy Jekyll migration to prevent re-ingesting old content.

### `subscribers`
```
id uuid PK
email text UNIQUE
status 'pending' | 'active' | 'unsubscribed'
signal_prefs text[]        — LEGACY, unused since 2026-09-25 (see below)
include_summary boolean    — LEGACY, unused since 2026-09-25
min_impact int (1–5)       — LEGACY, unused since 2026-09-25
confirm_token uuid         — double-opt-in link
manage_token uuid          — preferences/unsubscribe links
confirmed_at / unsubscribed_at / last_sent_at timestamptz
created_at timestamptz
```
RLS enabled with no policies — service-role access only. Same for `digest_sends`.

**The digest is weekly-only.** The `frequency` column and the daily cadence were removed on
2026-09-14 (`supabase/migrations/20260914_weekly_digest_prefs.sql`); do not reintroduce a per-subscriber
cadence. Since 2026-12-18 the weekly send has no schedule at all: the owner sends it by hand from `/admin`.

**One issue for everyone (owner's call, 2026-09-25).** Per-subscriber preferences were removed: the
signal picker, the week-in-brief toggle and the impact floor made issues silently diverge — on 2026-09-25 a
summary subscriber saw 13 of the week's 33 articles (roundup capped at 12) and an all-signals subscriber saw
22 (untagged articles excluded). Now every active subscriber gets the same issue (`lib/email/digest.ts` →
`composeIssue`), and the only choices are confirm (double opt-in) and unsubscribe. The three columns and the
`subscribers_digest_content_check` constraint are left in place, unread and unwritten — new rows get the
column defaults (`include_summary` true), which satisfy the constraint. Don't reintroduce preferences
without the owner asking.

Issue layout, top to bottom: top story → **Company of the week** (below) → **signal movement** for all 13 signals (this week's count vs the average of
the 4 weeks before; `new` / `up` ≥1.5× / `down` ≤0.5× / `steady`, each with its best headline; zero-count
signals collapse into one "Quiet this week" line) → five Fact Flow facts from the week's highest-impact
articles → **LocStock brief** only if the equal-weighted weekly move is ≥3% or any ticker moved ≥8% →
**New in the directory** only for `directory` rows created in the period whose slug is not in the static
array (a same-slug row is an edit, not a new company; static entries have no date) → every other article
(capped at 40, then a "+N more" link). `digest_sends.article_ids` records what the issue actually links.
(The number boxes that used to open the issue were removed on 2026-09-25 at the owner's request.)

**Company of the week** (`pickCompanyOfWeek` in `lib/email/digest.ts`) is one company from the tech
directory — the curated array merged with the `directory` table, as `/directory` shows it — with its
logo, category · HQ · founding year, two or three sentences from its `long_description`, and a link to its
LocReport profile. The pick is pseudo-random but deterministic: each company's hash with the Monday-based
week key decides, so it changes weekly, is the same for every subscriber, and **View sample** shows the
company Friday's send will carry. Companies whose logo is PNG/JPEG/GIF are preferred: SVG and AVIF don't
render in Gmail or Outlook, and WebP doesn't render in Outlook. If none qualifies, the callout shows the
company's initial instead. Picks can repeat across weeks; nothing records past picks.

**Sending to one subscriber.** The `/admin` send row has a recipient dropdown (All subscribers, or any
active address, listed by `GET /api/digest/recipients`). A single-recipient send (`/api/digest/send?to=<id>`,
admin session only — the cron call can't use it) ignores the 24 h resend guard and does **not** update
`last_sent_at`, so sending someone a copy never makes Friday's scheduled run skip them. It is still
recorded in `digest_sends`.

### `digest_sends`
```
id uuid PK
subscriber_id uuid FK → subscribers.id
period_start / period_end timestamptz
article_ids uuid[]
resend_id text
subject text            — exact subject sent; null on rows from before this column existed
html text                — exact rendered email sent; null on rows from before this column existed
sent_at timestamptz
```
Audit trail + idempotency for digest runs (re-runs skip anyone sent within the last 24 h).
`subject`/`html` (added `supabase/migrations/20260917_digest_sends_html.sql`) are written only by a real
send in `/api/digest/send` — they snapshot what actually went out so `/admin/digest-history` can show a
past issue exactly as sent rather than recomposing it against a subscriber's current (possibly since-changed)
preferences. Rows written before the migration keep both columns null; nothing backfills them.

### `llm_pricing_quotes`
```
model_id text PK          — matches LLMModel.id in lib/data/llm-pricing.ts
data jsonb                — {input, output, context, provider, name} ($ per 1M tokens)
updated_at timestamptz
```
Current pricing snapshot, refreshed by `/api/llm-pricing` POST from the OpenRouter public models API. RLS enabled with no policies — service-role access only. Same for `llm_pricing_history`.

### `llm_pricing_history`
```
id uuid PK
model_id text
date date
input / output numeric    — $ per 1M tokens
created_at timestamptz
UNIQUE(model_id, date)
```
One row per price change per model (a new row is only inserted when the price differs from the latest stored value), powering the `/llm-pricing` history chart alongside the static seed history in `lib/data/llm-pricing.ts`.

### Storage buckets

| Bucket | Public | Contents |
|---|---|---|
| `images` | yes | Article lead images. Editor uploads land under `articles/<yyyy>/<mm>/`; objects at the bucket root are older hand-uploads from the Supabase dashboard, still referenced by live articles. 10 MB / image, JPG-PNG-WebP-AVIF-GIF only. Writes go through a service-role signed upload URL (`/api/uploads/article-image`), so no `storage.objects` RLS policy is involved |
| `directory-logos` | yes | Vendor logos uploaded in `/admin/directory` (uploaded straight from the browser client) |

---

## Content Pipeline

```
1. INGEST (GitHub Actions, 10am/1pm/5pm Warsaw on workdays, or workflow_dispatch)
   → First POST /api/scraped-sources/run so every scrape source republishes
     fresh XML at /api/feeds/<name> before it is read
   → Fetch active RSS sources from DB
   → Deduplicate against seen_urls
   → For each new item: fetch full text via DEFAULT_EXTRACTOR_PROMPT (OpenAI)
   → Extract metadata via DEFAULT_INDUSTRY_PROMPT (OpenAI):
       title, excerpt, signal_ids, impact_score, time_horizon,
       affected_segments, business_implications, tags
   → Insert draft with status='pending'
   → Distil ONE headline fact from the Stage 1 sheet via DEFAULT_FACTFLOW_PROMPT and
     park it on the draft (facts.draft_id set, article_id still null — not yet public)

2. ADMIN REVIEW — skipped entirely for a source with `rss_sources.auto_publish = true`; see Auto-Publish below
   /admin/drafts
   → Admin reads draft, edits if needed
   → Approve → status='approved' → triggers article creation
   → Reject → status='rejected'
   → Rerun → calls /api/drafts/[id]/rerun → status='rerunning' → Stage 2 regenerates
     from the stored Stage 1 facts (Stage 1 is not re-run). The confirm panel carries an
     optional free-text instruction for Stage 2 — leave it blank to re-run as is.

3. PUBLISH — via lib/publish.ts approveDraft(), called either by a human PATCHing
   /api/drafts/[id] or automatically by /api/ingest for an auto_publish source
   Approved draft → article record created with all signal/impact metadata
   → ensureArticleFact() promotes the draft's parked fact onto the article, or
     distils one now if there isn't one. The article is never published without
     its Fact Flow entry — see Fact Flow below
   Article appears on public site immediately (ISR revalidation handles caching)

4. MONTHLY REPORT (manual trigger from admin dashboard)
   /api/monthly-report
   → Fetches all articles from previous month
   → Sends to OpenAI for synthesis
   → Creates article with article_type='monthly-summary'
```

---

## Signals System

Signals are the intelligence layer — 13 hardcoded trend signals in `lib/signals.ts`.

Each signal has:
- `id`, `title`, `category`, `current_status`, `momentum`
- `first_seen` date, `description`, `keywords`, `watched_tickers` (stock symbols)
- Categories: `quality`, `operations`, `governance`, `market`, `strategy`
- Status: `supported`, `emerging`, `disputed`
- Momentum: `rising`, `stable`, `declining`

`SIGNAL_MAP` (Map<id, signal>) is used across the codebase to resolve signal IDs to signal objects. Articles can be tagged with multiple `signal_ids`.

**Current signals (13):**
1. `quality-gap-closure` — AI quality gap reduced with human-in-the-loop validation
2. `governance-in-ai-workflows` — Translation governance in AI assistant workflows
3. `localization-operating-system` — End-to-end AI localization platforms
4. `measurable-quality-evaluation` — MQM-style quality evaluation becoming API-native
5. `translation-memory-obsolescence` — Traditional TM displaced by LLM-native approaches
6. `human-post-editing-contraction` — MTPE volume declining in high-resource pairs
7. `agentic-localization-workflows` — AI agents autonomously managing localization pipelines
8. `multimodal-content-localization` — Localization expanding to video/audio/interactive
9. `regulatory-fragmentation` — Diverging regional AI/language regulations
10. `localization-first-content-design` — Organizations designing content locale-aware
11. `multilingual-llm-gap` — LLM quality degrades for non-English/low-resource pairs
12. `ai-company-language-strategy` — AI labs making explicit product decisions on language
13. `lsp-relevance-erosion` — Boutique/mid-tier LSPs losing relevance vs. mega-LSPs/direct-to-AI

To add a new signal: edit `lib/signals.ts`. No DB migration needed — signals are pure code.

---

## Fact Flow

`/fact-flow` is a stream of one-sentence industry facts. **Every article carries exactly one — the
single most important fact in it — and it is published automatically when the article is.**

How that is guaranteed:

- `lib/factFlow.ts` → `ensureArticleFact()` is the single entry point, and **every path that creates an
  article calls it**: the approve branch of `/api/drafts/[id]` (which is where ingest, `/admin/compose`
  and `/admin/direct` all end up) and `/api/articles` POST. It promotes the fact ingest parked on the
  draft; if there is none it distils one from `drafts.extracted_facts`, falling back to the article body.
- It is **idempotent** — an article that already has a fact is left alone, so re-approving a draft or
  re-running a backfill never duplicates or overwrites.
- It **never throws**. Publishing an article must not fail because the fact step did, so callers get a
  status back and failures are logged (`[factflow]`, `[ingest]`, `[drafts]`).
- `DEFAULT_FACTFLOW_PROMPT` returns one fact or the literal `NO_FACT`. `parseHeadlineFact()` takes the
  first item and tolerates numbered, bullet, bold-prefixed or bare-prose output.

**Why the guarantee exists.** Facts used to be distilled onto the *draft* at ingest and merely linked at
approval, so whenever distillation returned nothing the article published with no fact and nothing
surfaced the gap — 19 of the 238 articles published after Fact Flow launched had none. The old prompt also
asked for "1–2" facts and the parser sliced to 3, so coverage was 0–3 per article rather than one.

Articles published before 2026-06-24 predate Fact Flow and have no fact. Fill gaps with **Backfill all**
on `/admin` (`/api/admin/backfill-facts` with `{all:true}`) — each fact is dated to its article's
`published_at`, so backfilling slots old facts into the stream chronologically instead of dropping months
of old news at the top. Monthly reports are excluded by design: they synthesise facts Fact Flow already
carried, and the prompt bans meta-commentary about reports.

**Recency (fixed 2026-09-21).** With most sources now auto-publishing (see Auto-Publish below), Fact Flow
is a bigger part of what a reader sees unreviewed, and it was surfacing stale or vague sentences: old
funding rounds, founding dates, ownership history ("Bridgepoint became majority owner of LanguageWire in
2021") standing in for the actual news, regulations cited by a years-old number, and future-tense claims
("X will merge with Y on [date]") whose date had already passed. Root cause: neither the Stage 1 extractor
nor the Fact Flow distillation call was ever told what today's actual date is, so a model judging "is this
recent" had only its own training-data sense of the current year to go on — 2023/2024 reads as recent to a
model whose training cutoff is itself around then, regardless of how stale it is relative to the site's
real "now". `lib/prompts.ts` → `todayLine()` now gets prepended to the user-turn content on every extractor
and Fact Flow call (`app/api/ingest/route.ts`, `app/api/compose/route.ts`, `app/api/drafts/[id]/rerun/route.ts`,
and both call sites in `lib/factFlow.ts`) — never baked into the prompt text itself, since that stays
editable from `/admin/prompts`. `DEFAULT_FACTFLOW_PROMPT` now explicitly tells the model to use that literal
date instead of its own instincts, with named rules against stale-but-true facts, future-tense claims past
their date, and biographical/ownership background dressed as news. `DEFAULT_EXTRACTOR_PROMPT` tags any
milestone older than ~6 weeks as `[BACKGROUND — NOT RECENT]` so Fact Flow's distillation gets a cleaner
Stage 1 sheet to begin with. If asked to tune Fact Flow further, read the current prompt text before
changing it — the rules were each written against a real bad fact found in the DB, not hypothetically.

**Duplicate facts (found 2026-09-21, not yet fixed).** The one-fact-per-article guarantee is violated for
113 articles (124 excess rows as of this writing), some as recent as September 2026 — well after the
guarantee shipped. `ensureArticleFact()`'s own logic looks race-safe (it checks `count(article_id=X) > 0`
before ever inserting), so this is not proof of a bug in that function specifically. The clearest known way
to reproduce a duplicate today is `/admin/fact-flow` (see Admin Routes) — its link/add actions never check
for an existing fact. Whether that explains all 113 or only some is unconfirmed. Two things should happen
together, not separately: (1) add `create unique index on facts(article_id) where article_id is not null`
so a duplicate becomes a constraint violation instead of silent data — `ensureArticleFact` already treats
an insert error as `{status: 'skipped'}` rather than throwing, so this is a safe addition; (2) resolve the
existing 124 excess rows first, since a unique index cannot be created over data that already violates it.
Do not silently delete the "extra" fact per article without checking which one is actually correct — several
sampled pairs have the *older* row as the stale/background one and the newer as the real news, so "keep
oldest" is not a safe default rule.

**Linking (SEO, 2026-11-24).** Each fact's sentence links only to its LocReport article
(`factMainLink` in `lib/publicFacts.ts`), never to the external source; a fact with no article renders
as plain text. The original publisher is credited by the separate **Source** link: followed, `rel="noopener"`
(referrer kept so publishers see the traffic), plus `nofollow` for `news.google.com` redirect URLs
(`sourceLinkRel`). "Also covered" lists only articles beyond the one the sentence links to
(`additionalAnalyses`). **Permalink** is a `#id` fragment — a share link with no SEO weight; don't turn
facts into one-sentence pages of their own (thin content competing with the articles). `/fact-flow`
carries `CollectionPage` + `ItemList` JSON-LD of the linked articles.

**Share to X (manual, 2026-12-10).** The `/admin` Fresh to share panel, `/admin/articles` (briefs, analyses and
monthly reports) and `/admin/fact-flow` (published facts) carry a **Share to X** button (`components/ShareToXButton.tsx`; both buttons render as compact icon pills via
`components/ShareActions.tsx`, styled `.share-pill` in `admin.css`). It opens
X's web intent (`x.com/intent/post?text=…`) in a new tab with the post prefilled by `lib/xShare.ts`: an article is
the first sentence of its excerpt (else its title) plus its canonical `https://locreport.com` link, a fact is its
text as it is. Text is shortened at a word boundary to fit 280 characters, counting the link as 23. The editor
reviews and presses Post on X; no API, no credentials stored, nothing recorded (owner's call over automated posting).
Next to it, **Share to LinkedIn** (`components/ShareToLinkedInButton.tsx`) posts as the LocReport company page
(linkedin.com/company/locreport). LinkedIn has no share URL that prefills text or picks a company page as the
author, so the button copies the same post text (articles: summary sentence + link; facts: the fact) to the
clipboard and opens the page (`LINKEDIN_COMPANY_SHARE_URL` in `lib/xShare.ts`); the editor pastes and posts.
Requires being a LocReport page admin on the signed-in LinkedIn account. LinkedIn admin URLs need the page's
**numeric id**: the slug form `/company/locreport/admin/…` lands on `/company/unavailable/` (2026-12-10). Set
`NEXT_PUBLIC_LINKEDIN_COMPANY_ID` (digits, inlined at build) and the button opens the admin post composer;
unset, it opens the public page, where the admin starts a post from the admin view.

**Publishing to X via the API is a separate, dormant feature.** `/api/tweet-facts` and `facts.tweeted_at` exist and
look complete, but nothing has ever called the route — there is no workflow, no Vercel cron and no admin
button, and it accepts only `Bearer $CRON_SECRET`, so there is no manual path either. It has posted 0
tweets. Wiring it up means adding a workflow under `.github/workflows/` (not a Vercel cron — see
Scheduled Jobs) and setting `X_API_KEY`, `X_API_KEY_SECRET`, `X_ACCESS_TOKEN`, `X_ACCESS_TOKEN_SECRET`.
Note it posts oldest-first, so anything that turns it on should deal with the standing backlog.

---

## Auto-Publish

Most `rss_sources` rows skip `/admin/drafts` entirely: `/api/ingest` approves their drafts itself,
immediately after creating them, via the same `lib/publish.ts` → `approveDraft()` a human approval uses —
never a separate insert into `articles`. A source opts in via `rss_sources.auto_publish`, toggled from the
**Auto publishing** checkbox on each row in `/admin/sources` (right-aligned column, header above the batch
list; or `PATCH /api/sources/[id]` with `{auto_publish}`). New columns default to `false`, and so does every
newly-added source — auto-publish is something a source earns, not the default.

**Current policy (set 2026-09-14/21, owner's call):** every source is `auto_publish = true` **except** the
~17 `Google News – *` sources and, as of 2026-09-21, the two `Google Blog` sources (see below) — all stay
on manual review. This was a deliberate choice made with the approve/reject history in hand, not a
data-driven allowlist — several now-auto-publishing sources have historically poor approve rates (EU
Translation Centre 83% rejected, all four TechCrunch tag feeds 100% rejected, GALA/Crowdin/Phrase Blog
roughly coin-flip), on par with or worse than several Google News sources. The owner's reasoning: Google
News search is the one mechanism shown to surface items with *zero* topical connection to language services
(see the `keywords` note above) rather than merely low-quality or off-format ones, and the owner checks
published articles post-publish rather than pre-publish for correction. If asked to revisit this list,
don't assume the existing pattern ("everything but Google News") is the intended long-term rule — it was
one explicit trade-off, not a principle to extend to new sources.

Because ingest already classifies + fact-distills every draft before this runs, an auto-published article
gets no additional scrutiny beyond what a manually-approved one gets from OpenAI — there is no separate
"is this good enough" check. If a source's output quality drifts, the fix is flipping its `auto_publish`
back to `false` (or fixing its `keywords`/selectors), not adding a new gate.

**Google Blog sources reverted to manual review (found + fixed 2026-09-21).** `Google Blog`
(`blog.google/rss/`) and `Google Blog Models and Research` (`blog.google/innovation-and-ai/models-and-research/rss/`)
were auto-publishing straight through `matchesKeywords`' full-text substring match (`app/api/ingest/route.ts`),
and that match turned out to have poor precision against this specific source: blog.google is Google's
general product/AI blog, not a language-services trade source, and it mentions "language model",
"multilingual", "nlp" and "translat" in passing on nearly every Gemini-adjacent post regardless of topic — a
laptop launch, Pixel earbuds, wildfire detection, a dairy-farm case study, a weather-forecasting model, an
earnings call, a fruit-fly connectome map. Of 38 drafts pulled from `Google Blog`, 17 auto-published fully
off-topic and 21 more were caught only by hand; `Google Blog Models and Research` had all 5 of its drafts
hand-rejected. **14 of the 17 auto-published articles were still live** when this was found — only the
most recent 3 (from the same day) had been deleted — because nothing had surfaced that the other 14, spread
from June through September, were the same bug. If asked to clean up after a recurrence, check the
`articles` table for what's still published, not just what the reporter noticed.

Both rows are now `auto_publish = false`, and `Google Blog`'s keyword list dropped the two most generic
terms (`language model`, `nlp` — both near-guaranteed to match any Gemini post on this exact blog). Don't
re-enable auto-publish on either on the assumption the keyword list can be tightened enough to fix it: the
underlying problem is that a general company blog keeps mentioning language/AI terms on unrelated posts no
matter how the keyword list is worded, so full-text substring matching has a precision ceiling here that
only human review clears — the same reasoning already applied to Google News above.

---

## Podcasts

`rss_sources` rows with `kind = 'podcast'` (migration `supabase/migrations/20260923_rss_sources_podcast.sql`)
turn podcast episodes into articles in the style of the hand-written Signal Room pieces. Tokens are only
spent on episodes published after the source's `ignore_before` baseline, and only when either a human asks
or the source's **Auto** box is ticked:
- `/api/ingest` filters podcast rows out in JS (not SQL, so it keeps working before the migration lands) —
  the batch buttons and a hand-picked `?sources=` id never touch them.
- **Manual:** a podcast row's **Episodes** panel lists new full episodes (feed read, free) with a
  **Generate draft… → Confirm** step per episode → `/api/podcasts/[id]/ingest` then `/write`, admin session
  only, always a `pending` draft, refused if the episode already has a draft/article unless `force`. The
  row's **Ingest** button runs the automatic runner for that one source (below), publishing only if Auto is on.
- **Automatic (Auto ticked; owner's call 2026-09-23, reversing the earlier manual-only rule):** `ingest.yml`'s
  last step calls `/api/podcasts/auto` with CRON_SECRET up to 6 times per run until it answers `idle`. Each
  call is ONE Gemini call (`autoStep` in `lib/podcastRun.ts`): finish a placeholder draft (write-up → publish
  via `approveDraft`), else take the oldest new episode with no draft/article through step 1. A source with no
  `ignore_before` is refused rather than sweeping its back catalogue; ticking Auto in the table sets
  `ignore_before` to "now" if missing. A step-1 failure is filed as a **rejected** draft carrying the error, so
  the schedule doesn't pay for the same failing episode three times a day — "Generate again" retries it by hand.
  The step never fails the ingest job (`continue-on-error`), and the job timeout is 45 min to leave room for it.

**Why two requests (found 2026-09-23).** The first real run — a ~1 h Signal Room episode via its YouTube URL
— hit Vercel's 300 s function limit (`504 Task timed out`) and left no draft: notes and write-up were one
function, and nothing was saved until both finished. Now step 1 (`/ingest`) has Gemini go through the
episode and immediately saves the notes on a pending draft whose body is `WRITING_PLACEHOLDER`; step 2
(`/write`) writes the article into it in a fresh function. Each Gemini call is also cut off client-side at
270 s (`GEMINI_CALL_TIMEOUT_MS`) so the admin sees a readable error, not a bare 504; note an abort does
**not** cancel or refund the call on Google's side. The notes call uses `thinkingLevel: LOW`. If step 2
fails, the draft already holds the notes and its normal **Re-run** finishes it. If step 1 itself still
exceeds the budget on a very long episode, paste the transcript instead (text is far faster than video),
or point the source at the audio feed.

Pipeline (`lib/podcast.ts`): episode → notes → article, **on Google Gemini, not OpenAI** (owner's call —
the rest of the site stays on OpenAI). Needs `GEMINI_API_KEY`; the model is `podcast_config.model`
(default `gemini-3.5-flash`, any `gemini-*` id accepted).
- **Notes** (`DEFAULT_PODCAST_EXTRACTOR_PROMPT`) are the one call that sees the whole episode. What Gemini is
  given, in order: a pasted transcript; else the episode's **public YouTube URL** passed straight in as a
  `fileData` part (no download, no transcription — the recommended setup is a source whose `url` is the
  YouTube channel feed); else the audio enclosure, uploaded to the Gemini Files API and deleted afterwards.
  Video is sampled at `fps: 0.2` with `MEDIA_RESOLUTION_LOW`: a talking-head panel is nearly all audio, and
  the default sampling would cost several times more tokens for frames that carry nothing. The notes are
  stored as `drafts.extracted_facts`, so a re-run of a podcast draft goes back through
  `writePodcastArticle` using them and never pays for the episode again, and never uses the news prompt.
- **Write-up** (`DEFAULT_PODCAST_PROMPT`), text-only. Both prompts are editable from `/admin/prompts`
  (`prompt_podcast_extractor`, `prompt_podcast`). A wrapping ```` ```markdown ```` fence is stripped.
- **Links are allow-listed.** `sanitizePodcastLinks` unlinks any absolute URL not in `podcast_config` (or the
  episode's own video). The hand-written Signal Room articles carry guessed LinkedIn slugs and three different
  Spotify show ids; that cannot happen here. `ensurePlatformLinks` appends a listen line if Spotify/YouTube was
  left out.
- With an audio feed, `podcast_config.youtube_channel_id` lets each episode be matched to its video by title.
- **Full episodes only — no Shorts.** For a YouTube channel feed, `listEpisodes` reads the channel's
  long-form uploads playlist (`playlist_id=UULF<channel id minus "UC">`) instead, falling back to the channel
  feed if that fails or is empty; either way `isShort()` drops `/shorts/` links and `#shorts`-tagged items.
  The UULF feed was not verifiable from the dev sandbox (YouTube blocked) — the fallback + filter keep it safe.
- **Back catalogue baseline.** `podcast_config.ignore_before` (ISO date-time): episodes published at or before
  it are hidden from the Episodes list (with a count) and refused by `/ingest` **even with `force`** — the
  owner covered them by hand in NotebookLM. The Signal Room source is baselined at `2026-09-23T13:34:34Z`
  (set 2026-09-23, right after its first Gemini draft). New uploads after that appear in the Episodes list, and
  are generated automatically only if the source's Auto box is ticked.

---

## Design System

**Design tokens** are in `assets/css/style.css` as CSS variables:

```
--accent / --accent-hover / --accent-soft / --accent-light
                     Primary brand — indigo-blue (#2C3CB8 light, #6E7FE8 dark), spent with restraint
--gold / --warm      Secondary micro-accent — reserved for one rare highlight, not decoration (#93650F light)
--bg / --bg-secondary / --surface
                     Surfaces — flat paper, no gradients/glass (white/#F5F5F4 light, #0B0C0E/#151619 dark)
--text / --muted     Ink tones (#17181C / #62636B light; #F2F2F0 / #9A9CA3 dark)
--border / --hairline Subtle separators — hairlines over shadows for elevation
--font-display       Space Grotesk (headings, Google Fonts)
--font-body          Inter (body, system font stack)
--font-mono          JetBrains Mono (code + micro-labels/eyebrows)
--site-max-width     1200px
--content-width      760px
--page-gutter        Responsive padding (0.75rem mobile → 1.5rem desktop)
--radius-sm/md/lg/xl Border-radius scale (4px → 14px) — tightened, institutional rather than bouncy
--space-1 … --space-16  Spacing scale (0.25rem → 8rem)
```

Design direction (everything except the homepage): institutional-editorial — near-monochrome ink/paper,
the single indigo accent used sparingly (links, active states, one eyebrow per page), no decorative
gradients/orbs/glassmorphism/marquees. Prefer flat surfaces + hairline borders over shadows; reserve
`--gold`/`--warm` for a single deliberate highlight, not broad theming.

**The homepage** (`.editorial-home`, `app/(public)/homepage.css`) runs on the reader palette in
`app/(public)/public-theme.css` (Manrope display face). The old `.home-v1` scope in `style.css` is no longer
rendered. Its look was calmed on 2026-11-26 at the owner's request, aiming for a quiet, Substack-like
editorial feel. Keep these choices when touching it:
- The lead spot is a carousel (`components/HeroCarousel.tsx`, 2026-12-29): the newest brief, analysis and report
  (`loadLeadPosts()`), left out of the grid below. It is a native scroll-snap track that a browser timer scrolls every
  7 s, so rotation costs no Vercel CPU or ISR writes. It pauses on hover/focus/out of view, stops once the reader
  swipes or picks a dot, and never starts under reduced motion. Later slides' images load just before they show.
  A filter shows one plain lead; clicking the header or footer logo on the homepage clears it, back to the carousel and
  all stories (`restartHome` in `ContentFeed.tsx`). Headline, summary and Fact Flow sentences are line-clamped and the desktop lead has a
  456px `min-height` (shorter at the owner's request), so the image crop stays steady (about 390×412 at 1440px) and keeps the 660×620 safe area of a 1536×1024 image: keep those together.
  Checks: `tests/hero-carousel.browser.cjs`.
- Headlines are weight 700 with light negative tracking, not 800 with tight tracking.
- The lead story and story cards sit in quiet containers: `--surface` background, 1px `--border`, gentle
  rounding (16px lead, 12px cards; card images run flush to the card top). They were briefly bare paper
  and the owner found that looked unfinished (2026-11-27), so don't strip them again. Card titles and
  excerpts clamp to 3 lines.
- Content types show as small uppercase text labels; `.editorial-home .content-badge` overrides the
  Tailwind pill classes from `lib/contentTaxonomy.ts` on the homepage only.
- Filters are underline tabs. Load More is an outline pill. The Weekly is a centred block between
  hairlines with the one solid button. Monthly Report and Tools are unboxed columns under footer-style labels.
- The sources line (`HomeLogoTicker`) scrolls slowly (120s loop), with no label (removed 2026-12-29 at the
  owner's request) and a tight 16px gap to "More stories".
  It was made static on 2026-11-26 and restored the same day at the owner's request: keep it moving.
- The global `li a:not(…)` link rule in `style.css` stacks seven `:not()`s, so ordinary class selectors
  cannot turn off its underline. Homepage overrides use an ID (`:is(#tools)`, `:has(#home-fact-flow)`).

**Theme:** `data-theme="dark"` on `<html>` activates dark mode via CSS variable overrides.

**Article body typography (2026-12-09).** One system in `assets/css/style.css` ("Article body typography")
styles `.post-content` for every article type and for the admin previews (`/admin/drafts/[id]`,
`/admin/articles/[id]` + `/admin/compose` via `ArticleEditor`, `/admin/direct`, all wrapped in `.article-preview`).
Sizes are in em of `--prose-size` (18px desktop, 17px phone); spacing between blocks is one ordered list of
`.post-content > :where(...)` rules, so add a new block type there rather than giving it its own margins.
The reading column is 700px (`app/(stories)/reading.css`); tables with 4+ columns step out to 960px on wide
screens. Never style an article preview with Tailwind's `prose` class: there is no typography plugin, so it
rendered unstyled (lists without numbers, no paragraph spacing). Admin-wide heading rules must exclude
`.post-content` (`.admin-page h2:not(.post-content *)`), or they shrink article H2s below body size.

### The Weekly (digest signup)

**The reader-facing name of the email is "The Weekly".** It is never called a *digest* or a *newsletter*
anywhere a subscriber can see — not in the popup, the footer link, the confirm/manage/unsubscribed pages,
the email subjects, or the email bodies. Keep it that way when touching any of that copy.

Internals still say `digest` throughout — `/api/digest/send`, the `digest_sends` table, `DigestPopup`,
`composeDigest`, `lib/email/digest.ts`, `DIGEST_FROM_EMAIL`. That split is deliberate: renaming routes,
tables and env vars would buy nothing and would break the `digest.yml` curl during a deploy window. Don't
"fix" the inconsistency by half — change reader-facing strings only.

`components/DigestPopup.tsx` is the **only** signup surface on the site. The inline forms it replaced —
the homepage and `/intelligence` `.subscribe-band` sections and the article-footer `.post-subscribe`
block, all driven by a since-deleted `SubscribeForm.tsx` — were removed on 2026-09-14. Do not reintroduce
an inline form; add entry points by dispatching to this popup instead.

It mounts once in `app/(public)/layout.tsx`, so it renders **outside** the `.home-v1` scope and therefore
reads the global institutional tokens on every page, homepage included. Keep its CSS global for that
reason — scoping it would give the homepage a second visual treatment of the same component.

Auto-open rules (all tunable via the constants at the top of the file):
- Fires at `DELAY_MS` (45s) **or** `SCROLL_FRACTION` (50% scroll depth), whichever lands first.
- Gated behind `MIN_PAGE_VIEWS` (**1**) views in the session, counted in `sessionStorage` on each
  pathname change. At 1 the popup can fire on the landing page, so single-page visits (search → article
  → leave) are reached and the delay/scroll thresholds are the real gate. The counter is written by an
  effect declared above the arming effect, so it is already 1 when the gate is read on a first load.
  Raise to 2 to require a second page view on top of the thresholds.
- Fires at most once per page load (`armedRef`), and once per visitor overall.

`localStorage['locreport.digest']` holds `{status, at}`: `dismissed` suppresses the auto-open for
`DISMISS_DAYS` (60), `subscribed` suppresses it permanently. Every storage read/write is wrapped in
try/catch — private windows and blocked site data throw, and the page must still render.

**While open, the page is frozen (mobile stability).** The overlay is portalled into `<body>`; every other
body child gets `inert`, the body is pinned with `position: fixed` at its scroll offset (plain
`overflow: hidden` doesn't stop iOS) and restored exactly on close, and the backdrop takes no gestures.
Clicking the backdrop does **not** close it — only ×, Esc and Done do — so a stray tap can't lose a typed
address. On open, focus goes to the dialog itself, **never the email field**: auto-focusing the input popped
the phone keyboard and shoved the layout. The input is 16px so iOS doesn't zoom on tap, and the overlay
tracks `visualViewport` so the card stays centred above the keyboard. The button reads **Sign up**.

**Look (2026-10-01).** Two columns on desktop — an illustration panel (`DigestArt` in `DigestPopup.tsx`) and
the form — stacked on phones with the art as a short banner. The art is markup + CSS only, built from brand
assets: the icon's square-and-L motif faded behind a tilted mock Friday issue (wordmark, headline bars, a
sparkline, a chip) and an envelope sealed with `/icon.png`. It is laid out on a fixed 340×400 stage scaled by
`--art-scale`, so adjust positions there, not per breakpoint. The form side carries the wordmark
(`logolight.png`/`logodark.png` swapped by theme), the title **Weekly summary!** and the line "Quick roundup
of the week’s stories and what really mattered, straight to your inbox every Friday."

**Bottom-left launcher.** The same component renders a round envelope button (`.digest-launcher`) fixed in
the bottom-left corner — the popup's minimised form, mirroring `BackToTop` in the bottom-right. Closing the
dialog (×, Esc, backdrop) animates it shrinking into the launcher (`MINIMIZE_MS`, offset computed from the
two elements' rects; skipped under `prefers-reduced-motion`), after which the launcher shows its
"Get The Weekly" label for `PEEK_MS` and focus lands on it. The label also unfolds on hover/keyboard focus.
Clicking it opens the dialog, bypassing suppression like the footer trigger. It is client-only (mounted after
reading `localStorage`), hidden once the visitor has subscribed, and hidden on `/admin` and `/login`. This is
a button into the popup, not a second signup form.

The footer trigger dispatches the `locreport:digest-open` window event, which **bypasses every
suppression rule** — the visitor asked for it. That event is the supported way to open the popup from
anywhere; it needs no shared provider, so Server Components can host a trigger.

### No advertising (non-commercial hobby site)

LocReport is a non-commercial hobby project on Vercel's Hobby plan, which is for personal, non-commercial
use only. **The site carries no ads, ad scripts, sponsored slots, affiliate links or "advertise with us"
pages.** History: AdSense was replaced by Infolinks on 2026-12-01, the house "Your brand here" card and
`AdvertiseBanner.tsx` strip were removed on 2026-12-02, and the Infolinks snippet (plus the privacy page's
advertising section and its Buy Me a Coffee line, which linked nowhere) was removed on 2026-12-06 at the
owner's request. Don't add any ad network, ads.txt or sponsorship without the owner asking.

**Donations (2026-12-30, owner's request):** voluntary only, with nothing given back to supporters. `CoffeeWidget.tsx`
is our own button and opens the page BMC's widget script would load in its iframe (`lib/support.ts`); the footer
carries a plain link. Don't paste BMC's `<script>` back in: it waits for `DOMContentLoaded`, which has already fired
when Next.js loads it, it covers BackToTop, and it would contact a third party on every page view. The privacy page's
Donations section promises that nothing loads until the reader opens it.

**TailwindCSS 4:** Configured through PostCSS. Custom CSS vars integrate with Tailwind utility classes.

---

## Environment Variables

```
NEXT_PUBLIC_SUPABASE_URL      — Supabase project URL
NEXT_PUBLIC_SUPABASE_ANON_KEY — Supabase anon key (public)
SUPABASE_SERVICE_ROLE_KEY     — Supabase service role key (server-only, never expose)
OPENAI_API_KEY                — OpenAI API key
RESEND_API_KEY                — Resend email service key
CRON_SECRET                   — Secret to authenticate cron requests
GEMINI_API_KEY                — Google AI Studio key; podcast sources only (lib/gemini.ts)
GITHUB_WORKFLOW_TOKEN         — Optional. GitHub token with Actions read+write on the repo; lets the /admin Ingest buttons run on GitHub
GITHUB_WORKFLOW_REPO / GITHUB_WORKFLOW_REF — Optional overrides (default netteran/locreport, main)
NEXT_PUBLIC_LINKEDIN_COMPANY_ID — Optional. LocReport's numeric LinkedIn page id; makes Share to LinkedIn open the admin composer
DIGEST_FROM_EMAIL             — Optional digest sender (falls back to Resend onboarding address until locreport.com is verified in Resend). A bare address gets the display name "LocReport Weekly" (`digestFrom()` in lib/email/send.ts); a "Name <addr>" value is used as is
```

---

## Key Patterns & Conventions

### Supabase client selection
- **Public pages (no session needed):** `createPublicClient()` from `@/lib/supabase/server` — cookie-free,
  so the page stays statically renderable. **This is the default for anything under `(public)/` that is not
  an admin surface.** It also carries `fetchWithRetry`, which caps each request and retries transient
  gateway failures (see below).
- **Anything that reads the signed-in user (admin surfaces):** `await createClient()` — reads cookies.
- **Client Components:** `import { createBrowserClient } from '@/lib/supabase/client'`
- **Admin operations needing service role:** use `createServiceClient()` from `server.ts`

**Do not reach for `createClient()` on a public page.** `cookies()` is a Next.js Dynamic API: touching it
opts the page out of static rendering, so its `export const revalidate` silently stops meaning anything and
every visitor pays a live round trip to Supabase. That is exactly how the site came to make ~4,000 article
queries a day and to show empty pages whenever Supabase's gateway wobbled. If a public page needs to know
whether an admin is looking at it, resolve that in a Client Component (`components/AdminEditLink.tsx` is the
worked example) rather than reading the session on the server.

### Metadata
- Root defaults in `app/layout.tsx`
- Each page/section exports `generateMetadata()` or a static `metadata` object
- Articles: title = `${a.title} — LocReport`, description = `a.excerpt`
- `metadataBase` is set to `https://locreport.com` globally

### ISR Revalidation
- Article detail pages (`/briefs|analysis|reports/[slug]`): `revalidate = 604800` (7 days)
- Homepage, `/briefs/`, `/analysis/`, `/reports/`, `/fact-flow`: `revalidate = 21600` (6h; on-demand on publish)
- `/page/[num]`: `revalidate = 86400` (24h)
- `/directory`, `/directory/[slug]`: `revalidate = 604800` (7 days; directory edits revalidate on demand, so the
  window only bounds the profiles' "in the news" lists)
- `/locstock` (7 days) and `/llm-pricing` (1 day): static, revalidated on demand by `/api/market-quotes` and
  `/api/llm-pricing` POST. They were `force-dynamic` until 2026-12-04, and `/locstock` (~2 MB: two years of
  daily closes per ticker) rebuilt on every visit
- `/sitemap.xml`: `revalidate = 21600` (6h)

**ISR write budget (Hobby plan: 200K writes/month; hit 203K in Nov 2026).** Every regeneration of a
cached page is billed as writes in 8 KB units, for the HTML *and* the RSC payload, and every Data Cache
entry (`fetch` with `next.revalidate` / `force-cache`, `unstable_cache`) counts too. Crawlers revisit every
cached URL, so each cached page costs roughly `size/8KB × 2 × regenerations`. What blew the budget: every
publish (several per ingest run, since most sources auto-publish) invalidated all ~125 `/page/[num]` pages
and the ~1,500-URL sitemap, and crawlers then rebuilt them; on top of that the detail pages regenerated
daily and listings hourly. Rules that keep it down:
- Only invalidate on write what a reader needs immediately (`lib/revalidate.ts`). Never add a dynamic
  segment wholesale (`revalidatePath('/x/[y]', 'page')`) or the sitemap back to that list.
- Don't shorten `revalidate` windows to "fix" freshness — invalidate the specific path on write instead.
- Plain Supabase `fetch`es are not Data-Cached at runtime in Next 15 (auto no-cache), so don't add
  `next: { revalidate }` to them: the page cache already covers them, and each key is an extra write
  (`lib/articleLookup.ts` had one, keyed per slug — including every junk URL a bot probed). The one
  exception is middleware: it runs on every legacy-URL hit, so it passes `cacheSeconds: 86400` to
  `resolvePublicArticle` and keeps its lookups Data-Cached.
- **Fluid Active CPU is the other budget, and the two pull the same way.** Every regeneration is also a
  function invocation, so longer windows and fewer on-publish invalidations cut CPU as well as writes. The
  CPU problem came from pages turning *dynamic* (`cookies()` via `createClient()`); never fix ISR writes by
  making a public page dynamic (`force-dynamic`, `no-store`) — that trades this limit for that one.
- **Middleware is billed Active CPU on every request it matches, cache hits included.** Its matcher
  (`middleware.ts`) lists only the legacy/renamed paths that need a lookup or computed redirect. The
  trailing-slash canonical for `/briefs/*`, `/analysis/*` and `/page/N` lives in `vercel.json` redirects:
  Next.js makes a custom route's trailing slash optional, so the same rule in `next.config.ts` loops. Don't
  widen the matcher back to every page.
- **Keep cached output deterministic.** A regeneration whose output is unchanged costs no ISR write; any
  `Date.now()` in it ("2h ago") makes every regeneration a write. Relative times render in the browser via
  `components/RelativeTime.tsx`.
- **`npm run build` deletes `.next/cache/fetch-cache` first (2026-12-30).** During a build, Next caches Supabase reads there for the
  page's whole `revalidate` window, and a restored build cache then prerenders week-old rows, undoing on-demand updates
  (found when a rebuild swapped a featured directory company back to a placeholder). Keep that step in the script.
- **Fact Flow revalidates once per batch** (`processPendingCandidates`), not once per processed candidate.
- **Each production deploy starts with an empty ISR cache** (Vercel keeps one cache per deployment), and
  article pages have no `generateStaticParams`, so crawlers rebuild every page they revisit after each deploy.
  ~90 production deploys in Nov 2026 made this a large share of both budgets. So since 2026-12-06
  production deploys **once a night** (see Deploys below), and a commit that changes no site file is never built.
- **Scheduled jobs run on the GitHub Actions runner, not on Vercel** (2026-12-06; see Scheduled Jobs). Don't move
  ingest, Fact Flow processing or podcast work back into Vercel functions.
- `robots.ts` turns away SEO-tool crawlers (Ahrefs, Semrush, MJ12…) that send no readers but trigger regenerations.

These only take effect while the page avoids Dynamic APIs — see the client-selection note above. `/articles`
and `/search` read `searchParams` and so are dynamic by nature no matter which client they use; the
homepage, article pages, `/intelligence/*`, `/fact-flow`, `/reports/monthly` and the public tool pages are cached.
`/articles/[...slug]` has no `generateStaticParams`, so the ~1,200 article pages are generated on first
request and then cached, rather than at build time.

**Every route that writes an article or a fact must invalidate the cached pages, via `lib/revalidate.ts`.**
`revalidateArticleSurfaces({ slug?, monthlyReport? })` after publishing, editing or deleting an article;
`revalidateFactSurfaces()` when only a fact changed. Without this, a page's `revalidate` window is the
*only* thing that publishes it: approving a draft put the article on `/articles` instantly (dynamic) but
left it off the homepage and `/fact-flow` for up to an hour, and because `revalidate` is
stale-while-revalidate, the first visitor after expiry still got the stale page and merely triggered the
rebuild — so the real delay ran past the hour. Lowering the windows instead would re-open the
request-volume problem `createPublicClient()` was introduced to solve; invalidating on write keeps the
pages fully cached for anonymous traffic and still publishes immediately.

Pass the article's `slug` so its own 24h detail page turns over too — the helper routes it through
`articleHref()`, since a legacy multi-segment slug is served at a clean path and interpolating it raw
would revalidate a path nothing is cached under and fail silently. The helper deliberately does *not*
invalidate the `/intelligence/signals/[id]` or `/articles/[...slug]` dynamic segments wholesale: that
would stampede regeneration across every signal and all ~1,200 article pages. `/articles`, `/search` and
both `feed.xml` routes need nothing — they are already dynamic.

**A page's primary query must throw on error, not fall back to `[]`.** `lib/supabase/required.ts` exists for
this. Swallowing the error renders an empty page at HTTP 200 — which reads as "there is nothing here" to
both the reader and to monitoring, and which a cached page then serves until the next revalidation.
Throwing leaves the last good version in place; during a build it fails the deploy, and Vercel keeps the
previous deployment serving. Decorative extras (a sidebar rail, a fact strip) should still degrade quietly.

### Path alias
- `@/` maps to repo root (set in `tsconfig.json`)

### Slug handling
- Legacy Jekyll slugs may contain path segments (year/month/day/slug)
- `articles/[...slug]/page.tsx` handles both flat slugs and legacy multi-segment slugs
- `articleHref()` in `lib/utils.ts` always generates the canonical clean URL

### Admin auth
- Supabase email/password session
- `app/(public)/admin/layout.tsx` checks session and redirects to `/login` if unauthenticated
- Admin status determined by `api/me` checking Supabase user metadata

### Article images
- Entirely optional. `articles.image_url` set → hero image under the article header, thumbnail in the
  `/articles` cards and the homepage stream/briefing lead, OG/`twitter:image` override, `Article`
  JSON-LD `image`, and an RSS `<enclosure>`. Null → every one of those falls back to exactly the
  previous, image-less rendering.
- Set it with the `ImageDropzone` field in `/admin/articles/[id]` (published) or `/admin/drafts/[id]`
  (before approving — the value is stored on the draft and copied to the article by the approve branch
  of `/api/drafts/[id]`). There is no URL text input: the field takes a dropped file, a click-to-browse
  pick, or a clipboard paste, and stores the resulting public URL.
- **Upload path** (`components/ImageDropzone.tsx` → `/api/uploads/article-image` → Supabase Storage):
  the route authenticates the admin session, ensures the public `images` bucket exists (creating it
  with the size/MIME limits from `lib/storage.ts` if missing), and returns a signed upload URL. The
  browser then PUTs the file straight to Supabase, so image bytes never cross the serverless function
  and are not bounded by its request body limit. Objects land at
  `articles/<yyyy>/<mm>/<random>-<name>.<ext>` — unique per upload, hence the one-year cache header. The
  prefix keeps them apart from the older hand-uploaded objects sitting at the bucket root.
- Limits live in `lib/storage.ts` (10 MB; JPG/PNG/WebP/AVIF/GIF — no SVG) and are mirrored onto the
  bucket itself, so Supabase enforces them independently of the client. `supabase/migrations/20260905_article_image_bucket.sql`
  pins those limits on the bucket.
- **Image library.** Under the dropzone, **Choose from library** opens a dropdown with a searchable grid
  of thumbnails of *every* image in the `images` bucket — the hand-uploaded root objects included — with
  a "used ×N" count, so a recurring logo (Google Translate, DeepL…) is picked rather than uploaded again.
  Picking just sets `image_url` to that object's public URL; nothing is copied.
- **No duplicate uploads.** Before uploading, `findDuplicate()` (`components/ImageLibrary.tsx`) checks the
  library for a byte-identical file (same size, then a byte compare of the candidates) and reuses it with a
  notice instead. Added 2026-10-02 after `googletranslate.png` (root) had been uploaded again as
  `articles/2026/10/…-googletranslate-1.png`; both copies still exist — clean up by hand if wanted.
- Removing an image clears `image_url` only; the stored object is left in place, since a draft and its
  published article can point at the same file.
- **Reports.** A monthly report is an article, so it uses the same field (in `/admin/articles/[id]`, or via
  `/admin/reports`) and gets the same hero + OG/Twitter image; `/reports/monthly` also shows it on the
  featured card and archive cards. Annual reports are hardcoded pages with no `articles` row, so their image
  is stored in `settings` (`lib/reports.ts`) and set from `/admin/reports`; the annual page renders it as a
  hero and OG/Twitter image, and `/reports` shows it on the report card. A new annual report must be added to
  `ANNUAL_REPORTS` and call `getReportImage(slug)` the way the 2026 page does.
- Legacy rows may still hold a third-party publisher URL — those keep rendering; only new images go to
  the bucket.
- **Thumbnail framing** (2026-11-26). The lead image is cropped in three places — homepage lead (16:10), story
  cards (16:9) and the article hero (16:8; 4:3 on phones) — and a centred crop can cut off the subject. The
  image field in `/admin/articles/[id]` and `/admin/drafts/[id]` (`ImageDropzone framing`) offers Centre /
  Left / Right / Top / Bottom / **Whole image**, with a live 16:10 preview. Whole image shows the picture
  uncropped over a blurred copy of itself (`.image-frame-fit` in `style.css`). The choice is stored as a
  `#frame=<value>` fragment on `image_url` (`lib/imageFrame.ts`) — no column, so it rides through drafts,
  `publish_editorial_draft` and `public_article_index` without a migration. `safeImageUrl()` strips it, so
  OG/Twitter, RSS and JSON-LD get the clean URL; only the three cropped renders read it (`imageFrameOf`).
  Picking or uploading a new image resets it to Centre.
- Rendered with plain `<img>`, not `next/image`: legacy sources are arbitrary publisher CDNs, and
  allowing them through the optimizer would mean opening `images.remotePatterns` to every host.
- `safeImageUrl()` in `lib/utils.ts` gates every render — http(s) or root-relative only, so a stray
  `javascript:`/`data:` value degrades to no image instead of reaching an `src`.

### LLM model
- `lib/openai.ts` sets the model (currently GPT-4o-mini) — do not hardcode model strings elsewhere
- Exception: podcast sources run on Gemini, with the model id in `podcast_config.model` (default `DEFAULT_PODCAST_MODEL` in `lib/podcastConfig.ts`) — see Podcasts

---

## Scheduled Jobs

Every scheduled task runs from **GitHub Actions** and calls a plain `CRON_SECRET`-authenticated API
route, so the scheduler is an implementation detail the route itself doesn't care about. **`vercel.json`
has no `crons` key** — Vercel only builds and serves:

| Schedule | Trigger | Purpose |
|---|---|---|
| Workdays (Mon–Fri) 10am, 1pm and 5pm Warsaw time | GitHub Actions `ingest.yml` | Three steps per run: POST `/api/scraped-sources/run` to regenerate every scrape source, POST `/api/ingest`, then POST `/api/podcasts/auto` in a loop for podcasts with Auto ticked (non-blocking). Three runs a day, each scheduled at both DST offsets (`0 8/9,11/12,15/16 * * 1-5` UTC) with a runtime guard picking the live one. Later steps process candidates, and match them against editor topics (`/api/research/process` `{stage:'topics'}`, non-blocking) |
| Manual only | `/admin` send button (or `workflow_dispatch` on `digest.yml`) | POST `/api/digest/send`. **No schedule since 2026-12-18 (owner's call): the owner sends every issue of The Weekly by hand.** Don't add a cron back without being asked. The workflow was also disabled in GitHub that day; re-enable it there to use its Run workflow button |
| `0 6,9,12,14,16 * * 1-5` Europe/Warsaw | **GitLab CI** (external `aparasion/rss-generator`, outside this repo) | Regenerates `https://aparasion.gitlab.io/rss-generator/rss/DeepL-Press-Releases.xml` — the one remaining feed not yet served by the embedded generator. Not part of the GitHub→Vercel setup; from ingest's side it is an ordinary feed URL |
| On-demand | `workflow_dispatch` on both GitHub workflows | Manual trigger from GitHub Actions UI |
| On-demand | `/admin` dashboard | Ingest (which refreshes the generated feeds first when it runs on GitHub) and the weekly digest (dry-run preview, then confirm to send) have manual buttons. The feed generator's own run buttons live only on `/admin/scraped-feeds` (dashboard row removed 2026-12-01 as redundant) |

GitHub Actions cron is UTC-only and ignores DST, so `ingest.yml` schedules **both** possible UTC offsets for each target local time (e.g. `0 11 * * 5` and `0 12 * * 5` for 1pm Friday) and a runtime guard decides which firing is live — the other is a no-op. This keeps each run pinned to local wall-clock time year-round instead of drifting an hour across the DST boundary.

The guard matches on the **current UTC offset** of the target zone (`TZ=... date +%z`, compared against the offset each cron entry was written for, keyed off `github.event.schedule`) rather than on the local hour. Actions can delay a scheduled run by hours under load, and a late-firing run would read the wrong local hour and skip every single time; the offset only flips twice a year, so a delayed run still resolves correctly. `workflow_dispatch` bypasses the guard entirely. `ingest.yml` reads `Europe/Warsaw`.

The feed generator needs no schedule of its own — it is a step inside `ingest.yml`, so it inherits that workflow's timing and DST guard.

The `CRON_SECRET` env var must be set in Vercel (Vercel attaches it as `Authorization: Bearer $CRON_SECRET` automatically on cron requests, and the API routes validate it the same way for manually-configured callers) and in the GitHub repository secrets (for the two workflows above to authenticate their own `curl` calls).

Nothing is scheduled on Vercel Cron. Its Hobby plan caps each job at once-per-day cadence and only GETs a
path, with no room for the DST guard or the two-step generator-then-ingest sequence — GitHub Actions has
both, and isn't rate-capped, so the feed generator moved into `ingest.yml` and `vercel.json` lost its
`crons` key entirely. Keep it that way: adding a Vercel cron back would re-split the schedule across two
systems.

Monthly reports are triggered manually from the admin dashboard.

### Manual ingest on GitHub (2026-12-01)

The **Run ingest** button on `/admin` and the **Ingest** / **Ingest batch N** buttons on `/admin/sources`
used to run collection and then Fact Flow matching as a loop driven by the browser tab
(`lib/manualResearch.ts`). Closing the tab, locking a phone or another run holding the research lock left
collected sources stuck at `processing_status = 'pending'` with no event or fact — the cause of the
"why did these sources produce no Fact Flow events" report on 2026-12-01. With `GITHUB_WORKFLOW_TOKEN` set,
`components/IngestButton.tsx` instead POSTs `/api/ingest/github`, which dispatches `ingest.yml` with the
chosen source ids, and the button polls the run (`lib/githubIngest.ts`) and links to it. The work happens
on GitHub, so it finishes regardless of the page, and Vercel does the same function calls it already did.
A scoped run (`sources` input set) skips the all-source feed refresh and podcast steps, and passes the ids
to `/api/ingest?sources=` and to `/api/research/process` as `source_ids`. The input is passed via env and
validated as UUIDs before use. Dispatched runs share the `research-ingest` concurrency group, so one started
while a scheduled run is in progress queues behind it. Manual starts are not subject to GitHub's schedule
delays (scheduled runs were starting 10–14 h late in late Nov 2026). Without the token, the old browser
path still runs. Podcast rows' Ingest button is unchanged.

---

### Jobs run on the runner (2026-12-06)

The Vercel Hobby account was paused in Dec 2026 for going over Active CPU (4h42m of 4h) and ISR writes. To keep
long jobs off Vercel, `ingest.yml` runs each step's **route handler itself on the GitHub Actions runner**:
`scripts/automation-call.sh` → `npx tsx scripts/run-route.ts <path> [body]`, which imports the route module
(`/api/scraped-sources/run`, `/api/ingest`, `/api/podcasts/auto`, `/api/research/process`) and calls `POST` with a
CRON_SECRET request. Same code, same JSON, no 300 s limit, and no Vercel CPU or memory. With
`LOCREPORT_OFFSITE_JOB=1`, `lib/revalidate.ts` collects paths instead of calling `revalidatePath` (there is no
Next cache on the runner); the runner sends them to `POST /api/revalidate` (CRON_SECRET, concrete paths only)
after each call, so publishes still appear at once. Route handlers' `console.log` goes to stderr there, because
the workflow reads the JSON answer from stdout.

This mode switches on when the repository has the secrets `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
and `OPENAI_API_KEY` (plus `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `GEMINI_API_KEY`, `RESEND_API_KEY`, `ADMIN_EMAIL`,
`DIGEST_FROM_EMAIL` for the parts that use them). Without them each step falls back to curling locreport.com.
A new job route must be added to `ROUTES` in `scripts/run-route.ts`. The weekly digest still runs on Vercel.

### Deploys (2026-12-06)

- `vercel.json` sets `git.deploymentEnabled.main = false`: merging to `main` does **not** deploy production.
  `.github/workflows/deploy.yml` runs nightly at 01:30 UTC, and if site files changed since the
  `vercel-deployed` tag, POSTs the `VERCEL_DEPLOY_HOOK` secret (a Vercel deploy hook for `main`) and moves the
  tag. **Run workflow** on it deploys at once; tick *force* to deploy even with no site change. Preview
  deploys of other branches are unchanged.
- `ignoreCommand` (`scripts/vercel-ignore-build.sh`) skips any build whose changes since the last deployment are
  only non-site files (`scripts/site-files.sh`: `.github/`, `tests/`, `docs/`, `supabase/`, `scripts/`, `*.md`).
  Any doubt builds. Production builds are never skipped (2026-12-29): they only start on purpose, and a redeploy of the
  same commit is how a changed Vercel environment variable goes live. It used to end as "Canceled by Ignored Build Step".

## Deployment Notes

The Vercel project (`aggreagators/locreport`, Hobby plan) sits on a **public** GitHub repo. On
2026-09-16 a production deploy — triggered by merging a PR whose commits were pushed by the Claude
Code GitHub App rather than the account owner directly — was **BLOCKED** with *"the commit author did
not have contributing access to the project... The Hobby Plan does not support collaboration for
private repositories."* A manual "Redeploy" click from the dashboard, by the account owner, hit the
same block. The repo was private at the time; it was switched to public the same day to test whether
that was the gate. See `https://vercel.com/docs/deployments/troubleshoot-project-collaboration#team-configuration`
(Vercel's own link for this error) if it recurs. If a production deploy blocks with this message
again on a Hobby-plan project, check repo visibility first before assuming the fix requires a paid
Pro upgrade.

---

## SEO Infrastructure

- **Metadata API:** Next.js metadata exports on every public page
- **OG image:** `/public/og-image.jpg` (1200×630)
- **Sitemap:** `app/sitemap.ts` → `/sitemap.xml` (1h ISR): static pages, the 13 signal pages, every directory company, and every
  article at its **canonical** `articleHref()` URL, paged past PostgREST's 1,000-row cap. Never list a legacy
  `/articles/YYYY/MM/DD/slug` path there: those 301, and on 2026-09-29 Search Console showed 650 of the 897
  migrated (date-slug) articles in "Crawled – currently not indexed" vs 87 of 347 clean-slug ones, while the sitemap
  listed the redirecting form and the page's canonical named the clean one. Legacy article lookups redirect with
  `permanentRedirect` (308) and tolerate Jekyll's collapsed hyphen runs (`chatbot-lets` → DB `chatbot---lets`).
  11 stories exist twice under different date prefixes; their shared clean URL serves the earliest copy
- **Indexing collapse (Nov 2026) — read before SEO work.** Search Console showed ~1,100 indexed pages in
  late August falling to 17 by mid-November, with ~1,550 "Crawled – currently not indexed". No manual action,
  server healthy (87% 200s, no 5xx), canonicals correct, and Google did not treat articles as copies of their
  sources. Google dropped pages it had already indexed without re-crawling them, and crawl stats showed
  Purpose 100% refresh / 0% discovery: a site-wide quality judgment, not a technical fault. Only a few
  authorised sources auto-publish (for Fact Flow); briefs and analysis are published by the editor, and
  briefs stay indexed (owner's call, 2026-11-25) — do not propose blanket noindex for briefs. The cleanup
  targets legacy debris instead: raw Google News items with " - Outlet" titles (some off-topic), Google
  Blog articles, pieces under 250 words and duplicate titles (`articles.noindex`, `docs/seo-cleanup.sql`
  section 5). Beyond that, the lever is fewer, longer, more original pieces, not SEO plumbing. The
  "Why this matters" bullet box was removed from articles for the same reason (it read as automated
  aggregation); `stripTakeaways()` hides stored ones at render. Audience tags (`affected_segments`) render as
  plain, deliberately non-linked labels — tag archive pages would be more thin URLs.
- **Sitemap scope:** only pages meant to rank. `/page/N/` listing pages are crawlable but not submitted, and
  `noindex` articles are excluded.
- **Robots:** `app/robots.ts` → `/robots.txt` (blocks crawlers from admin, api, CLAUDE.md, /subscribe pages)
- **RSS:** `/feed.xml` (all articles) + `/fact-flow/feed.xml` (facts); RSS alternate declared in root layout metadata
- **Permanent redirects:** `next.config.ts` and `vercel.json` preserve legacy Jekyll URLs and old route names:
  - `/compass` → the homepage tools panel. The former tool and company paths lead to their top-level equivalents.
  - `/market` → `/locstock`
  - `/tools/llm-pricing` → `/llm-pricing`
  - `/tools/directory` → `/directory`
  - `/research`, `/language-science` → `/articles`
  - `/language-science/:slug` → `/articles/:slug`
  - Legacy date-based paths `/articles/:year/:month/:day/:slug` → `/articles/:slug`
  - 8 specific article slug cleanups
- **GA4:** G-1KQKEEP1PL, loaded via `next/script` with `afterInteractive` strategy
- **Canonical URLs:** via `metadataBase: https://locreport.com`

---

## Common Tasks for AI Agents

### Add a new public page
1. Create `app/(public)/your-page/page.tsx`
2. Export `metadata` or `generateMetadata()` with title + description
3. Add link to `components/Nav.tsx` if it should appear in navigation

### Add a new API endpoint
1. Create `app/api/your-endpoint/route.ts`
2. Export named HTTP method handlers (`GET`, `POST`, etc.)
3. Use `createClient()` from `@/lib/supabase/server` for DB access

### Add a new signal
1. Edit `lib/signals.ts` — add to the `SIGNALS` array and update `SIGNAL_MAP`
2. No DB changes needed

### Modify LLM prompts
- Runtime editing: `/admin/prompts` UI → stored in `settings` table
- Code default: `lib/prompts.ts` → `DEFAULT_INDUSTRY_PROMPT` / `DEFAULT_EXTRACTOR_PROMPT`
- **Plain-prose rules (2026-12-16, owner's call).** `NATURAL_PROSE_GUIDANCE` in `lib/prompts.ts` condenses Wikipedia's
  "Signs of AI writing" (banned puffery words, "serves as" for "is", inflated significance, trailing "-ing" commentary,
  vague attribution, "not X but Y", reflexive threes, summary endings, bold inline headers, heavy em dashes). It rides in
  `EDITORIAL_STYLE_GUIDANCE` with the citation wording and is appended at call time to every article writer (compose,
  re-run, source-based compositions, monthly briefing, podcast write-up), so it covers saved `/admin/prompts` versions
  in the same single call. Edit it in code, not in the DB, and don't add it to a saved prompt as well (it would repeat).

### Change the design system
- Color/typography tokens: `assets/css/style.css`
- Component primitives: `components/ui/`
- Do NOT modify TailwindCSS config directly — use CSS variables

### Update static data (directory, LLM pricing)
- `lib/data/directory.ts`, `lib/data/llm-pricing.ts`
- These are hardcoded TypeScript arrays — edit the file directly

### Add a feed-generator scrape source (a site with no usable RSS feed)
1. `/admin/scraped-feeds` → Add feed: name, type (`html` or `rss`), the URL to scrape, optional **ingest
   keywords**, and a JSON config (CSS selectors for `html`; `contentFilter` keywords for either) — see
   `lib/feedGenerator.ts` for the selector/filter semantics
2. Click **Run now** and confirm a **non-zero item count** — `success` alone only means the fetch worked
3. Click **Add to Sources** on the feed. That creates the `rss_sources` row pointing at `/api/feeds/<name>`
   and copies the ingest keywords across. Until this step, the feed is generated but nothing reads it — the
   row badge shows `not in Sources` and a banner counts unlinked feeds

**Two kinds of keyword filter, easy to confuse:**
- `scraped_sources.keywords` — the *ingest* filter. Copied to `rss_sources.keywords` by Add to Sources, then
  applied by `/api/ingest` against each item's title + fetched article text.
- `scraped_sources.content_filter.keywords` — the *generation* filter. Drops items while the feed is being
  built, optionally fetching each article (`checkFullContent`) and memoising verdicts in `classified_links`.

---

## What NOT To Do

- Do not expose `SUPABASE_SERVICE_ROLE_KEY` in client-side code
- Do not add `use client` to pages that can be Server Components — prefer server-side data fetching
- Do not insert directly to the `articles` table from anywhere except `lib/publish.ts` → `approveDraft()`.
  Auto-publishing a trusted source (see Auto-Publish) means calling that function automatically instead of
  leaving the draft pending — it must never mean a second, parallel article-creation code path that could
  drift from what a human approval does (fact promotion, embedding, cache revalidation)
- Do not hardcode the OpenAI model string — check `lib/openai.ts` for the current model reference
- Do not add cron jobs to `vercel.json` — all scheduling belongs in `.github/workflows/` (see Scheduled Jobs)
- Do not create a `/language-science` page — that route is permanently redirected to `/articles`

### Optional article citations

Article body citations are optional in both source-based generation and publication. `validateSourceCitations` only requires at least one selected source, and is skipped for an article resting on the editor's own evidence alone; body links may point anywhere, including sources beyond the selected evidence (owner's call, 2026-12-08 — it used to fail generation and publishing with "Generated article cites a source outside the selected evidence"). The prompts still tell the model to copy supplied URLs exactly and never invent one. Selected source URLs remain attached through `finish_composition_generation` and `publish_editorial_draft` even when body links are omitted, preserving evidence provenance and Fact Flow links. Default industry and synthesis prompts allow articles without citations; factual grounding and accurate attribution of claims and quotes still apply.

### Brief source credit

A brief (`content_type='brief'`) is publishable when it has one valid original source URL and has at most 450
words, with no minimum since 2026-12-29 because the floor made the writer pad thin news (`validateEditorialProtocol` in `lib/editorialProtocol.ts`; a closing Sources line is left out of the
count). **Neither the opening paragraph nor a closing `*Sources: [Source Name](url)*` line has to credit the
source** — the opening-link rule was removed on 2026-11-26 after it blocked a re-run Signal Room podcast brief,
and the closing-line rule ("End the brief with *Sources: …*") on 2026-12-08, both at the owner's request. URLs
are compared by `sourceKey()`, so `www.`, a trailing slash, tracking parameters and `youtu.be/ID` vs
`youtube.com/watch?v=ID` count as the same source. Re-run and compose still call `ensureBriefSourcing()` to add the
Sources line when the model omits it, as a courtesy rather than a publishing requirement (a podcast brief credits the show name); it never edits the opening.

### Editorial titles and independent Fact Flow processing

Source-based generation preserves a nonempty composition title in the draft title, H1 and slug. The AI title is used only when the brief title is blank. Scheduled ingest, podcast collection, and event processing use explicit non-cancellation conditions so a failed feed refresh or ingest does not skip processing already saved evidence. Earlier failures remain visible in the workflow result. A site that answers HTTP 403 (it refuses our server, run after run) or HTTP 429 (too many requests, clears by itself) is only a `::warning::` since 2026-12-29, unless every feed or source failed; any other error still turns the run red.

### Article publication metadata types

Apply `supabase/migrations/20261115_publication_metadata_types.sql` after the research-publications migration. It replaces `publish_editorial_draft` so classification arrays are populated using the deployed `articles` row type, supporting JSONB and legacy PostgreSQL arrays without changing stored data or column types. The database fixture uses JSONB for `business_implications`; regression tests also exercise text-array and JSONB metadata layouts. Existing drafts can be retried without regeneration after applying the repair.

### Fact Flow admin loading

`lib/adminFacts.ts` reads facts and resolves article links with an explicit ID lookup rather than an inferred PostgREST relationship. Query failures are displayed in `/admin/fact-flow` as errors, never converted to an empty list; missing research-publication columns include the required migration filename. The admin opens on pending facts and loads each other status when its filter is opened. Source candidates are separate research evidence; they appear here only after processing creates a fact.

## Claim-first articles (2026-12-29)

An analysis argues ONE claim, and the claim is the editor's (owner's call, after generated analyses kept concluding
"find the balance"). `/admin/candidates/compositions/[id]` (**Create article**) requires **Your claim**, **Seen
first-hand** (`personal_experience`) and **Best argument against you**, plus at least one pool source or **Your own
evidence** (`briefGaps` in `lib/compositionBrief.ts`, enforced again by the generate route). Never prefill these with
model text. The only prefill is a My topics brief of ≤300 characters, which the editor wrote.
- `lib/synthesis.ts` leads with the claim, puts the counterargument in its own passage, and says in the sentence when a
  figure comes from a company selling the product.
- `lib/claimCheck.ts` + `/api/compositions/[id]/check` (gpt-4o, advice only, not stored) argues with the claim. The
  first Generate press runs it; a weak claim stops once, then **Generate anyway**.
- `own_evidence` is private: it goes to the writer only, never into `drafts.extracted_facts`, the evidence pool or Fact
  Flow. Up to 5 links in it are fetched when checking and generating (`lib/ownEvidence.ts`).
- **Start from your claim** creates a composition with no sources (migration `20261230_claim_first_compositions.sql`).
- The evidence pool is a library: `GET /api/candidates?q=` searches every collected source (title, publisher, evidence;
  word starts, all terms), used by the pool page and the picker on Create article.
- **Suggested articles was removed completely.** Don't bring back model-written angles or pitches. `story_groups` and
  `candidate_group_edges()` remain in the database, unused.

## Editor Topics (My topics)

The **My topics** section of `/admin/claims` lets the editor propose a topic (title, what they want to say,
optional key terms, optional ready email) and leaves gathering the evidence to the pipeline. It is separate
from Create article: a topic is the editor's angle and accumulates sources over time before writing starts.
Topics only search the existing candidate pool — no per-topic web or
Google News search. Nothing is generated or published until the editor starts a composition.

How matching works (`lib/editorialTopics.ts` pure logic, `lib/topicMatching.ts` DB + model calls,
migration `20261201_editorial_topics.sql`):
- On create/edit the model writes 3–5 **probes** — descriptions of the evidence the article would need —
  stored with embeddings in `editorial_topic_probes`. Candidates are compared against probes, not the brief:
  an opinionated brief and a news report embed far apart even when the report is exactly what it needs.
- `topic_shortlist()` (SQL, exact scan) returns unjudged ready candidates with similarity ≥ 0.4 to any probe,
  honouring key terms (a source must mention at least one). Every status except set-aside qualifies.
- One gpt-4o-mini call judges each shortlist of ≤12: relevance 0–3, role (supports / contradicts / data /
  context) and a one-line contribution. Every (topic, candidate) pair is judged once and stored in
  `topic_matches`, including irrelevant ones, so nothing is paid for twice. Editing the brief bumps
  `brief_version` and drops only unreviewed (`suggested`) judgements; accept/reject decisions are kept.
- Each scheduled ingest runs one batch per open topic (`matchOpenTopics`, oldest-checked first, 200 s
  budget). Creating a topic or **Find more sources now** runs up to four batches immediately.
- **Readiness is deterministic** (`topicReadiness`): ≥3 independent sources (reports of the same
  `event_id` count once) from ≥2 publishers, counting relevance ≥2 or editor-accepted matches. The topic
  moves between `watching` and `ready` automatically; `paused`/`closed` are the editor's. The admin nav
  shows a badge with the ready count, and an opted-in topic emails `ADMIN_EMAIL` once (`notified_at`).
- **Start article** preselects accepted matches (else the strongest useful ones, max 8) and hands the
  brief, every source contribution and the remaining gaps to the normal composition flow.

**Used sources stay usable (owner's call, 2026-11-25).** A source used in a published article is
evidence for further ones: `reserve_composition`/`replace_composition_sources` accept `used` as well as
`available`, and releasing a reservation restores `used` (via `released_candidate_status`) rather than
`available`, so that history survives. A source reserved by an unfinished composition is still exclusive.
The old manual "Reuse in another article" button is gone.

