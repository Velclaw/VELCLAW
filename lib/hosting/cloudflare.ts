import type { HostingDeploymentInput, HostingDeploymentResult, HostingProviderAdapter } from './providers'

type CloudflareEnvelope<T> = { success: boolean; errors?: Array<{ message?: string }>; result: T }
type CloudflareBuild = {
  build_uuid?: string
  build_outcome?: 'success' | 'fail' | 'skipped' | 'cancelled' | 'terminated' | null
  status?: 'queued' | 'initializing' | 'running' | 'stopped'
  preview_url?: string
}
type CloudflareBuildLog = { message?: string; timestamp?: string; level?: string }

const OPECLAX_REPOSITORY = 'https://github.com/zskbot/OPECLAX.AI'
const OPECLAX_BRANCH = 'feat/opeclax-cloudflare-preview'

function normalizedRepo(value: string) {
  return value
    .trim()
    .replace(/\.git$/i, '')
    .replace(/\/$/, '')
    .toLowerCase()
}

function mapStatus(build: CloudflareBuild): HostingDeploymentResult['status'] {
  if (build.build_outcome === 'success') return 'ready'
  if (build.build_outcome === 'fail' || build.build_outcome === 'cancelled' || build.build_outcome === 'terminated')
    return 'failed'
  if (build.status === 'queued' || build.status === 'initializing') return 'queued'
  if (build.status === 'stopped') return 'failed'
  return 'building'
}

export class CloudflareWorkersBuildsProvider implements HostingProviderAdapter {
  readonly name = 'cloudflare' as const

  private config() {
    const accountId = process.env.CLOUDFLARE_ACCOUNT_ID || ''
    const apiToken = process.env.CLOUDFLARE_API_TOKEN || ''
    const scriptTag = process.env.CLOUDFLARE_WORKER_SCRIPT_TAG || ''
    if (!accountId || !apiToken || !scriptTag) {
      throw new Error('CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN and CLOUDFLARE_WORKER_SCRIPT_TAG are required')
    }
    return { accountId, apiToken, scriptTag }
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const { accountId, apiToken } = this.config()
    const headers = new Headers(init?.headers)
    headers.set('Authorization', `Bearer ${apiToken}`)
    headers.set('Accept', 'application/json')
    if (init?.body) headers.set('Content-Type', 'application/json')
    const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}${path}`, {
      ...init,
      headers,
      cache: 'no-store',
    })
    const payload = (await response.json().catch(() => null)) as CloudflareEnvelope<T> | null
    if (!response.ok || !payload?.success) {
      const reason = payload?.errors
        ?.map((item) => item.message)
        .filter(Boolean)
        .join('; ')
      throw new Error(`Cloudflare Workers Builds API failed (${response.status}): ${reason || 'request failed'}`)
    }
    return payload.result
  }

  async createDeployment(input: HostingDeploymentInput): Promise<HostingDeploymentResult> {
    const { scriptTag } = this.config()
    if (normalizedRepo(input.repoUrl) !== normalizedRepo(OPECLAX_REPOSITORY)) {
      throw new Error('Cloudflare Preview provider is restricted to zskbot/OPECLAX.AI')
    }
    if (input.branch !== OPECLAX_BRANCH) {
      throw new Error(`Cloudflare Preview provider only accepts branch ${OPECLAX_BRANCH}`)
    }
    if (!input.commitSha || !/^[0-9a-f]{40}$/i.test(input.commitSha)) {
      throw new Error('A full 40-character commit SHA is required for reproducible Preview builds')
    }
    if (input.customDomain) {
      throw new Error('Custom domains are disabled for the OPECLAX Preview provider')
    }

    const previews = await this.request<Array<{ preview_id: string; branch: string }>>(
      `/builds/workers/${encodeURIComponent(scriptTag)}/previews`,
    )
    const preview = previews.find((item) => item.branch === OPECLAX_BRANCH)
    if (!preview?.preview_id) {
      throw new Error(
        'Cloudflare Preview for feat/opeclax-cloudflare-preview is not registered; enable Workers Builds Previews first',
      )
    }
    const build = await this.request<CloudflareBuild>(
      `/builds/workers/${encodeURIComponent(scriptTag)}/previews/${encodeURIComponent(preview.preview_id)}/builds`,
      { method: 'POST', body: JSON.stringify({ commit_hash: input.commitSha }) },
    )
    const id = build.build_uuid
    if (!id) throw new Error('Cloudflare did not return a build UUID')
    return { provider: 'cloudflare', externalId: id, url: null, status: mapStatus(build), logs: [] }
  }

  async getDeployment(externalId: string): Promise<HostingDeploymentResult> {
    if (!/^[0-9a-f-]{36}$/i.test(externalId)) throw new Error('Invalid Cloudflare build UUID')
    const build = await this.request<CloudflareBuild>(`/builds/builds/${encodeURIComponent(externalId)}`)
    const logs = await this.request<CloudflareBuildLog[] | { logs?: CloudflareBuildLog[] }>(
      `/builds/builds/${encodeURIComponent(externalId)}/logs`,
    ).catch(() => [])
    const entries = Array.isArray(logs) ? logs : logs.logs || []
    return {
      provider: 'cloudflare',
      externalId,
      url: build.preview_url || null,
      status: mapStatus(build),
      logs: entries
        .map((entry) => [entry.timestamp, entry.level, entry.message].filter(Boolean).join(' '))
        .filter(Boolean)
        .slice(-200),
    }
  }
}
