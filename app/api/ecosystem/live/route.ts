import { NextResponse } from 'next/server'
import { getServerSession } from '@/lib/session/get-server-session'
import { getOctokit } from '@/lib/github/client'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const PROJECTS = [
  { id: 'velclaw', repo: 'Velclaw/VELCLAW' },
  { id: 'opeclax', repo: 'zskbot/OPECLAX.AI' },
  { id: 'okk', repo: 'WebSandBox/www.okk.ai' },
  { id: 'ocodejs', repo: 'zskbot/ocodejs-cli' },
  { id: 'autobot', repo: 'WebSandBox/autobot' },
] as const

const CLOUDFLARE_ACCOUNTS = [
  { id: process.env.CLOUDFLARE_ACCOUNT_ID_PRIMARY || 'f9b95733a2be8ca3c74ae17151cd4e30', label: 'Primary' },
  { id: process.env.CLOUDFLARE_ACCOUNT_ID_AUTOBOT || 'a5dceea69760dfd41a3e906bd598a219', label: 'AutoBot' },
] as const

type CiStatus = 'passing' | 'failing' | 'pending' | 'unknown'

async function getProjectData(octokit: Awaited<ReturnType<typeof getOctokit>>, project: (typeof PROJECTS)[number]) {
  const [owner, repo] = project.repo.split('/')
  try {
    const [repository, pullRequests, workflows] = await Promise.all([
      octokit.rest.repos.get({ owner, repo }),
      octokit.rest.pulls.list({ owner, repo, state: 'open', per_page: 5, sort: 'updated', direction: 'desc' }),
      octokit.rest.actions.listWorkflowRunsForRepo({ owner, repo, per_page: 5 }),
    ])
    const latestRun = workflows.data.workflow_runs[0]
    const ciStatus: CiStatus = !latestRun
      ? 'unknown'
      : latestRun.status !== 'completed'
        ? 'pending'
        : latestRun.conclusion === 'success'
          ? 'passing'
          : latestRun.conclusion === 'skipped' || latestRun.conclusion === 'neutral'
            ? 'unknown'
            : 'failing'

    return {
      id: project.id,
      repo: repository.data.full_name,
      defaultBranch: repository.data.default_branch,
      private: repository.data.private,
      htmlUrl: repository.data.html_url,
      ciStatus,
      pullRequests: pullRequests.data.map((pr) => ({
        number: pr.number,
        title: pr.title,
        url: pr.html_url,
        headRef: pr.head.ref,
        headSha: pr.head.sha,
        updatedAt: pr.updated_at,
      })),
      workflowRuns: workflows.data.workflow_runs.map((run) => ({
        id: run.id,
        name: run.name,
        status: run.status,
        conclusion: run.conclusion,
        url: run.html_url,
        updatedAt: run.updated_at,
      })),
    }
  } catch {
    return { id: project.id, repo: project.repo, error: 'Repository data unavailable' }
  }
}

async function getCloudflareData() {
  const token = process.env.CLOUDFLARE_API_TOKEN
  if (!token) return { status: 'not_configured' as const, accounts: [] }

  const accounts = await Promise.all(
    CLOUDFLARE_ACCOUNTS.map(async (account) => {
      try {
        const headers = { Authorization: `Bearer ${token}`, Accept: 'application/json' }
        const endpoints = [
          `https://api.cloudflare.com/client/v4/accounts/${account.id}/workers/scripts`,
          `https://api.cloudflare.com/client/v4/accounts/${account.id}/pages/projects`,
          `https://api.cloudflare.com/client/v4/accounts/${account.id}/d1/database?per_page=100`,
        ]
        const responses = await Promise.all(endpoints.map((url) => fetch(url, { headers, cache: 'no-store' })))
        if (responses.some((response) => !response.ok)) {
          return { ...account, status: 'unavailable' as const, workers: [], pages: [], databases: [] }
        }
        const payloads = await Promise.all(responses.map((response) => response.json()))
        if (payloads.some((payload) => payload.success !== true)) {
          return { ...account, status: 'unavailable' as const, workers: [], pages: [], databases: [] }
        }
        return {
          ...account,
          status: 'connected' as const,
          workers: payloads[0].result.map((item: { id: string }) => item.id),
          pages: payloads[1].result.map((item: { name: string }) => item.name),
          databases: payloads[2].result.map((item: { name: string; uuid: string }) => ({
            name: item.name,
            id: item.uuid,
          })),
        }
      } catch {
        return { ...account, status: 'unavailable' as const, workers: [], pages: [], databases: [] }
      }
    }),
  )

  const connected = accounts.filter((account) => account.status === 'connected').length
  return {
    status:
      connected === accounts.length
        ? ('connected' as const)
        : connected > 0
          ? ('partial' as const)
          : ('unavailable' as const),
    accounts,
  }
}

export async function GET() {
  const session = await getServerSession()
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const octokit = await getOctokit()
    if (!octokit.auth) return NextResponse.json({ error: 'GitHub authentication required' }, { status: 401 })

    const [projects, cloudflare] = await Promise.all([
      Promise.all(PROJECTS.map((project) => getProjectData(octokit, project))),
      getCloudflareData(),
    ])

    return NextResponse.json(
      { fetchedAt: new Date().toISOString(), github: { status: 'connected', projects }, cloudflare },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } },
    )
  } catch {
    return NextResponse.json({ error: 'Live ecosystem data unavailable' }, { status: 502 })
  }
}
