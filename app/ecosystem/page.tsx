'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  Boxes,
  CheckCircle2,
  CircleAlert,
  Cloud,
  Database,
  ExternalLink,
  GitBranch,
  Github,
  Globe2,
  LayoutDashboard,
  LockKeyhole,
  Menu,
  MoreHorizontal,
  Search,
  Server,
  ShieldCheck,
  TerminalSquare,
  X,
} from 'lucide-react'

type Project = {
  id: string
  name: string
  repo: string
  owner: string
  stack: string
  branch: string
  pr: string
  prLabel: string
  ci: 'passing' | 'failing' | 'pending' | 'unknown'
  hosting: string
  environment: string
  note: string
  href: string
  accent: string
}

const projects: Project[] = [
  {
    id: 'velclaw',
    name: 'VELCLAW',
    repo: 'Velclaw/VELCLAW',
    owner: 'Velclaw',
    stack: 'Next.js · TypeScript',
    branch: 'feat/ecosystem-admin-dashboard',
    pr: '265',
    prLabel: 'Unified ecosystem dashboard',
    ci: 'pending',
    hosting: 'Cloudflare Workers',
    environment: 'Preview pending',
    note: 'PR #265: Prettier repair committed; CI and dedicated Preview verification are in progress.',
    href: 'https://github.com/Velclaw/VELCLAW/pull/265',
    accent: 'violet',
  },
  {
    id: 'opeclax',
    name: 'OPECLAX.AI',
    repo: 'zskbot/OPECLAX.AI',
    owner: 'zskbot',
    stack: 'Next.js · OpenNext · D1',
    branch: 'feat/opeclax-cloudflare-preview',
    pr: '87',
    prLabel: 'Cloudflare Preview',
    ci: 'failing',
    hosting: 'Cloudflare Workers',
    environment: 'Preview blocked',
    note: 'Latest inspected commit 7205821: CI checks failed; diagnostic logs unavailable.',
    href: 'https://github.com/zskbot/OPECLAX.AI/pull/87',
    accent: 'cyan',
  },
  {
    id: 'okk',
    name: 'OKK',
    repo: 'WebSandBox/www.okk.ai',
    owner: 'WebSandBox',
    stack: 'Next.js · Markdown',
    branch: 'main',
    pr: '5',
    prLabel: 'Unified Markdown workspace',
    ci: 'unknown',
    hosting: 'Cloudflare Pages / GitHub Pages',
    environment: 'Preview verification needed',
    note: 'PR #5 merged. Existing Preview must be re-checked against the merged commit.',
    href: 'https://github.com/WebSandBox/www.okk.ai',
    accent: 'blue',
  },
  {
    id: 'ocodejs',
    name: 'OCODEJS',
    repo: 'zskbot/ocodejs-cli',
    owner: 'zskbot',
    stack: 'Static site · TypeScript',
    branch: 'main',
    pr: '—',
    prLabel: 'CLI Hub',
    ci: 'unknown',
    hosting: 'GitHub Pages + Cloudflare Workers',
    environment: 'Resource mapping',
    note: 'Existing Workers found; backend repository mapping is not yet verified.',
    href: 'https://github.com/zskbot/ocodejs-cli',
    accent: 'amber',
  },
  {
    id: 'autobot',
    name: 'AUTOBOT',
    repo: 'WebSandBox/autobot',
    owner: 'WebSandBox',
    stack: 'Cloudflare Worker · D1',
    branch: 'main',
    pr: '14',
    prLabel: 'Cloud API',
    ci: 'unknown',
    hosting: 'Cloudflare Workers',
    environment: 'Staging',
    note: 'PR #14 merged. Staging resources are in a second Cloudflare Account.',
    href: 'https://github.com/WebSandBox/autobot',
    accent: 'emerald',
  },
]

type LiveProject = {
  id: string
  defaultBranch?: string
  ciStatus?: Project['ci']
  pullRequests?: Array<{ number: number; title: string; url: string; headRef: string }>
  workflowRuns?: Array<{ name: string; status: string; conclusion: string | null }>
  error?: string
}

