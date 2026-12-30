import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from '@/lib/session/get-server-session'
import { getHostingProviderAdapter } from '@/lib/hosting'

export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const session = await getServerSession()
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const { id } = await context.params
    const provider = getHostingProviderAdapter()
    if (!provider.getDeployment) {
      return NextResponse.json(
        { error: 'The selected hosting provider does not support deployment status lookup' },
        { status: 501 },
      )
    }
    const deployment = await provider.getDeployment(id)
    return NextResponse.json({ deployment }, { status: 200 })
  } catch (error) {
    console.error('[deployments/cloudflare] status lookup failed', error instanceof Error ? error.message : String(error))
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Deployment status unavailable' },
      { status: 503 },
    )
  }
}
