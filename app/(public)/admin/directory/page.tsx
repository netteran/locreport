'use client'
import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'
import { CATEGORY_SHORT, DIRECTORY_CATEGORIES, type DirectoryEntry } from '@/lib/data/directory'
import { FEATURED_LIMIT } from '@/lib/directoryFeatured'
import { LogoUpload } from './LogoUpload'

const CATEGORIES = DIRECTORY_CATEGORIES

const CAT_DISPLAY = CATEGORY_SHORT

const EMPTY_FORM = {
  name: '',
  slug: '',
  category: 'tms',
  website: '',
  description: '',
  long_description: '',
  founded: '',
  hq: '',
  address: '',
  type: '',
  tags: '',
  logo_url: '',
}

type FormState = typeof EMPTY_FORM

// Lets the editor type "example.com"; the field still needs a full URL.
function withScheme(url: string) {
  const trimmed = url.trim()
  if (!trimmed || /^[a-z][a-z\d+.-]*:/i.test(trimmed)) return trimmed
  return `https://${trimmed.replace(/^\/+/, '')}`
}

function slugify(name: string) {
  return name
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80)
}

export default function AdminDirectoryPage() {
  const searchParams = useSearchParams()
  const [entries, setEntries] = useState<DirectoryEntry[]>([])
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [editingSlug, setEditingSlug] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [isDbBacked, setIsDbBacked] = useState(false)
  const [search, setSearch] = useState('')
  const [filterCat, setFilterCat] = useState('all')
  // null until loaded: the checkboxes stay disabled rather than showing a guess.
  const [featured, setFeatured] = useState<string[] | null>(null)
  const [featuring, setFeaturing] = useState(false)
  const [featuredError, setFeaturedError] = useState('')

  useEffect(() => {
    fetch('/api/admin/featured-companies')
      .then(async res => {
        const data = await res.json()
        if (!res.ok) throw new Error(data.error)
        setFeatured(data.slugs)
      })
      .catch(() => setFeaturedError('Could not load which companies are featured. Reload the page to try again.'))
  }, [])

  async function toggleFeature(slug: string, on: boolean) {
    setFeaturing(true)
    setFeaturedError('')
    try {
      const res = await fetch('/api/admin/featured-companies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, featured: on }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setFeatured(data.slugs)
    } catch (err) {
      setFeaturedError((err instanceof Error && err.message) || 'Could not save the change.')
    }
    setFeaturing(false)
  }

  const load = useCallback(async () => {
    const res = await fetch('/api/directory')
    const data: DirectoryEntry[] = await res.json()
    setEntries(data)
    if (data.length > 0 && data[0].id && /^[0-9a-f-]{36}$/.test(data[0].id)) {
      setIsDbBacked(true)
    }
    // Auto-open entry for editing if ?edit=slug is in the URL
    const editSlug = searchParams?.get('edit')
    if (editSlug) {
      const target = data.find(e => e.slug === editSlug)
      if (target) {
        setEditingSlug(target.slug)
        setForm({
          name: target.name,
          slug: target.slug,
          category: target.category,
          website: target.website,
          description: target.description,
          long_description: target.long_description || '',
          founded: String(target.founded),
          hq: target.hq,
          address: target.address || '',
          type: target.type,
          tags: (target.tags || []).join(', '),
          logo_url: target.logo_url || '',
        })
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }
    }
  }, [searchParams])

  useEffect(() => { load() }, [load])

  function set(field: keyof FormState, value: string) {
    setForm(prev => {
      const updated = { ...prev, [field]: value }
      if (field === 'name' && !editingSlug) {
        updated.slug = slugify(value)
      }
      return updated
    })
  }

  function startEdit(entry: DirectoryEntry) {
    setEditingSlug(entry.slug)
    setForm({
      name: entry.name,
      slug: entry.slug,
      category: entry.category,
      website: entry.website,
      description: entry.description,
      long_description: entry.long_description || '',
      founded: String(entry.founded),
      hq: entry.hq,
      address: entry.address || '',
      type: entry.type,
      tags: (entry.tags || []).join(', '),
      logo_url: entry.logo_url || '',
    })
    setMessage('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function cancelEdit() {
    setEditingSlug(null)
    setForm(EMPTY_FORM)
    setMessage('')
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name || !form.website) return
    setSaving(true)
    setMessage('')

    const payload = {
      ...form,
      website: withScheme(form.website),
      founded: form.founded ? parseInt(form.founded, 10) : null,
      tags: form.tags.split(',').map(t => t.trim()).filter(Boolean),
    }

    let res: Response
    if (editingSlug) {
      res = await fetch(`/api/directory/${editingSlug}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
    } else {
      res = await fetch('/api/directory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
    }

    if (res.ok) {
      setMessage(editingSlug ? 'Entry updated.' : 'Entry added.')
      setIsDbBacked(true)
      setEditingSlug(null)
      // A renamed company keeps its place under the new slug.
      const newSlug = payload.slug
      setFeatured(prev => prev && prev.map(s => (s === editingSlug ? newSlug : s)))
      setForm(EMPTY_FORM)
      load()
    } else {
      const err = await res.json()
      setMessage(err.error ?? 'Failed to save entry.')
    }
    setSaving(false)
  }

  async function remove(slug: string, name: string) {
    if (!confirm(`Delete "${name}" from the directory?`)) return
    await fetch(`/api/directory/${slug}`, { method: 'DELETE' })
    load()
  }

  const knownTypes = Array.from(new Set(entries.map(e => e.type?.trim()).filter((t): t is string => !!t))).sort()

  const featuredCompanies = (featured ?? []).flatMap(slug => entries.find(e => e.slug === slug) ?? [])
  const placesFull = featuredCompanies.length >= FEATURED_LIMIT
  const isFeatured = (slug: string) => featuredCompanies.some(e => e.slug === slug)

  const filtered = entries.filter(e => {
    const matchesCat = filterCat === 'all' || e.category === filterCat
    const matchesSearch = !search.trim() ||
      e.name.toLowerCase().includes(search.toLowerCase()) ||
      e.description.toLowerCase().includes(search.toLowerCase())
    return matchesCat && matchesSearch
  }).sort((a, b) => Number(isFeatured(b.slug)) - Number(isFeatured(a.slug)))

  const selectStyle = {
    width: '100%',
    borderRadius: 8,
    padding: '10px 12px',
    fontSize: '0.875rem',
    fontFamily: 'inherit',
    background: 'var(--surface)',
    border: '1px solid var(--border)',
    color: 'var(--text)',
    outline: 'none',
  }

  return (
    <div>
      <header className="admin-directory-heading">
        <h1 className="text-2xl font-bold" style={{ color: 'var(--text)' }}>Directory</h1>
        <Link
          href="/directory"
          target="_blank"
          className="text-sm underline underline-offset-2"
          style={{ color: 'var(--muted)' }}
        >
          View public page →
        </Link>
      </header>

      {!isDbBacked && entries.length > 0 && (
        <div className="mb-6 rounded-lg px-4 py-3 text-sm" style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border)', color: 'var(--muted)' }}>
          Showing static data. Entries you add here are stored in the database. To enable full CRUD, create a <code>directory</code> table in Supabase matching the DirectoryEntry schema.
        </div>
      )}

      <div className="admin-directory-stack">
        <section aria-labelledby="directory-form-title">
          <div className="admin-directory-form-heading">
            <h2 id="directory-form-title">
              {editingSlug ? `Editing ${form.name}` : 'Add company'}
            </h2>
            <span><b aria-hidden="true">*</b> Required</span>
          </div>
          <form onSubmit={submit} className="admin-directory-form">
            <div className="admin-directory-identity">
              <LogoUpload
                slug={form.slug}
                currentUrl={form.logo_url || undefined}
                onUploaded={url => set('logo_url', url)}
              />
              <div className="admin-directory-grid">
                <div className="admin-directory-field admin-directory-field--wide">
                  <span className="admin-directory-label-row">
                    <label htmlFor="directory-name">Company or tool name <b aria-hidden="true">*</b></label>
                    {form.slug && <small className="admin-directory-hint" id="directory-slug-preview">/directory/{form.slug}</small>}
                  </span>
                  <Input
                    id="directory-name"
                    placeholder="e.g. Acme Translate"
                    value={form.name}
                    onChange={e => set('name', e.target.value)}
                    aria-describedby={form.slug ? 'directory-slug-preview' : undefined}
                    autoComplete="off"
                    required
                  />
                </div>
                <label className="admin-directory-field admin-directory-field--wide">
                  <span>Website <b aria-hidden="true">*</b></span>
                  <Input
                    inputMode="url"
                    placeholder="example.com (https:// is added)"
                    value={form.website}
                    onChange={e => set('website', e.target.value)}
                    onBlur={e => set('website', withScheme(e.target.value))}
                    autoComplete="off"
                    required
                  />
                </label>
                <label className="admin-directory-field">
                  <span>Category</span>
                  <select value={form.category} onChange={e => set('category', e.target.value)}>
                    {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                </label>
                <label className="admin-directory-field">
                  <span>Type</span>
                  <Input
                    placeholder="e.g. SaaS, LSP"
                    list="directory-types"
                    value={form.type}
                    onChange={e => set('type', e.target.value)}
                  />
                  <datalist id="directory-types">
                    {knownTypes.map(t => <option key={t} value={t} />)}
                  </datalist>
                </label>
                <label className="admin-directory-field">
                  <span>Headquarters</span>
                  <Input
                    placeholder="e.g. Berlin, Germany"
                    value={form.hq}
                    onChange={e => set('hq', e.target.value)}
                  />
                </label>
                <label className="admin-directory-field">
                  <span>Founded year</span>
                  <Input
                    type="number"
                    inputMode="numeric"
                    max={new Date().getFullYear()}
                    placeholder="e.g. 2012"
                    value={form.founded}
                    onChange={e => set('founded', e.target.value)}
                  />
                </label>
              </div>
            </div>

            <div className="admin-directory-descriptions">
              <div className="admin-directory-field">
                <span className="admin-directory-label-row">
                  <label htmlFor="directory-description">Listing description <b aria-hidden="true">*</b></label>
                  <small className="admin-directory-count" >{form.description.trim().length} characters</small>
                </span>
                <textarea
                  id="directory-description"
                  value={form.description}
                  onChange={e => set('description', e.target.value)}
                  placeholder="One or two sentences for the directory card."
                  rows={3}
                  required
                />
              </div>
              <div className="admin-directory-field">
                <span className="admin-directory-label-row">
                  <label htmlFor="directory-long-description">Profile description</label>
                  <small className="admin-directory-count">Optional</small>
                </span>
                <textarea
                  id="directory-long-description"
                  value={form.long_description}
                  onChange={e => set('long_description', e.target.value)}
                  placeholder="A fuller paragraph for the company page and The Weekly."
                  rows={3}
                />
              </div>
            </div>

            <details className="admin-directory-details">
              <summary>
                More options
                <span>URL slug, address, tags</span>
              </summary>
              <div className="admin-directory-details-fields">
                <div className="admin-directory-field">
                  <label htmlFor="directory-slug">URL slug</label>
                  <div className="admin-directory-prefixed">
                    <span aria-hidden="true">/directory/</span>
                    <Input
                      id="directory-slug"
                      placeholder="generated-from-the-name"
                      value={form.slug}
                      onChange={e => set('slug', e.target.value)}
                    />
                  </div>
                </div>
                <label className="admin-directory-field">
                  <span>Full address</span>
                  <Input
                    placeholder="Street, city, country"
                    value={form.address}
                    onChange={e => set('address', e.target.value)}
                  />
                </label>
                <label className="admin-directory-field">
                  <span>Tags</span>
                  <Input
                    placeholder="Comma-separated, e.g. tms, api"
                    value={form.tags}
                    onChange={e => set('tags', e.target.value)}
                  />
                </label>
              </div>
            </details>

            <div className="admin-directory-form-footer">
              {message && (
                <p role="status" data-ok={message.includes('added') || message.includes('updated')}>
                  {message}
                </p>
              )}
              <div className="admin-directory-form-actions">
                {editingSlug && (
                  <Button type="button" variant="secondary" onClick={cancelEdit}>
                    Cancel
                  </Button>
                )}
                <Button type="submit" disabled={saving}>
                  {saving ? 'Saving…' : editingSlug ? 'Update company' : 'Add company'}
                </Button>
              </div>
            </div>
          </form>
        </section>

        <section className="admin-directory-entries" aria-label="Directory entries">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-medium uppercase tracking-wide" style={{ color: 'var(--muted)' }}>
              {filtered.length} of {entries.length} entries
            </h2>
            <div className="flex gap-2">
              <select
                style={{ ...selectStyle, width: 'auto', padding: '6px 10px', fontSize: '0.78rem' }}
                value={filterCat}
                onChange={e => setFilterCat(e.target.value)}
              >
                <option value="all">All categories</option>
                {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </div>
          </div>
          <div className="mb-3">
            <input
              type="text"
              placeholder="Search entries…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{ ...selectStyle, padding: '8px 12px' }}
            />
          </div>
          {featured && (
            <p className="admin-directory-featured">
              <b>Featured on top: {featuredCompanies.length} of {FEATURED_LIMIT}.</b>{' '}
              {featuredCompanies.length > 0 && `${featuredCompanies.map(e => e.name).join(' and ')}. `}
              {placesFull ? 'Untick one to feature another company.' : 'Empty places show a placeholder on the public page.'}
            </p>
          )}
          {featuredError && <p role="alert" className="admin-directory-featured" data-error="true">{featuredError}</p>}
          <div className="flex flex-col gap-2" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
            {filtered.map(entry => (
              <Card key={entry.slug || entry.name} className="p-3">
                <div className="flex items-start justify-between gap-3">
                  {entry.logo_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={entry.logo_url} alt="" style={{ width: 32, height: 32, objectFit: 'contain', borderRadius: 4, border: '1px solid var(--border)', padding: 2, background: 'var(--surface)', flexShrink: 0 }} />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-sm" style={{ color: 'var(--text)' }}>{entry.name}</p>
                      <span style={{
                        fontSize: '0.6rem', fontWeight: 700, padding: '1px 6px',
                        borderRadius: 100, background: 'var(--accent-soft)', color: 'var(--accent)',
                        textTransform: 'uppercase', letterSpacing: '0.05em',
                      }}>
                        {CAT_DISPLAY[entry.category] ?? entry.category}
                      </span>
                    </div>
                    <p className="text-xs mt-0.5 truncate" style={{ color: 'var(--muted)' }}>{entry.hq} · {entry.type}</p>
                    <p className="text-xs mt-0.5 line-clamp-2" style={{ color: 'var(--muted)' }}>{entry.description}</p>
                    <div className="flex items-center flex-wrap gap-x-4 gap-y-1 mt-1.5">
                      <label className="admin-directory-feature">
                        <input
                          type="checkbox"
                          checked={isFeatured(entry.slug)}
                          disabled={!featured || featuring || (placesFull && !isFeatured(entry.slug))}
                          onChange={e => toggleFeature(entry.slug, e.target.checked)}
                          aria-label={`Feature ${entry.name} on top`}
                        />
                        Feature on top
                      </label>
                      <Link
                        href={`/directory/${entry.slug || entry.name.toLowerCase().replace(/\s+/g, '-')}`}
                        target="_blank"
                        className="text-xs underline underline-offset-1"
                        style={{ color: 'var(--accent)' }}
                      >
                        View page
                      </Link>
                    </div>
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    <Button size="sm" variant="secondary" onClick={() => startEdit(entry)}>
                      Edit
                    </Button>
                    {isDbBacked && (
                      <Button size="sm" variant="danger" onClick={() => remove(entry.slug, entry.name)}>
                        Del
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
