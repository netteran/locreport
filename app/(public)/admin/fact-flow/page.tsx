import { createServiceClient } from '@/lib/supabase/server'
import { AdminOperations } from '@/components/AdminOperations'
import { FactFlowAdmin } from './FactFlowAdmin'
import { countAdminFacts, loadAdminFacts } from '@/lib/adminFacts'

export const dynamic = 'force-dynamic'

export default async function AdminFactFlowPage() {
  try {
    const client = createServiceClient()
    const [facts, counts] = await Promise.all([loadAdminFacts(client, { status: 'pending' }), countAdminFacts(client)])
    return <><FactFlowAdmin initialFacts={facts} initialCounts={counts} /><details className="admin-maintenance"><summary>Fact Flow maintenance</summary><AdminOperations area="facts" /></details></>
  } catch (error) {
    return <div>
      <h1 className="text-2xl font-bold mb-4">Fact Flow</h1>
      <p role="alert" className="text-red-600">
        {error instanceof Error ? error.message : 'Could not load Fact Flow.'}
      </p>
      <p className="mt-3 text-sm">Reload this page after resolving the error. Facts have not been changed.</p>
    </div>
  }
}