type LiveData = {
  fetchedAt: string
  github: { status: string; projects: LiveProject[] }
  cloudflare: {
    status: string
    accounts: Array<{
      id: string
      label: string
      status: string
      workers: string[]
      pages: string[]
      databases: Array<{ name: string; id: string }>
    }>
  }
}

const navItems = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'projects', label: 'Projects', icon: Boxes },
  { id: 'deployments', label: 'Deployments', icon: Cloud },
  { id: 'infrastructure', label: 'Infrastructure', icon: Server },
  { id: 'activity', label: 'Activity log', icon: Activity },
  { id: 'security', label: 'Security', icon: ShieldCheck },
]

const statusLabel = {
  passing: 'CI passing',
  failing: 'CI failing',
  pending: 'In progress',
  unknown: 'Not verified',
}

function Status({ status }: { status: Project['ci'] }) {
  const styles = {
    passing: 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300',
    failing: 'border-rose-400/20 bg-rose-400/10 text-rose-300',
    pending: 'border-amber-400/20 bg-amber-400/10 text-amber-200',
    unknown: 'border-white/10 bg-white/[.04] text-white/45',
  }
  const Dot = status === 'passing' ? CheckCircle2 : status === 'failing' ? CircleAlert : Activity
  return (
    <span className={`inline-flex items-center gap-1.5 border px-2 py-1 text-[10px] ${styles[status]}`}>
      <Dot size={12} />
      {statusLabel[status]}
    </span>
  )
}

function Metric({
  label,
  value,
  detail,
  icon: Icon,
  tone = 'text-white',
}: {
  label: string
  value: string
  detail: string
  icon: typeof Boxes
  tone?: string
}) {
  return (
    <div className="border border-white/[.09] bg-[#0c0e13] p-4 sm:p-5">
      <div className="flex items-center justify-between text-[11px] text-white/45">
        <span>{label}</span>
        <Icon size={16} className="text-white/35" />
      </div>
      <div className={`mt-3 text-3xl font-semibold tracking-tight ${tone}`}>{value}</div>
      <div className="mt-2 text-[11px] text-white/35">{detail}</div>
    </div>
  )
}

