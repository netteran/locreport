import { createServiceClient } from '@/lib/supabase/server'
import { ArticleList } from './ArticleList'
import { AdminOperations } from '@/components/AdminOperations'

export const dynamic = 'force-dynamic'

export default async function AdminArticlesPage() {
  const supabase = createServiceClient()
  const { data: articles } = await supabase
    .from('articles')
    .select('id, title, slug, excerpt, published_at, article_type, content_type, content_slug, publisher')
    .order('published_at', { ascending: false })

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6" style={{ color: 'var(--text)' }}>Published Articles</h1>
      <div className="max-w-[760px]">
        <ArticleList articles={articles ?? []} />
      </div>
      <details className="admin-maintenance"><summary>Article maintenance</summary><AdminOperations area="articles" /></details>
    </div>
  )
}
