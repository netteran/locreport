import { createServiceClient } from '@/lib/supabase/server'
import { required } from '@/lib/supabase/required'
import { FEATURED_KEY, parseFeatured } from '@/lib/directoryFeatured'

/**
 * Throws when the read fails: /directory is cached for a week, and an empty
 * list here would swap the featured companies for placeholders until then.
 */
export async function readFeatured(): Promise<string[]> {
  const row = required(
    await createServiceClient().from('settings').select('value').eq('key', FEATURED_KEY).maybeSingle(),
    'Featured companies'
  )
  return parseFeatured(row?.value)
}

export async function writeFeatured(slugs: string[]): Promise<void> {
  const { error } = await createServiceClient()
    .from('settings').upsert({ key: FEATURED_KEY, value: JSON.stringify(slugs) }, { onConflict: 'key' })
  if (error) throw new Error(`Featured companies could not be saved: ${error.message}`)
}