export default function EcosystemDashboardPage() {
  const [section, setSection] = useState('overview')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [selected, setSelected] = useState('all')
  const [liveData, setLiveData] = useState<LiveData | null>(null)
  const [liveError, setLiveError] = useState(false)

  useEffect(() => {
    let active = true
    fetch('/api/ecosystem/live', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('Live API unavailable')
        return (await response.json()) as LiveData
      })
      .then((data) => {
        if (active) setLiveData(data)
      })
      .catch(() => {
        if (active) setLiveError(true)
      })
    return () => {
      active = false
    }
  }, [])

  const displayProjects = useMemo(
    () =>
      projects.map((project) => {
        const live = liveData?.github.projects.find((item) => item.id === project.id)
        if (!live || live.error) return project
        const latestPr = live.pullRequests?.[0]
        const latestRun = live.workflowRuns?.[0]
        return {
          ...project,
          branch: latestPr?.headRef ?? live.defaultBranch ?? project.branch,
          pr: latestPr ? String(latestPr.number) : '—',
          prLabel: latestPr?.title ?? 'No open PR',
          ci: live.ciStatus ?? 'unknown',
          note: latestRun
            ? `${latestRun.name} · ${latestRun.status}${latestRun.conclusion ? ` / ${latestRun.conclusion}` : ''}`
            : 'No recent workflow run',
          href: latestPr?.url ?? project.href,
        }
      }),
    [liveData],
  )

  const primaryCloudflare = liveData?.cloudflare.accounts.find((account) => account.label === 'Primary')
  const autobotCloudflare = liveData?.cloudflare.accounts.find((account) => account.label === 'AutoBot')
  const liveCiFailures = displayProjects.filter((project) => project.ci === 'failing').length
  const livePreviewBlockers = liveData?.cloudflare.status === 'connected' ? 2 : 3

  const filtered = useMemo(
    () =>
      displayProjects.filter((project) => {
        const matchesQuery = `${project.name} ${project.repo} ${project.stack} ${project.note}`
          .toLowerCase()
          .includes(query.toLowerCase())
        const matchesFilter = filter === 'all' || project.ci === filter
        const matchesSelected = selected === 'all' || project.id === selected
        return matchesQuery && matchesFilter && matchesSelected
      }),
    [query, filter, selected, displayProjects],
  )

  const nav = (
    <nav className="space-y-1">
      {navItems.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          onClick={() => {
            setSection(id)
            setMobileOpen(false)
          }}
          className={`flex w-full items-center gap-3 border-l-2 px-3 py-2.5 text-left text-[12px] transition ${section === id ? 'border-cyan-300 bg-cyan-300/[.08] text-cyan-200' : 'border-transparent text-white/45 hover:bg-white/[.04] hover:text-white/80'}`}
        >
          <Icon size={15} />
          {label}
          {id === 'projects' && (
            <span className="ml-auto text-[10px] text-white/30">
              {displayProjects.length.toString().padStart(2, '0')}
            </span>
          )}
        </button>
      ))}
    </nav>
  )

  return (
    <main className="min-h-screen bg-[#07090c] text-[#eef2f6]">
      <div className="flex min-h-screen">
        <aside className="hidden w-[238px] shrink-0 border-r border-white/[.08] bg-[#090b0f] px-4 py-5 lg:flex lg:flex-col">
          <a href="/" className="mb-10 flex items-center gap-3 px-2">
            <div className="grid h-8 w-8 place-items-center border border-cyan-300/40 bg-cyan-300/10 text-cyan-200">
              <TerminalSquare size={17} />
            </div>
            <div>
              <div className="text-[13px] font-semibold tracking-[.18em]">VELCLAW</div>
              <div className="mt-1 text-[9px] tracking-[.2em] text-white/35">ECOSYSTEM CONTROL</div>
            </div>
          </a>
          <div className="mb-3 px-3 text-[9px] font-semibold uppercase tracking-[.2em] text-white/25">Workspace</div>
          {nav}
          <div className="mt-8 border-t border-white/[.08] pt-5">
            <div className="mb-3 px-3 text-[9px] font-semibold uppercase tracking-[.2em] text-white/25">Projects</div>
            {displayProjects.map((project) => (
              <button
                key={project.id}
                onClick={() => {
                  setSelected(project.id)
                  setSection('projects')
                }}
                className={`flex w-full items-center gap-2 px-3 py-2 text-left text-[11px] ${selected === project.id ? 'text-cyan-200' : 'text-white/40 hover:text-white/80'}`}
              >
                <span
                  className={`h-1.5 w-1.5 ${project.ci === 'failing' ? 'bg-rose-400' : project.ci === 'pending' ? 'bg-amber-300' : 'bg-white/25'}`}
                />
                {project.name}
              </button>
            ))}
          </div>
          <div className="mt-auto border border-white/[.08] bg-white/[.025] p-3">
            <div className="flex items-center gap-2 text-[10px] font-medium text-amber-200">
              <LockKeyhole size={13} /> Preview-only mode
            </div>
            <p className="mt-2 text-[10px] leading-5 text-white/35">
              Production deploy, DNS and database migrations are locked outside this dashboard.
            </p>
          </div>
        </aside>

        {mobileOpen && (
          <div className="fixed inset-0 z-40 bg-black/80 lg:hidden" onClick={() => setMobileOpen(false)}>
            <aside
              className="h-full w-[280px] border-r border-white/10 bg-[#090b0f] p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-8 flex items-center justify-between">
                <span className="text-xs font-semibold tracking-widest">VELCLAW / CONTROL</span>
                <button onClick={() => setMobileOpen(false)} aria-label="Close menu">
                  <X size={18} />
                </button>
              </div>
              {nav}
            </aside>
          </div>
        )}

        <section className="min-w-0 flex-1">
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-white/[.08] bg-[#07090c]/95 px-4 backdrop-blur sm:px-6">
            <div className="flex items-center gap-3">
              <button className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu">
                <Menu size={18} />
              </button>
              <div className="text-[10px] text-white/35">
                CONTROL PLANE <span className="px-1 text-white/15">/</span>{' '}
                <span className="text-white/75">
                  {navItems.find((item) => item.id === section)?.label ?? 'Projects'}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="hidden items-center gap-2 border border-amber-300/20 bg-amber-300/[.06] px-2.5 py-1.5 text-[10px] text-amber-200 sm:flex">
                <span className="h-1.5 w-1.5 bg-amber-300" /> {liveData ? 'LIVE READ-ONLY' : 'LIVE CONNECTION PENDING'}
              </span>
              <a
                href="https://github.com/Velclaw/VELCLAW"
                target="_blank"
                rel="noreferrer"
                className="border border-white/10 p-2 text-white/45 hover:text-white"
                aria-label="GitHub repository"
              >
                <Github size={15} />
              </a>
            </div>
          </header>

          <div className="mx-auto max-w-[1440px] p-4 sm:p-6 lg:p-8">
            <div className="mb-7 flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div>
                <div className="mb-2 flex items-center gap-2 text-[9px] uppercase tracking-[.22em] text-cyan-300/70">
                  <span className="h-px w-5 bg-cyan-300/60" /> Unified workspace
                </div>
                <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                  Ecosystem overview<span className="text-cyan-300">.</span>
                </h1>
                <p className="mt-2 max-w-2xl text-xs leading-5 text-white/40">
                  Một bảng điều khiển cho mã nguồn, CI, Cloudflare và môi trường triển khai của toàn bộ sản phẩm.
                </p>
              </div>
              <div className="flex items-center gap-2 text-[10px] text-white/35">
                <span className="h-1.5 w-1.5 bg-amber-300" />{' '}
                {liveData
                  ? `Live data · ${new Date(liveData.fetchedAt).toLocaleString()}`
                  : liveError
                    ? 'Live API unavailable · showing last-known snapshot'
                    : 'Connecting to GitHub and Cloudflare…'}
              </div>
            </div>

            <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Metric
                label="REGISTERED PROJECTS"
                value={displayProjects.length.toString().padStart(2, '0')}
                detail="VELCLAW ecosystem"
                icon={Boxes}
              />
              <Metric
                label="CI FAILURES"
                value={liveData ? liveCiFailures.toString().padStart(2, '0') : '—'}
                detail={liveData ? 'Live GitHub Actions status' : 'Waiting for GitHub session'}
                icon={CircleAlert}
                tone="text-rose-300"
              />
              <Metric
                label="PREVIEW BLOCKERS"
                value={liveData ? livePreviewBlockers.toString().padStart(2, '0') : '—'}
                detail="Cloudflare token, Worker Preview, iPhone verification"
                icon={Cloud}
                tone="text-amber-200"
              />
              <Metric
                label="PRODUCTION CHANGES"
                value="00"
                detail="No production actions taken"
                icon={ShieldCheck}
                tone="text-emerald-300"
              />
            </div>

            <div className="mb-6 grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(280px,.75fr)]">
              <section className="border border-white/[.09] bg-[#0c0e13] p-4 sm:p-5">
                <div className="mb-5 flex items-center justify-between">
                  <div>
                    <h2 className="text-xs font-semibold">Project health</h2>
                    <p className="mt-1 text-[10px] text-white/35">Trạng thái xác minh gần nhất theo từng dự án</p>
                  </div>
                  <span className="text-[9px] text-white/25">{displayProjects.length} PROJECTS</span>
                </div>
                <div className="space-y-4">
                  {displayProjects.map((project) => (
                    <button
                      key={project.id}
                      onClick={() => {
                        setSelected(project.id)
                        setSection('projects')
                      }}
                      className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-left"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-[11px] font-medium">{project.name}</span>
                          <span className="hidden text-[9px] text-white/25 sm:inline">{project.repo}</span>
                        </div>
                        <div className="mt-2 h-1 w-full bg-white/[.07]">
                          <div
                            className={`h-full ${project.ci === 'failing' ? 'w-[28%] bg-rose-400' : project.ci === 'pending' ? 'w-[70%] bg-amber-300' : 'w-[42%] bg-white/25'}`}
                          />
                        </div>
                      </div>
                      <Status status={project.ci} />
                    </button>
                  ))}
                </div>
              </section>
              <section className="border border-white/[.09] bg-[#0c0e13] p-4 sm:p-5">
                <div className="mb-4 flex items-center gap-2">
                  <Cloud size={15} className="text-cyan-200" />
                  <h2 className="text-xs font-semibold">Cloudflare accounts</h2>
                </div>
                <div className="border border-white/[.08] p-3">
                  <div className="text-[10px] text-white/35">PRIMARY ACCOUNT</div>
                  <div className="mt-1 text-[11px] font-medium">f9b95733 · Main ecosystem</div>
                  <div className="mt-2 text-[9px] text-emerald-300">
                    {primaryCloudflare?.status === 'connected'
                      ? `${primaryCloudflare.workers.length} Workers · ${primaryCloudflare.pages.length} Pages · ${primaryCloudflare.databases.length} D1`
                      : 'Server-side API token not connected'}
                  </div>
                </div>
                <div className="mt-2 border border-amber-300/20 bg-amber-300/[.04] p-3">
                  <div className="text-[10px] text-white/35">AUTOBOT ACCOUNT</div>
                  <div className="mt-1 text-[11px] font-medium">a5dceea6 · Separate account</div>
                  <div className="mt-2 flex items-center gap-1.5 text-[9px] text-amber-200">
                    <CircleAlert size={11} />
                    {autobotCloudflare?.status === 'connected'
                      ? `${autobotCloudflare.workers.length} Workers · ${autobotCloudflare.pages.length} Pages · ${autobotCloudflare.databases.length} D1`
                      : 'Shared API token access not verified'}
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-white/[.08] pt-3">
                  <span className="text-[10px] text-white/40">Shared API token</span>
                  <span className="text-[9px] text-amber-200">
                    {liveData?.cloudflare.status === 'connected'
                      ? 'Connected'
                      : liveData?.cloudflare.status === 'partial'
                        ? 'Partial access'
                        : 'Not configured'}
                  </span>
                </div>
                <p className="mt-2 text-[9px] leading-4 text-white/30">
                  Token value is never displayed in the UI. Store it only in the server-side secret manager.
                </p>
              </section>
            </div>

            <section className="border border-white/[.09] bg-[#0c0e13]">
              <div className="flex flex-col gap-3 border-b border-white/[.08] p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div>
                  <h2 className="text-xs font-semibold">Project registry</h2>
                  <p className="mt-1 text-[10px] text-white/35">Repository, branch, CI and hosting mapping</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex min-w-0 items-center gap-2 border border-white/10 px-2.5 py-2">
                    <Search size={13} className="text-white/30" />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search projects..."
                      className="w-full bg-transparent text-[10px] outline-none placeholder:text-white/25 sm:w-36"
                    />
                  </label>
                  <select
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                    className="border border-white/10 bg-[#0c0e13] px-2.5 py-2 text-[10px] text-white/60 outline-none"
                  >
                    <option value="all">All CI</option>
                    <option value="passing">Passing</option>
                    <option value="failing">Failing</option>
                    <option value="pending">Pending</option>
                    <option value="unknown">Unverified</option>
                  </select>
                </div>
              </div>
              <div className="divide-y divide-white/[.06]">
                {filtered.map((project) => (
                  <article
                    key={project.id}
                    className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto] sm:items-center sm:px-5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[12px] font-semibold">{project.name}</span>
                        <Status status={project.ci} />
                      </div>
                      <a
                        href={`https://github.com/${project.repo}`}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-flex items-center gap-1 text-[10px] text-white/35 hover:text-cyan-200"
                      >
                        {project.repo}
                        <ExternalLink size={10} />
                      </a>
                      <p className="mt-1 text-[9px] text-white/30">{project.stack}</p>
                    </div>
                    <div className="min-w-0 text-[10px] text-white/45">
                      <div className="flex items-center gap-1.5">
                        <GitBranch size={11} />
                        <span className="truncate">{project.branch}</span>
                      </div>
                      <div className="mt-1 truncate">
                        {project.hosting} · {project.environment}
                      </div>
                      <p className="mt-1 leading-4 text-white/30">{project.note}</p>
                    </div>
                    <div className="flex items-center gap-2 sm:justify-end">
                      <a
                        href={project.href}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 border border-white/10 px-2.5 py-2 text-[9px] text-white/55 hover:border-cyan-300/30 hover:text-cyan-200"
                      >
                        Open {project.pr !== '—' ? `#${project.pr}` : 'repo'} <ExternalLink size={10} />
                      </a>
                      <button
                        onClick={() => setSelected(project.id)}
                        className="border border-white/10 p-2 text-white/35 hover:text-white"
                        aria-label={`Select ${project.name}`}
                      >
                        <MoreHorizontal size={14} />
                      </button>
                    </div>
                  </article>
                ))}
                {filtered.length === 0 && (
                  <div className="p-8 text-center text-[11px] text-white/35">No projects match this filter.</div>
                )}
              </div>
            </section>

            <div className="mt-5 grid gap-4 md:grid-cols-3">
              <div className="border border-white/[.09] bg-[#0c0e13] p-4">
                <div className="flex items-center gap-2 text-[10px] text-white/45">
                  <Database size={13} /> DATABASES
                </div>
                <div className="mt-3 text-lg font-semibold">
                  {liveData?.cloudflare.accounts.reduce((total, account) => total + account.databases.length, 0) ?? '—'}{' '}
                  D1 resources
                </div>
                <p className="mt-1 text-[10px] leading-4 text-white/30">
                  {liveData?.cloudflare.status === 'connected'
                    ? 'Live inventory only. No database writes or migrations are available.'
                    : 'Waiting for one shared server-side Cloudflare token with read access to both accounts.'}
                </p>
              </div>
              <div className="border border-white/[.09] bg-[#0c0e13] p-4">
                <div className="flex items-center gap-2 text-[10px] text-white/45">
                  <Globe2 size={13} /> DOMAINS & DNS
                </div>
                <div className="mt-3 text-lg font-semibold">Locked</div>
                <p className="mt-1 text-[10px] leading-4 text-white/30">
                  No DNS zone, nameserver or production domain changes are permitted from this workspace.
                </p>
              </div>
              <div className="border border-white/[.09] bg-[#0c0e13] p-4">
                <div className="flex items-center gap-2 text-[10px] text-white/45">
                  <LockKeyhole size={13} /> DEPLOYMENT POLICY
                </div>
                <div className="mt-3 text-lg font-semibold text-emerald-300">Preview first</div>
                <p className="mt-1 text-[10px] leading-4 text-white/30">
                  Deployment actions remain disabled until project mapping, CI and account permissions are verified.
                </p>
              </div>
            </div>

            <footer className="mt-8 flex flex-col gap-2 border-t border-white/[.08] pt-4 text-[9px] text-white/25 sm:flex-row sm:items-center sm:justify-between">
              <span>VELCLAW ECOSYSTEM CONTROL PLANE · INTERNAL ADMIN</span>
              <span>{liveData ? 'Live read-only telemetry' : 'Last-known snapshot · Live connection pending'}</span>
            </footer>
          </div>
        </section>
      </div>
    </main>
  )
}
